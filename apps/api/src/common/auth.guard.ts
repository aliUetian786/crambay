import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Role } from '@prisma/client';
import type { Request } from 'express';
import { EMAIL_VERIFICATION_REQUIRED } from '@nootloop/shared';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import type { AuthUser } from './auth-user';
import { ALLOW_INCOMPLETE_KEY, IS_PUBLIC_KEY, REQUIRE_VERIFIED_KEY, ROLES_KEY } from './decorators';

export interface AccessTokenPayload {
  sub: string;
  role: Role | null;
  typ: 'access';
  /** Device id (see DevicesService). Missing only for admins. */
  did?: string;
}

/**
 * Global guard. Every route requires a valid access token unless marked @Public().
 * The user is re-loaded from the DB on every request so blocking / deleting / role changes
 * take effect immediately (Business rules 4 and 8: never trust the frontend).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets);
    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = this.extractToken(req);

    if (isPublic) {
      // Best effort: attach the user if a valid token was sent, never fail.
      if (token) req.user = (await this.resolveUser(token).catch(() => undefined)) ?? undefined;
      return true;
    }

    if (!token) throw new UnauthorizedException('Please log in');
    const user = await this.resolveUser(token);
    req.user = user;

    const allowIncomplete = this.reflector.getAllAndOverride<boolean>(ALLOW_INCOMPLETE_KEY, targets);
    if (!user.profileCompleted && !allowIncomplete) {
      throw new ForbiddenException({ statusCode: 403, message: 'Please complete your profile first', code: 'PROFILE_INCOMPLETE' });
    }

    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, targets);
    if (roles?.length && (!user.role || !roles.includes(user.role))) {
      throw new ForbiddenException('You do not have permission to do this');
    }

    const requireVerified = this.reflector.getAllAndOverride<boolean>(REQUIRE_VERIFIED_KEY, targets);
    if (requireVerified && EMAIL_VERIFICATION_REQUIRED && !user.emailVerified) {
      throw new ForbiddenException({ statusCode: 403, message: 'Please verify your email address first', code: 'EMAIL_NOT_VERIFIED' });
    }
    return true;
  }

  private extractToken(req: Request): string | undefined {
    const header = req.headers.authorization;
    if (header?.startsWith('Bearer ')) return header.slice(7).trim() || undefined;
    return undefined;
  }

  private async resolveUser(token: string): Promise<AuthUser> {
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, { secret: env().JWT_ACCESS_SECRET });
    } catch {
      throw new UnauthorizedException({ statusCode: 401, message: 'Session expired', code: 'TOKEN_EXPIRED' });
    }
    if (payload.typ !== 'access') throw new UnauthorizedException('Invalid token');

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        emailVerified: true,
        canViewSalesStats: true,
        isBlocked: true,
        deletedAt: true,
        universityId: true,
        departmentId: true,
        _count: { select: { subjects: true } },
        devices: { where: { id: payload.did ?? '-', revokedAt: null }, select: { id: true }, take: 1 },
      },
    });
    if (!user || user.deletedAt) throw new UnauthorizedException('Account not found');
    if (user.isBlocked) throw new ForbiddenException({ statusCode: 403, message: 'Your account has been blocked', code: 'BLOCKED' });
    // Device limit: a session from a device that was signed out (or never registered) stops working at once.
    if (user.role !== 'ADMIN' && !user.devices.length) {
      throw new UnauthorizedException({ statusCode: 401, message: 'You were signed out on this device. Please log in again.', code: 'DEVICE_SIGNED_OUT' });
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerified,
      canViewSalesStats: user.canViewSalesStats,
      profileCompleted: isProfileComplete(user),
      deviceId: user.devices[0]?.id ?? null,
    };
  }
}

export function isProfileComplete(u: {
  role: Role | null;
  universityId: string | null;
  departmentId: string | null;
  _count?: { subjects: number };
}): boolean {
  if (u.role === 'ADMIN') return true;
  return !!u.role && !!u.universityId && !!u.departmentId && (u._count?.subjects ?? 0) > 0;
}
