import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { UserDto } from '@noteloop/shared';
import { isProfileComplete } from '../common/auth.guard';
import { TtlCache } from '../common/cache';
import { StorageService } from '../storage/storage.service';

export const userInclude = {
  university: { select: { id: true, name: true } },
  department: { select: { id: true, name: true } },
  subjects: { include: { subject: { select: { id: true, name: true } } } },
  _count: { select: { subjects: true } },
} satisfies Prisma.UserInclude;

export type UserWithRelations = Prisma.UserGetPayload<{ include: typeof userInclude }>;

@Injectable()
export class UserMapper {
  /**
   * Signing an avatar URL is an HTTP call to storage. URLs are signed for 2 hours and reused for 1 hour,
   * so a reused URL always has at least an hour left. Every upload gets a new key, so nothing goes stale.
   */
  private readonly avatarUrls = new TtlCache<string>(60 * 60_000, 1000);

  constructor(private readonly storage: StorageService) {}

  private avatarUrl(key: string): Promise<string | null> {
    return this.avatarUrls.get(key, () => this.storage.signedUrl('avatars', key, 2 * 60 * 60)).catch(() => null);
  }

  async toDto(u: UserWithRelations): Promise<UserDto> {
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      authProvider: u.authProvider,
      emailVerified: u.emailVerified,
      profileCompleted: isProfileComplete(u),
      university: u.university,
      department: u.department,
      subjects: u.subjects.map((s) => s.subject),
      avatarUrl: u.profilePicKey ? await this.avatarUrl(u.profilePicKey) : null,
      isBlocked: u.isBlocked,
      canViewSalesStats: u.canViewSalesStats,
      createdAt: u.createdAt.toISOString(),
    };
  }
}
