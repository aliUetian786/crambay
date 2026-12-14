import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { UserDto } from '@noteloop/shared';
import { isProfileComplete } from '../common/auth.guard';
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
  constructor(private readonly storage: StorageService) {}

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
      avatarUrl: u.profilePicKey ? await this.storage.signedUrl('avatars', u.profilePicKey, 60 * 60).catch(() => null) : null,
      isBlocked: u.isBlocked,
      canViewSalesStats: u.canViewSalesStats,
      createdAt: u.createdAt.toISOString(),
    };
  }
}
