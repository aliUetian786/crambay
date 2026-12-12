import type { Role } from '@prisma/client';

/** The authenticated user attached to `req.user` by the JWT guard (loaded fresh from the DB). */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role | null;
  emailVerified: boolean;
  canViewSalesStats: boolean;
  profileCompleted: boolean;
  /** Device this session belongs to (null for admins, who have no device limit). */
  deviceId: string | null;
}
