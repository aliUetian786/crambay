import { BadRequestException, Controller, Delete, ForbiddenException, Get, Global, HttpCode, Injectable, Module, NotFoundException, Param, UnauthorizedException } from '@nestjs/common';
import type { Prisma, Role } from '@prisma/client';
import { MAX_DEVICES, type DevicesDto } from '@noteloop/shared';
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
              ? 'NoteLoop app'
              : 'Browser';
  return `${browser} on ${os}`;
}

/**
 * Device limit (owner rule):
 *  - a non-admin account can be signed in on at most MAX_DEVICES (2) devices at once;
 *  - to use a third device the user first signs out on one of them (logout, or "Sign out" in Profile → Devices);
 *    the freed slot can be used right away by any device, new or used before (no waiting period);
 *  - an admin can reset a user's devices (lost phone).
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
        // A device used before: take the free slot again.
        await tx.device.update({ where: { id: existing.id }, data: { revokedAt: null, lastSeenAt: now, name } });
        return existing.id;
      }

      const created = await tx.device.create({ data: { userId: user.id, deviceKey: key, name, createdAt: now, lastSeenAt: now } });
      return created.id;
    });
  }

  /** Used by token refresh: the device must still be signed in. */
  async assertActive(deviceId: string) {
    if (!(await this.isActive(deviceId))) throw signedOut();
    await this.touch(deviceId);
  }

  /** Whether the device is still signed in (one indexed lookup, no write). */
  async isActive(deviceId: string): Promise<boolean> {
    const d = await this.prisma.device.findUnique({ where: { id: deviceId }, select: { revokedAt: true } });
    return !!d && !d.revokedAt;
  }

  /** Record that the device was just used (shown in "Your devices"). */
  async touch(deviceId: string) {
    await this.prisma.device.update({ where: { id: deviceId }, data: { lastSeenAt: new Date() }, select: { id: true } });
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
    return {
      max: MAX_DEVICES,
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

  /** Admin: sign the user out everywhere and forget their devices. */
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

export const signedOut = () =>
  new UnauthorizedException({ statusCode: 401, message: 'You were signed out on this device. Please log in again.', code: 'DEVICE_SIGNED_OUT' });
