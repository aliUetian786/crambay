import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import type { UpdateProfileInput } from '@noteloop/shared';
import { CatalogService } from '../catalog/catalog.service';
import { assertImage } from '../common/files';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { userInclude, UserMapper } from './user.mapper';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: CatalogService,
    private readonly storage: StorageService,
    private readonly mapper: UserMapper,
  ) {}

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: userInclude });
    if (!user) throw new NotFoundException('User not found');
    return this.mapper.toDto(user);
  }

  async updateProfile(userId: string, input: UpdateProfileInput) {
    const current = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { subjects: true } });
    const universityId = input.universityId ?? current.universityId;
    const departmentId = input.departmentId ?? current.departmentId;
    // Changing university/department invalidates old subjects unless new ones are sent.
    const hierarchyChanged = universityId !== current.universityId || departmentId !== current.departmentId;
    const subjectIds = input.subjectIds ?? (hierarchyChanged ? undefined : current.subjects.map((s) => s.subjectId));

    if (hierarchyChanged && !input.subjectIds) {
      throw new BadRequestException({ statusCode: 400, message: 'Pick your subjects for the new department', errors: { subjectIds: ['Required'] } });
    }
    if (universityId && departmentId) await this.catalog.assertHierarchy(universityId, departmentId, subjectIds ?? []);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { name: input.name, universityId, departmentId },
      });
      if (subjectIds) {
        await tx.userSubject.deleteMany({ where: { userId } });
        await tx.userSubject.createMany({ data: subjectIds.map((subjectId) => ({ userId, subjectId })) });
      }
    });
    return this.me(userId);
  }

  async setAvatar(userId: string, file: Express.Multer.File | undefined) {
    const { mime, ext } = assertImage(file, 'Profile picture');
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { profilePicKey: true } });
    const key = `${userId}/${randomUUID()}.${ext}`;
    await this.storage.put('avatars', key, file!.buffer, mime);
    await this.prisma.user.update({ where: { id: userId }, data: { profilePicKey: key } });
    if (user.profilePicKey) await this.storage.remove('avatars', user.profilePicKey).catch(() => undefined);
    return this.me(userId);
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!user.passwordHash) throw new BadRequestException('Your account uses Google sign-in and has no password');
    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new BadRequestException({ statusCode: 400, message: 'Current password is incorrect', errors: { currentPassword: ['Incorrect password'] } });
    }
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await bcrypt.hash(newPassword, 12) } }),
      // Log out other sessions.
      this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
  }
}
