import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Role } from '@prisma/client';
import type { AuthUser } from './auth-user';

export const IS_PUBLIC_KEY = 'isPublic';
/** Route needs no login. If a valid token is sent anyway, `req.user` is still populated. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
/** Restrict a route to the given roles. Also requires a completed profile (role set). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export const REQUIRE_VERIFIED_KEY = 'requireVerified';
/** Route needs a verified email address. */
export const RequireVerified = () => SetMetadata(REQUIRE_VERIFIED_KEY, true);

export const ALLOW_INCOMPLETE_KEY = 'allowIncompleteProfile';
/** Route is reachable by a logged in user whose profile is not complete yet (Google sign-up). */
export const AllowIncompleteProfile = () => SetMetadata(ALLOW_INCOMPLETE_KEY, true);

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});

/** Like CurrentUser but may be undefined (on @Public routes). */
export const OptionalUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser | undefined => {
  return ctx.switchToHttp().getRequest().user;
});
