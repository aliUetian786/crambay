import { Global, Injectable, Module } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Append-only audit log (seller history page, admin auditing). */
@Injectable()
export class ActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async log(
    userId: string | null,
    action: string,
    message: string,
    entity?: { type: string; id: string },
    meta?: Prisma.InputJsonValue,
    tx: Prisma.TransactionClient = this.prisma,
  ) {
    await tx.activityLog.create({
      data: { userId, action, message, entityType: entity?.type, entityId: entity?.id, meta },
    });
  }

  async forUser(userId: string, take = 100) {
    const rows = await this.prisma.activityLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take,
    });
    return rows.map((r) => ({
      id: r.id,
      action: r.action,
      message: r.message,
      entityType: r.entityType,
      entityId: r.entityId,
      createdAt: r.createdAt.toISOString(),
    }));
  }
}

@Global()
@Module({ providers: [ActivityService], exports: [ActivityService] })
export class ActivityModule {}
