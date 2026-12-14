import { Global, Injectable, Module } from '@nestjs/common';
import type { Prisma, Purchase } from '@prisma/client';
import type { MyAccessDto } from '@nootloop/shared';
import { PrismaService } from '../prisma/prisma.service';

/** Business rule 3: full access only between accessStart and accessEnd of an APPROVED purchase. */
export const activeAccessWhere = (now = new Date()): Prisma.PurchaseWhereInput => ({
  status: 'APPROVED',
  accessStart: { lte: now },
  accessEnd: { gt: now },
});

export const isActive = (p: Pick<Purchase, 'status' | 'accessStart' | 'accessEnd'>, now = new Date()) =>
  p.status === 'APPROVED' && !!p.accessStart && !!p.accessEnd && p.accessStart <= now && p.accessEnd > now;

@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  activePurchase(buyerId: string, noteId: string) {
    return this.prisma.purchase.findFirst({
      where: { buyerId, noteId, ...activeAccessWhere() },
      orderBy: { accessEnd: 'desc' },
    });
  }

  /** The buyer's most relevant purchase of a note: active > pending > latest. */
  async myAccess(buyerId: string, noteId: string): Promise<MyAccessDto | null> {
    const purchases = await this.prisma.purchase.findMany({
      // An order number that was never confirmed says nothing about access.
      where: { buyerId, noteId, status: { not: 'AWAITING_PAYMENT' } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    if (!purchases.length) return null;
    const p = purchases.find((x) => isActive(x)) ?? purchases.find((x) => x.status === 'PENDING') ?? purchases[0];
    return {
      purchaseId: p.id,
      orderCode: p.orderCode,
      status: p.status,
      accessStart: p.accessStart?.toISOString() ?? null,
      accessEnd: p.accessEnd?.toISOString() ?? null,
      hasActiveAccess: isActive(p),
      rejectionReason: p.rejectionReason,
    };
  }
}

@Global()
@Module({ providers: [AccessService], exports: [AccessService] })
export class AccessModule {}
