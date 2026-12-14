import { BadRequestException, Controller, Delete, ForbiddenException, Get, Global, HttpCode, Injectable, Module, NotFoundException, Param, UnauthorizedException } from '@nestjs/common';
import type { Prisma, Role } from '@prisma/client';
import { MAX_DEVICES, NEW_DEVICE_COOLDOWN_HOURS, type DevicesDto } from '@nootloop/shared';
import type { Request } from 'express';
import type { AuthUser } from '../common/auth-user';
import { AllowIncompleteProfile, CurrentUser } from '../common/decorators';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';

const HOUR_MS = 60 * 60 * 1000;
const DEVICE_KEY_RE = /^[A-Za-z0-9_-]{16,128}$/;

/** What the client tells us about the device it runs on (headers X-Device-Id / X-Device-Name). */
export interface DeviceInfo {
  key?: string;
  name?: string;
  userAgent?: string;
}

export function deviceInfoFrom(req: Request): DeviceInfo {
  const h = (n: string) => {
    const v = req.headers[n];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  return { key: h('x-device-id'), name: h('x-device-name'), userAgent: h('user-agent') };
}

/** "Chrome on Windows", "Safari on iPhone"… good enough for a device list. */
export function describeUserAgent(ua = ''): string {
  const os = /android/i.test(ua)
    ? 'Android'
    : /iphone|ipad|ios/i.test(ua)
      ? 'iPhone'
      : /windows/i.test(ua)
        ? 'Windows'
        : /mac os|macintosh/i.test(ua)
          ? 'Mac'
          : /linux/i.test(ua)
            ? 'Linux'
            : 'Unknown OS';
  const browser = /edg\//i.test(ua)
    ? 'Edge'
    : /opr\/|opera/i.test(ua)
      ? 'Opera'
      : /firefox/i.test(ua)
        ? 'Firefox'
        : /chrome|crios/i.test(ua)
          ? 'Chrome'
          : /safari/i.test(ua)
            ? 'Safari'
            : /okhttp|expo|reactnative|cfnetwork/i.test(ua)
              ? 'NootLoop app'
              : 'Browser';
  return `${browser} on ${os}`;
}

/**
 * Device limit (owner rule):
 *  - a non-admin account can be signed in on at most MAX_DEVICES (2) devices at once;
 *  - to use a third device the user first signs out on one of them (logout, or "Sign out" in Profile → Devices);
 *  - once the account has used 2 devices, a brand-new device can only be added NEW_DEVICE_COOLDOWN_HOURS (24 h)
 *    after the previous new device, and so on for every further swap;
 *  - signing back in on a device that was used before doesn't count as a new device (no cooldown), but still needs a free slot;
 *  - an admin can reset a user's devices (lost phone), which also clears the cooldown.
 * Devices unused for longer than the refresh-token lifetime free their slot automatically.
 */
@Injectable()
export class DevicesService {
  constructor(private readonly prisma: PrismaService) {}

  private staleBefore(now = new Date()) {
    return new Date(now.getTime() - env().JWT_REFRESH_TTL_DAYS * 24 * HOUR_MS);
  }

  private activeWhere(userId: string, now = new Date()): Prisma.DeviceWhereInput {
    return { userId, revokedAt: null, lastSeenAt: { gt: this.staleBefore(now) } };
  }

  /** Called on login / sign-up / Google sign-in. Returns the device id to put in the tokens (null for admins). */
  async bind(user: { id: string; role: Role | null }, info: DeviceInfo): Promise<string | null> {
    if (user.role === 'ADMIN') return null;
    const key = info.key;
    if (!key || !DEVICE_KEY_RE.test(key)) {
      throw new BadRequestException({ statusCode: 400, message: 'This app version is out of date. Please refresh the page or update the app.', code: 'DEVICE_ID_MISSING' });
    }
    const name = (info.name || describeUserAgent(info.userAgent)).slice(0, 60);
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      // Serialise device changes per user so two simultaneous logins can't both take the last slot.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} FOR UPDATE`;

      const existing = await tx.device.findUnique({ where: { userId_deviceKey: { userId: user.id, deviceKey: key } } });
      const isActive = !!existing && !existing.revokedAt && existing.lastSeenAt > this.staleBefore(now);
      if (existing && isActive) {
        await tx.device.update({ where: { id: existing.id }, data: { lastSeenAt: now, name } });
        return existing.id;
      }

      const active = await tx.device.findMany({ where: this.activeWhere(user.id, now), select: { name: true } });
      if (active.length >= MAX_DEVICES) {
        throw new ForbiddenException({
          statusCode: 403,
          code: 'DEVICE_LIMIT',
          message: `This account is already signed in on ${MAX_DEVICES} devices (${active.map((d) => d.name).join(', ')}). Sign out on one of them first (log out, or Profile → Devices), then try again.`,
        });
      }

      if (existing) {
        // A device used before: free to come back, no cooldown.
        await tx.device.update({ where: { id: existing.id }, data: { revokedAt: null, lastSeenAt: now, name } });
        return existing.id;
      }

      const allowedAt = await this.newDeviceAllowedAt(user.id, tx, now);
      if (allowedAt) {
        const hours = Math.ceil((allowedAt.getTime() - now.getTime()) / HOUR_MS);
        throw new ForbiddenException({
          statusCode: 403,
          code: 'DEVICE_COOLDOWN',
          retryAt: allowedAt.toISOString(),
          message: `A new device can only be added ${NEW_DEVICE_COOLDOWN_HOURS} hours after the last one. Please try again in about ${hours} hour${hours === 1 ? '' : 's'}.`,
        });
      }

      const created = await tx.device.create({ data: { userId: user.id, deviceKey: key, name, createdAt: now, lastSeenAt: now } });
      return created.id;
    });
  }

  /** null = a new device may be added now (if a slot is free). */
  private async newDeviceAllowedAt(userId: string, db: Prisma.TransactionClient | PrismaService = this.prisma, now = new Date()): Promise<Date | null> {
    const used = await db.device.count({ where: { userId } });
    if (used < MAX_DEVICES) return null;
    const last = await db.device.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
    if (!last) return null;
    const at = new Date(last.createdAt.getTime() + NEW_DEVICE_COOLDOWN_HOURS * HOUR_MS);
    return at > now ? at : null;
  }

  /** Used by token refresh: the device must still be signed in. */
  async assertActive(deviceId: string) {
    const d = await this.prisma.device.findUnique({ where: { id: deviceId }, select: { revokedAt: true } });
    if (!d || d.revokedAt) throw new UnauthorizedException({ statusCode: 401, message: 'You were signed out on this device. Please log in again.', code: 'DEVICE_SIGNED_OUT' });
    await this.prisma.device.update({ where: { id: deviceId }, data: { lastSeenAt: new Date() } });
  }

  /** Sign a device out: frees its slot and deletes its sessions. */
  async release(deviceId: string) {
    await this.prisma.$transaction([
      this.prisma.refreshToken.deleteMany({ where: { deviceId } }),
      this.prisma.device.updateMany({ where: { id: deviceId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
  }

  async list(userId: string, currentDeviceId: string | null): Promise<DevicesDto> {
    const now = new Date();
    const rows = await this.prisma.device.findMany({ where: this.activeWhere(userId, now), orderBy: { createdAt: 'asc' } });
    const allowedAt = await this.newDeviceAllowedAt(userId, this.prisma, now);
    return {
      max: MAX_DEVICES,
      newDeviceAllowedAt: allowedAt?.toISOString() ?? null,
      devices: rows.map((d) => ({
        id: d.id,
        name: d.name,
        addedAt: d.createdAt.toISOString(),
        lastSeenAt: d.lastSeenAt.toISOString(),
        isCurrent: d.id === currentDeviceId,
      })),
    };
  }

  async remove(userId: string, deviceId: string) {
    const d = await this.prisma.device.findFirst({ where: { id: deviceId, userId, revokedAt: null } });
    if (!d) throw new NotFoundException('Device not found');
    await this.release(d.id);
  }

  countActive(userIds: string[]) {
    return this.prisma.device.groupBy({ by: ['userId'], where: { userId: { in: userIds }, revokedAt: null, lastSeenAt: { gt: this.staleBefore() } }, _count: true });
  }

  /** Admin: sign the user out everywhere and forget their devices (also clears the 24 h cooldown). */
  async reset(userId: string) {
    await this.prisma.device.deleteMany({ where: { userId } }); // cascades to their refresh tokens
  }
}

@Controller('users/me/devices')
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  @AllowIncompleteProfile()
  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.devices.list(user.id, user.deviceId);
  }

  /** Sign out another device (or this one) to free a slot. */
  @AllowIncompleteProfile()
  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.devices.remove(user.id, id);
  }
}

@Global()
@Module({ controllers: [DevicesController], providers: [DevicesService], exports: [DevicesService] })
export class DevicesModule {}
