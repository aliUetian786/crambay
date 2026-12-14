import { Injectable } from '@nestjs/common';
import type { NotificationType, Prisma } from '@prisma/client';
import type { NotificationDto } from '@nootloop/shared';
import { env } from '../config/env';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';

interface NotifyInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string;
  /** Also send an email (best effort). */
  email?: boolean;
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  async notify(input: NotifyInput, tx: Prisma.TransactionClient = this.prisma) {
    await tx.notification.create({
      data: { userId: input.userId, type: input.type, title: input.title, message: input.message, link: input.link },
    });
    if (input.email) {
      const user = await tx.user.findUnique({ where: { id: input.userId }, select: { email: true } });
      if (user) {
        void this.mail.send({
          to: user.email,
          subject: input.title,
          heading: input.title,
          body: input.message,
          cta: input.link ? { label: 'Open NootLoop', url: `${env().WEB_URL}${input.link}` } : undefined,
        });
      }
    }
  }

  /** Notify every active admin (e.g. a new payment proof is waiting). */
  async notifyAdmins(input: Omit<NotifyInput, 'userId'>) {
    const admins = await this.prisma.user.findMany({
      where: { role: 'ADMIN', isBlocked: false, deletedAt: null },
      select: { id: true },
    });
    if (!admins.length) return;
    await this.prisma.notification.createMany({
      data: admins.map((a) => ({ userId: a.id, type: input.type, title: input.title, message: input.message, link: input.link })),
    });
  }

  async list(userId: string, page: number, pageSize: number) {
    const [items, total, unread] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.notification.count({ where: { userId } }),
      this.prisma.notification.count({ where: { userId, read: false } }),
    ]);
    return {
      items: items.map(toDto),
      total,
      page,
      pageSize,
      unread,
    };
  }

  unreadCount(userId: string) {
    return this.prisma.notification.count({ where: { userId, read: false } });
  }

  async markRead(userId: string, id: string) {
    await this.prisma.notification.updateMany({ where: { id, userId }, data: { read: true } });
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({ where: { userId, read: false }, data: { read: true } });
  }
}

function toDto(n: { id: string; type: NotificationType; title: string; message: string; link: string | null; read: boolean; createdAt: Date }): NotificationDto {
  return { ...n, createdAt: n.createdAt.toISOString() };
}
