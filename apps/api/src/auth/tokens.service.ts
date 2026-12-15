import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Role } from '@prisma/client';
import type { AccessTokenPayload } from '../common/auth.guard';
import { randomToken, sha256 } from '../common/crypto';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Access tokens: short-lived JWTs (default 15 min).
 * Refresh tokens: opaque random strings, stored hashed, rotated on every use.
 * Re-using an already rotated token revokes every session of that user (theft detection).
 */
@Injectable()
export class TokensService {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async issue(user: { id: string; role: Role | null }, deviceId: string | null, userAgent?: string) {
    const payload: AccessTokenPayload = { sub: user.id, role: user.role, typ: 'access', ...(deviceId ? { did: deviceId } : {}) };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: env().JWT_ACCESS_SECRET,
      expiresIn: env().JWT_ACCESS_TTL_SECONDS,
    });
    const refreshToken = randomToken();
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(refreshToken),
        expiresAt: new Date(Date.now() + env().JWT_REFRESH_TTL_DAYS * 86_400_000),
        userAgent: userAgent?.slice(0, 255),
        deviceId,
      },
    });
    return { accessToken, refreshToken, accessTokenExpiresIn: env().JWT_ACCESS_TTL_SECONDS };
  }

  /**
   * First half of a rotation: the token must exist, be unused and unexpired. Replaying an already
   * rotated token revokes every session of that user. Call markUsed() afterwards to finish rotating.
   */
  async check(refreshToken: string): Promise<{ id: string; userId: string; deviceId: string | null }> {
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(refreshToken) },
      select: { id: true, userId: true, deviceId: true, revokedAt: true, expiresAt: true },
    });
    if (!row) throw new UnauthorizedException({ statusCode: 401, message: 'Session expired, please log in again', code: 'REFRESH_INVALID' });
    if (row.revokedAt) {
      // Token reuse: someone replayed an old token. Kill all sessions for safety.
      await this.revokeAll(row.userId);
      throw new UnauthorizedException({ statusCode: 401, message: 'Session expired, please log in again', code: 'REFRESH_REUSED' });
    }
    if (row.expiresAt < new Date()) throw new UnauthorizedException({ statusCode: 401, message: 'Session expired, please log in again', code: 'REFRESH_EXPIRED' });
    return { id: row.id, userId: row.userId, deviceId: row.deviceId };
  }

  /** Second half of a rotation: the old token can never be used again. */
  async markUsed(id: string) {
    await this.prisma.refreshToken.update({ where: { id }, data: { revokedAt: new Date() }, select: { id: true } });
  }

  /** Revokes one session. Returns the device it belonged to so the caller can free that slot. */
  async revoke(refreshToken: string): Promise<string | null> {
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(refreshToken) }, select: { id: true, deviceId: true } });
    if (!row) return null;
    await this.prisma.refreshToken.updateMany({ where: { id: row.id, revokedAt: null }, data: { revokedAt: new Date() } });
    return row.deviceId;
  }

  async revokeAll(userId: string) {
    await this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}
