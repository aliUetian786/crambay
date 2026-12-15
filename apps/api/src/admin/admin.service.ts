import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  AdminStatsDto,
  AdminUpdateNoteInput,
  AdminUpdateUserInput,
  AdminUserDto,
  adminListNotesSchema,
  adminListUsersSchema,
  MAX_PREVIEW_PAGES,
  RejectInput,
} from '@noteloop/shared';
import type { z } from 'zod';
import { activeAccessWhere } from '../access/access.service';
import { ActivityService } from '../activity/activity.service';
import { TokensService } from '../auth/tokens.service';
import { CatalogService } from '../catalog/catalog.service';
import { DevicesService } from '../devices/devices.service';
import type { AuthUser } from '../common/auth-user';
import { paged, paginate } from '../common/pagination';
import { effectivePrice, noteInclude, toAdminNote } from '../notes/note.mapper';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { userInclude, UserMapper } from '../users/user.mapper';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mapper: UserMapper,
    private readonly catalog: CatalogService,
    private readonly tokens: TokensService,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
    private readonly devices: DevicesService,
  ) {}

  // ------------------------------------------------------------------ dashboard

  async stats(): Promise<AdminStatsDto> {
    const live = { deletedAt: null };
    const since = new Date(Date.now() - 30 * 86_400_000);
    const paid: Prisma.PurchaseWhereInput = { status: { in: ['APPROVED', 'REVOKED'] }, approvedById: { not: null } };
    const [totalUsers, sellers, buyers, blockedUsers, totalNotes, pendingNotes, approvedNotes, pendingPayments, activeAccesses, revenue, revenue30] =
      await Promise.all([
        this.prisma.user.count({ where: live }),
        this.prisma.user.count({ where: { ...live, role: 'SELLER' } }),
        this.prisma.user.count({ where: { ...live, role: 'BUYER' } }),
        this.prisma.user.count({ where: { ...live, isBlocked: true } }),
        this.prisma.note.count({ where: live }),
        this.prisma.note.count({ where: { ...live, status: 'PENDING' } }),
        this.prisma.note.count({ where: { ...live, status: 'APPROVED' } }),
        this.prisma.purchase.count({ where: { status: 'PENDING' } }),
        this.prisma.purchase.count({ where: activeAccessWhere() }),
        this.prisma.purchase.aggregate({ where: paid, _sum: { amount: true } }),
        this.prisma.purchase.aggregate({ where: { ...paid, reviewedAt: { gte: since } }, _sum: { amount: true } }),
      ]);
    return {
      totalUsers,
      sellers,
      buyers,
      blockedUsers,
      totalNotes,
      pendingNotes,
      approvedNotes,
      pendingPayments,
      activeAccesses,
      revenue: revenue._sum.amount ?? 0,
      revenueLast30Days: revenue30._sum.amount ?? 0,
    };
  }

  // ------------------------------------------------------------------ users

  async listUsers(q: z.infer<typeof adminListUsersSchema>) {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      role: q.role,
      isBlocked: q.blocked === undefined ? undefined : q.blocked === 'true',
    };
    if (q.q) where.OR = [{ name: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }];
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        include: { ...userInclude, _count: { select: { subjects: true, notes: true, purchases: true } } },
        orderBy: { createdAt: 'desc' },
        ...paginate(q.page, q.pageSize),
      }),
      this.prisma.user.count({ where }),
    ]);
    const deviceCounts = new Map((await this.devices.countActive(rows.map((u) => u.id))).map((r) => [r.userId, r._count]));
    const items: AdminUserDto[] = await Promise.all(
      rows.map(async (u) => ({
        ...(await this.mapper.toDto(u)),
        notesCount: u._count.notes,
        purchasesCount: u._count.purchases,
        activeDevices: deviceCounts.get(u.id) ?? 0,
      })),
    );
    return paged(items, total, q.page, q.pageSize);
  }

  async getUser(id: string): Promise<AdminUserDto> {
    const u = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: { ...userInclude, _count: { select: { subjects: true, notes: true, purchases: true } } },
    });
    if (!u) throw new NotFoundException('User not found');
    const [devices] = await this.devices.countActive([u.id]);
    return { ...(await this.mapper.toDto(u)), notesCount: u._count.notes, purchasesCount: u._count.purchases, activeDevices: devices?._count ?? 0 };
  }

  /** Lost phone / new phone: sign the user out on every device. */
  async resetDevices(admin: AuthUser, id: string) {
    const user = await this.prisma.user.findFirst({ where: { id, deletedAt: null } });
    if (!user) throw new NotFoundException('User not found');
    await this.devices.reset(id);
    await this.activity.log(admin.id, 'DEVICES_RESET', `Reset devices of ${user.email}`, { type: 'user', id });
    await this.notifications.notify({
      userId: id,
      type: 'SYSTEM',
      title: 'Devices reset',
      message: 'An admin signed you out on all devices. You can now sign in on any 2 devices.',
    });
    return this.getUser(id);
  }

  async updateUser(admin: AuthUser, id: string, input: AdminUpdateUserInput) {
    const user = await this.prisma.user.findFirst({ where: { id, deletedAt: null } });
    if (!user) throw new NotFoundException('User not found');
    if (id === admin.id && (input.isBlocked || (input.role && input.role !== 'ADMIN'))) {
      throw new BadRequestException("You can't block yourself or remove your own admin role");
    }
    const universityId = input.universityId ?? user.universityId;
    const departmentId = input.departmentId ?? user.departmentId;
    if ((input.universityId || input.departmentId || input.subjectIds) && universityId && departmentId) {
      await this.catalog.assertHierarchy(universityId, departmentId, input.subjectIds ?? []);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          name: input.name,
          role: input.role,
          universityId: input.universityId,
          departmentId: input.departmentId,
          isBlocked: input.isBlocked,
          canViewSalesStats: input.canViewSalesStats,
        },
      });
      if (input.subjectIds) {
        await tx.userSubject.deleteMany({ where: { userId: id } });
        await tx.userSubject.createMany({ data: input.subjectIds.map((subjectId) => ({ userId: id, subjectId })) });
      }
    });
    // Business rule 8: blocked users lose their sessions immediately.
    if (input.isBlocked) await this.tokens.revokeAll(id);

    const changes = Object.keys(input).join(', ');
    await this.activity.log(admin.id, 'USER_UPDATED', `Updated ${user.email} (${changes})`, { type: 'user', id });
    if (input.canViewSalesStats !== undefined && input.canViewSalesStats !== user.canViewSalesStats) {
      await this.notifications.notify({
        userId: id,
        type: 'SYSTEM',
        title: input.canViewSalesStats ? 'Sales stats enabled' : 'Sales stats disabled',
        message: input.canViewSalesStats ? 'You can now see how many people bought each of your notes.' : 'Sales stats were turned off for your account.',
        link: '/seller',
      });
    }
    return this.getUser(id);
  }

  /**
   * Soft delete: the account can't log in and disappears from lists, but purchase/sales records stay
   * intact for accounting. The email is released so the person could register again.
   */
  async deleteUser(admin: AuthUser, id: string) {
    if (id === admin.id) throw new BadRequestException("You can't delete your own account");
    const user = await this.prisma.user.findFirst({ where: { id, deletedAt: null } });
    if (!user) throw new NotFoundException('User not found');
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id },
        data: { deletedAt: new Date(), isBlocked: true, email: `deleted+${id}@noteloop.invalid`, googleId: null, passwordHash: null },
      }),
      this.prisma.note.updateMany({ where: { sellerId: id, deletedAt: null }, data: { deletedAt: new Date() } }),
      this.prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.activity.log(admin.id, 'USER_DELETED', `Deleted user ${user.email}`, { type: 'user', id });
  }

  // ------------------------------------------------------------------ notes

  async listNotes(q: z.infer<typeof adminListNotesSchema>) {
    const where: Prisma.NoteWhereInput = { deletedAt: null, status: q.status, sellerId: q.sellerId };
    if (q.q) {
      where.OR = [
        { title: { contains: q.q, mode: 'insensitive' } },
        { seller: { email: { contains: q.q, mode: 'insensitive' } } },
        { subject: { name: { contains: q.q, mode: 'insensitive' } } },
      ];
    }
    const [rows, total] = await Promise.all([
      this.prisma.note.findMany({
        where,
        include: noteInclude,
        orderBy: q.status === 'PENDING' ? { createdAt: 'asc' } : { createdAt: 'desc' },
        ...paginate(q.page, q.pageSize),
      }),
      this.prisma.note.count({ where }),
    ]);
    const sales = await this.salesFor(rows.map((r) => r.id));
    return paged(rows.map((n) => toAdminNote(n, sales.get(n.id) ?? { count: 0, revenue: 0 })), total, q.page, q.pageSize);
  }

  async getNote(id: string) {
    const n = await this.prisma.note.findFirst({ where: { id, deletedAt: null }, include: noteInclude });
    if (!n) throw new NotFoundException('Note not found');
    const sales = await this.salesFor([id]);
    return toAdminNote(n, sales.get(id) ?? { count: 0, revenue: 0 });
  }

  async updateNote(admin: AuthUser, id: string, input: AdminUpdateNoteInput) {
    const note = await this.prisma.note.findFirst({ where: { id, deletedAt: null } });
    if (!note) throw new NotFoundException('Note not found');
    const data: Prisma.NoteUncheckedUpdateInput = {
      title: input.title,
      description: input.description,
      semester: input.semester,
      adminPrice: input.adminPrice,
      isFeatured: input.isFeatured,
    };
    if (input.adminPrice !== undefined) {
      // Business rule 6: admin override wins; null falls back to the seller's price.
      data.price = effectivePrice({ sellerPrice: note.sellerPrice, adminPrice: input.adminPrice });
    }
    if (input.previewPages !== undefined) {
      data.previewPages = Math.max(1, Math.min(input.previewPages, MAX_PREVIEW_PAGES, note.pageCount - 1));
    }
    if (input.subjectId && input.subjectId !== note.subjectId) {
      const subject = await this.prisma.subject.findUnique({ where: { id: input.subjectId }, include: { department: true } });
      if (!subject) throw new BadRequestException('Subject not found');
      Object.assign(data, { subjectId: subject.id, departmentId: subject.departmentId, universityId: subject.department.universityId });
    }
    await this.prisma.note.update({ where: { id }, data });
    await this.activity.log(admin.id, 'NOTE_EDITED', `Edited note "${note.title}" (${Object.keys(input).join(', ')})`, { type: 'note', id });
    return this.getNote(id);
  }

  async reviewNote(admin: AuthUser, id: string, decision: 'APPROVED' | 'REJECTED', reject?: RejectInput) {
    const note = await this.prisma.note.findFirst({ where: { id, deletedAt: null } });
    if (!note) throw new NotFoundException('Note not found');
    await this.prisma.note.update({
      where: { id },
      data: { status: decision, reviewedAt: new Date(), rejectionReason: decision === 'REJECTED' ? reject!.reason : null },
    });
    const approved = decision === 'APPROVED';
    await this.notifications.notify({
      userId: note.sellerId,
      type: approved ? 'NOTE_APPROVED' : 'NOTE_REJECTED',
      title: approved ? 'Note approved' : 'Note rejected',
      message: approved
        ? `"${note.title}" is now live and visible to buyers.`
        : `"${note.title}" was rejected: ${reject!.reason}`,
      link: '/seller/notes',
      email: true,
    });
    await this.activity.log(note.sellerId, approved ? 'NOTE_APPROVED' : 'NOTE_REJECTED', `"${note.title}" was ${approved ? 'approved' : `rejected (${reject!.reason})`}`, { type: 'note', id });
    await this.activity.log(admin.id, approved ? 'NOTE_APPROVED' : 'NOTE_REJECTED', `${approved ? 'Approved' : 'Rejected'} note "${note.title}"`, { type: 'note', id });
    return this.getNote(id);
  }

  async deleteNote(admin: AuthUser, id: string) {
    const note = await this.prisma.note.findFirst({ where: { id, deletedAt: null } });
    if (!note) throw new NotFoundException('Note not found');
    await this.prisma.note.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.activity.log(admin.id, 'NOTE_DELETED', `Deleted note "${note.title}"`, { type: 'note', id });
  }

  private async salesFor(noteIds: string[]) {
    if (!noteIds.length) return new Map<string, { count: number; revenue: number }>();
    const rows = await this.prisma.purchase.groupBy({
      by: ['noteId'],
      where: { noteId: { in: noteIds }, status: { in: ['APPROVED', 'REVOKED'] }, approvedById: { not: null } },
      _count: { _all: true },
      _sum: { amount: true },
    });
    return new Map(rows.map((r) => [r.noteId, { count: r._count._all, revenue: r._sum.amount ?? 0 }]));
  }

  // ------------------------------------------------------------------ catalog

  createUniversity(name: string, emailDomains: string[] = []) {
    return this.catalogChanged(this.prisma.university.create({ data: { name, emailDomains } }));
  }
  updateUniversity(id: string, name: string, emailDomains?: string[]) {
    return this.catalogChanged(this.prisma.university.update({ where: { id }, data: { name, emailDomains } }));
  }
  deleteUniversity(id: string) {
    return this.catalogChanged(this.prisma.university.delete({ where: { id } }));
  }
  createDepartment(universityId: string, name: string) {
    return this.catalogChanged(this.prisma.department.create({ data: { universityId, name } }));
  }
  updateDepartment(id: string, name: string) {
    return this.catalogChanged(this.prisma.department.update({ where: { id }, data: { name } }));
  }
  deleteDepartment(id: string) {
    return this.catalogChanged(this.prisma.department.delete({ where: { id } }));
  }
  createSubject(departmentId: string, name: string, code?: string) {
    return this.catalogChanged(this.prisma.subject.create({ data: { departmentId, name, code: code || null } }));
  }
  updateSubject(id: string, name: string, code?: string) {
    return this.catalogChanged(this.prisma.subject.update({ where: { id }, data: { name, code: code || null } }));
  }
  deleteSubject(id: string) {
    return this.catalogChanged(this.prisma.subject.delete({ where: { id } }));
  }

  /** Run a catalog write, then drop the cached lists so readers see it immediately. */
  private async catalogChanged<T>(write: Promise<T>): Promise<T> {
    try {
      return await write;
    } finally {
      this.catalog.invalidate();
    }
  }
}
