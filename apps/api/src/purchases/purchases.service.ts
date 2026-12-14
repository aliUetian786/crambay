import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, PurchaseStatus } from '@prisma/client';
import {
  ACCESS_DURATION_LABELS,
  AccessGrantInput,
  adminListPurchasesSchema,
  AdminPurchaseDto,
  computeAccessEnd,
  CreatePurchaseInput,
  formatPrice,
  ORDER_CODE_ALPHABET,
  ORDER_CODE_PREFIX,
  PaymentInfoDto,
  PurchaseDto,
  RejectInput,
} from '@noteloop/shared';
import { randomInt } from 'crypto';
import type { z } from 'zod';
import { activeAccessWhere, isActive } from '../access/access.service';
import { ActivityService } from '../activity/activity.service';
import type { AuthUser } from '../common/auth-user';
import { paged, paginate } from '../common/pagination';
import { effectivePrice } from '../notes/note.mapper';
import { visibleNoteWhere } from '../notes/notes.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { StorageService } from '../storage/storage.service';
import { PaymentProviders } from './payment-provider';

const purchaseInclude = {
  note: { select: { id: true, title: true, sellerId: true, subject: { select: { id: true, name: true } } } },
  buyer: { select: { id: true, name: true, email: true } },
  approvedBy: { select: { id: true, name: true } },
} satisfies Prisma.PurchaseInclude;

type PurchaseRow = Prisma.PurchaseGetPayload<{ include: typeof purchaseInclude }>;

const fmtDate = (d: Date) => d.toISOString().slice(0, 10);

/**
 * An admin can approve/reject an order that is PENDING (buyer confirmed) or still AWAITING_PAYMENT
 * (the buyer only sent the order number on WhatsApp and never tapped confirm in the app).
 */
const REVIEWABLE: PurchaseStatus[] = ['PENDING', 'AWAITING_PAYMENT'];

@Injectable()
export class PurchasesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly providers: PaymentProviders,
    private readonly settings: SettingsService,
    private readonly storage: StorageService,
    private readonly notifications: NotificationsService,
    private readonly activity: ActivityService,
  ) {}

  // ------------------------------------------------------------------ buyer

  async paymentInfo(): Promise<PaymentInfoDto> {
    const s = await this.settings.getAll();
    return { accounts: s.paymentAccounts, instructions: s.paymentInstructions, whatsappNumber: s.whatsappNumber };
  }

  /**
   * The buyer's order number for a note. Issued the first time they open the note (preview) and reused
   * until it is approved or rejected, so the number they were given stays the same.
   */
  async order(buyer: AuthUser, noteId: string): Promise<PurchaseDto> {
    const note = await this.buyableNote(buyer, noteId);
    const amount = effectivePrice(note);
    const row = await this.prisma.$transaction(async (tx) => {
      // One open order per buyer+note even if the page is opened twice at once.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${buyer.id} FOR UPDATE`;
      const open = await tx.purchase.findFirst({
        where: { buyerId: buyer.id, noteId, status: { in: ['AWAITING_PAYMENT', 'PENDING'] } },
        orderBy: { createdAt: 'desc' },
      });
      if (open) {
        // Price changed since the number was issued and nothing was paid yet: show the current price.
        if (open.status === 'AWAITING_PAYMENT' && open.amount !== amount) {
          return tx.purchase.update({ where: { id: open.id }, data: { amount }, include: purchaseInclude });
        }
        return tx.purchase.findUniqueOrThrow({ where: { id: open.id }, include: purchaseInclude });
      }
      return tx.purchase.create({
        data: { orderCode: await this.newOrderCode(tx), buyerId: buyer.id, noteId, amount, status: 'AWAITING_PAYMENT' },
        include: purchaseInclude,
      });
    });
    return toDto(row);
  }

  /** In-app confirmation: transaction ID + screenshot. Moves the order to PENDING (admin review). */
  async create(buyer: AuthUser, input: CreatePurchaseInput, proof: Express.Multer.File | undefined): Promise<PurchaseDto> {
    const note = await this.buyableNote(buyer, input.noteId);

    const dupTxn = await this.prisma.purchase.findFirst({
      where: { transactionId: input.transactionId, status: { in: ['PENDING', 'APPROVED'] } },
      select: { id: true },
    });
    if (dupTxn) throw new ConflictException({ statusCode: 409, message: 'This transaction ID has already been used', errors: { transactionId: ['Already used'] } });

    const { accounts } = await this.paymentInfo();
    const account = input.paymentAccountId ? accounts.find((a) => a.id === input.paymentAccountId) : undefined;
    if (input.paymentAccountId && !account) throw new BadRequestException('Selected payment account no longer exists');

    const order = await this.order(buyer, note.id);
    if (order.status === 'PENDING') throw new ConflictException('You already confirmed a payment for this note. An admin is reviewing it.');

    const amount = effectivePrice(note);
    const result = await this.providers.get('MANUAL').initiate({
      buyerId: buyer.id,
      noteId: note.id,
      amount,
      transactionId: input.transactionId,
      proof,
    });

    const res = await this.prisma.purchase.updateMany({
      where: { id: order.id, status: 'AWAITING_PAYMENT' },
      data: {
        status: 'PENDING',
        amount,
        paymentMethod: result.method,
        paymentAccountLabel: account ? `${account.method} — ${account.accountNumber}` : null,
        transactionId: input.transactionId,
        proofImageKey: result.proofImageKey,
        gatewayRef: result.gatewayRef,
        confirmChannel: 'IN_APP',
        submittedAt: new Date(),
      },
    });
    if (!res.count) throw new ConflictException('This order was just updated. Please reload the page.');
    const purchase = await this.load(order.id);
    await this.activity.log(buyer.id, 'PURCHASE_SUBMITTED', `Submitted payment of ${formatPrice(amount)} for "${note.title}" (order ${purchase.orderCode})`, { type: 'purchase', id: purchase.id });
    await this.notifications.notifyAdmins({
      type: 'PURCHASE_SUBMITTED',
      title: 'New payment to review',
      message: `${buyer.name} paid ${formatPrice(amount)} for "${note.title}" (order ${purchase.orderCode}, Txn ${input.transactionId}).`,
      link: '/admin/payments',
    });
    return toDto(purchase);
  }

  /**
   * The buyer tapped "I've paid — confirm on WhatsApp". The app opens WhatsApp with the order number and
   * details; here the order moves to PENDING so admins see it in the review queue.
   */
  async confirmWhatsapp(buyer: AuthUser, purchaseId: string): Promise<PurchaseDto> {
    const p = await this.prisma.purchase.findFirst({ where: { id: purchaseId, buyerId: buyer.id }, include: purchaseInclude });
    if (!p) throw new NotFoundException('Order not found');
    if (p.status === 'PENDING') return toDto(p);
    if (p.status !== 'AWAITING_PAYMENT') throw new BadRequestException(`This order was already ${p.status.toLowerCase()}`);
    if (!(await this.settings.getAll()).whatsappNumber) throw new BadRequestException('WhatsApp confirmation is not available right now. Please upload your screenshot instead.');

    await this.prisma.purchase.updateMany({
      where: { id: p.id, status: 'AWAITING_PAYMENT' },
      data: { status: 'PENDING', confirmChannel: 'WHATSAPP', submittedAt: new Date() },
    });
    await this.activity.log(buyer.id, 'PURCHASE_SUBMITTED', `Confirmed payment for "${p.note.title}" on WhatsApp (order ${p.orderCode})`, { type: 'purchase', id: p.id });
    await this.notifications.notifyAdmins({
      type: 'PURCHASE_SUBMITTED',
      title: 'Payment confirmed on WhatsApp',
      message: `${buyer.name} says they paid ${formatPrice(p.amount)} for "${p.note.title}". Check WhatsApp for order ${p.orderCode}.`,
      link: `/admin/payments?q=${p.orderCode}`,
    });
    return toDto(await this.load(p.id));
  }

  private async buyableNote(buyer: AuthUser, noteId: string) {
    const note = await this.prisma.note.findFirst({ where: { id: noteId, ...visibleNoteWhere } });
    if (!note) throw new NotFoundException('Note not found');
    if (note.sellerId === buyer.id) throw new BadRequestException("You can't buy your own note");
    const active = await this.prisma.purchase.findFirst({ where: { buyerId: buyer.id, noteId, ...activeAccessWhere() }, select: { id: true } });
    if (active) throw new ConflictException('You already have access to this note');
    return note;
  }

  private async newOrderCode(tx: Prisma.TransactionClient): Promise<string> {
    for (let i = 0; i < 10; i++) {
      let code = ORDER_CODE_PREFIX;
      for (let j = 0; j < 6; j++) code += ORDER_CODE_ALPHABET[randomInt(ORDER_CODE_ALPHABET.length)];
      if (!(await tx.purchase.findUnique({ where: { orderCode: code }, select: { id: true } }))) return code;
    }
    throw new Error('Could not generate a unique order number');
  }

  async mine(buyerId: string): Promise<PurchaseDto[]> {
    const rows = await this.prisma.purchase.findMany({
      // Unconfirmed order numbers (issued on every note the buyer opened) are not purchases yet.
      where: { buyerId, status: { not: 'AWAITING_PAYMENT' } },
      include: purchaseInclude,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toDto);
  }

  /** Short-lived signed URL to a payment screenshot: the buyer who uploaded it, or an admin. */
  async proofUrl(user: AuthUser, purchaseId: string) {
    const p = await this.prisma.purchase.findUnique({ where: { id: purchaseId } });
    if (!p || (p.buyerId !== user.id && user.role !== 'ADMIN')) throw new NotFoundException('Purchase not found');
    if (!p.proofImageKey) throw new NotFoundException('No screenshot for this purchase');
    return { url: await this.storage.signedUrl('proofs', p.proofImageKey, 300), expiresIn: 300 };
  }

  // ------------------------------------------------------------------ admin

  async adminList(q: z.infer<typeof adminListPurchasesSchema>) {
    const now = new Date();
    const where: Prisma.PurchaseWhereInput = { status: q.status, buyerId: q.buyerId };
    if (q.access === 'active') Object.assign(where, activeAccessWhere(now));
    if (q.access === 'expired') Object.assign(where, { status: 'APPROVED', accessEnd: { lte: now } });
    if (q.q) {
      where.OR = [
        { orderCode: { contains: q.q.toUpperCase() } },
        { transactionId: { contains: q.q, mode: 'insensitive' } },
        { buyer: { email: { contains: q.q, mode: 'insensitive' } } },
        { buyer: { name: { contains: q.q, mode: 'insensitive' } } },
        { note: { title: { contains: q.q, mode: 'insensitive' } } },
      ];
    }
    const [rows, total] = await Promise.all([
      this.prisma.purchase.findMany({
        where,
        include: purchaseInclude,
        orderBy: q.status === 'PENDING' ? { submittedAt: 'asc' } : { createdAt: 'desc' },
        ...paginate(q.page, q.pageSize),
      }),
      this.prisma.purchase.count({ where }),
    ]);
    return paged(rows.map(toAdminDto), total, q.page, q.pageSize);
  }

  async approve(admin: AuthUser, id: string, grant: AccessGrantInput): Promise<AdminPurchaseDto> {
    const p = await this.load(id);
    if (!REVIEWABLE.includes(p.status)) throw new BadRequestException(`This payment was already ${p.status.toLowerCase()}`);
    const start = new Date();
    const end = computeAccessEnd(start, grant.duration, grant.customDays);

    const updated = await this.prisma.$transaction(async (tx) => {
      // Guard against two admins approving at once.
      const res = await tx.purchase.updateMany({
        where: { id, status: { in: REVIEWABLE } },
        data: { status: 'APPROVED', submittedAt: p.submittedAt ?? start, approvedById: admin.id, reviewedAt: start, accessStart: start, accessEnd: end, rejectionReason: null },
      });
      if (!res.count) throw new ConflictException('This payment was just reviewed by someone else');
      await this.notifications.notify(
        {
          userId: p.buyerId,
          type: 'PURCHASE_APPROVED',
          title: 'Payment approved 🎉',
          message: `Order ${p.orderCode}: you can now read "${p.note.title}" until ${fmtDate(end)} (${durationLabel(grant)}).`,
          link: `/notes/${p.noteId}/view`,
          email: true,
        },
        tx,
      );
      await this.notifySellerOfSale(p, tx);
      await this.activity.log(admin.id, 'PURCHASE_APPROVED', `Approved order ${p.orderCode} of ${p.buyer.email} for "${p.note.title}" (${durationLabel(grant)})`, { type: 'purchase', id }, undefined, tx);
      await this.activity.log(p.buyerId, 'ACCESS_GRANTED', `Access granted to "${p.note.title}" until ${fmtDate(end)}`, { type: 'purchase', id }, undefined, tx);
      return tx.purchase.findUniqueOrThrow({ where: { id }, include: purchaseInclude });
    });
    return toAdminDto(updated);
  }

  async reject(admin: AuthUser, id: string, input: RejectInput): Promise<AdminPurchaseDto> {
    const p = await this.load(id);
    if (!REVIEWABLE.includes(p.status)) throw new BadRequestException(`This payment was already ${p.status.toLowerCase()}`);
    const updated = await this.prisma.$transaction(async (tx) => {
      const res = await tx.purchase.updateMany({
        where: { id, status: { in: REVIEWABLE } },
        data: { status: 'REJECTED', approvedById: admin.id, reviewedAt: new Date(), rejectionReason: input.reason },
      });
      if (!res.count) throw new ConflictException('This payment was just reviewed by someone else');
      await this.notifications.notify(
        {
          userId: p.buyerId,
          type: 'PURCHASE_REJECTED',
          title: 'Payment rejected',
          message: `Your payment for "${p.note.title}" (order ${p.orderCode}) was rejected: ${input.reason}`,
          link: `/notes/${p.noteId}`,
          email: true,
        },
        tx,
      );
      await this.activity.log(admin.id, 'PURCHASE_REJECTED', `Rejected ${p.buyer.email} for "${p.note.title}": ${input.reason}`, { type: 'purchase', id }, undefined, tx);
      return tx.purchase.findUniqueOrThrow({ where: { id }, include: purchaseInclude });
    });
    return toAdminDto(updated);
  }

  /** Extend from the current end (if still active) or from now (if expired / revoked). */
  async extend(admin: AuthUser, id: string, grant: AccessGrantInput): Promise<AdminPurchaseDto> {
    const p = await this.load(id);
    if (p.status !== 'APPROVED' && p.status !== 'REVOKED') throw new BadRequestException('Only approved or revoked purchases can be extended');
    const now = new Date();
    const stillActive = isActive(p, now);
    const from = stillActive ? p.accessEnd! : now;
    const end = computeAccessEnd(from, grant.duration, grant.customDays);
    const updated = await this.prisma.purchase.update({
      where: { id },
      data: {
        status: 'APPROVED',
        accessStart: stillActive ? p.accessStart : now,
        accessEnd: end,
        expiryNotifiedAt: null,
        approvedById: p.approvedById ?? admin.id,
      },
      include: purchaseInclude,
    });
    await this.notifications.notify({
      userId: p.buyerId,
      type: 'ACCESS_EXTENDED',
      title: 'Access extended',
      message: `Your access to "${p.note.title}" now lasts until ${fmtDate(end)}.`,
      link: `/notes/${p.noteId}/view`,
      email: true,
    });
    await this.activity.log(admin.id, 'ACCESS_EXTENDED', `Extended ${p.buyer.email} on "${p.note.title}" to ${fmtDate(end)}`, { type: 'purchase', id });
    return toAdminDto(updated);
  }

  async revoke(admin: AuthUser, id: string): Promise<AdminPurchaseDto> {
    const p = await this.load(id);
    if (p.status !== 'APPROVED') throw new BadRequestException('Only approved purchases can be revoked');
    const updated = await this.prisma.purchase.update({
      where: { id },
      data: { status: 'REVOKED', accessEnd: new Date() },
      include: purchaseInclude,
    });
    await this.notifications.notify({
      userId: p.buyerId,
      type: 'ACCESS_REVOKED',
      title: 'Access revoked',
      message: `Your access to "${p.note.title}" was revoked by an admin.`,
      link: `/purchases`,
    });
    await this.activity.log(admin.id, 'ACCESS_REVOKED', `Revoked ${p.buyer.email} on "${p.note.title}"`, { type: 'purchase', id });
    return toAdminDto(updated);
  }

  private async load(id: string): Promise<PurchaseRow> {
    const p = await this.prisma.purchase.findUnique({ where: { id }, include: purchaseInclude });
    if (!p) throw new NotFoundException('Purchase not found');
    return p;
  }

  /** Sellers only hear about individual sales if the admin lets them see sales stats (rule 7). */
  private async notifySellerOfSale(p: PurchaseRow, tx: Prisma.TransactionClient) {
    const seller = await tx.user.findUnique({ where: { id: p.note.sellerId }, select: { canViewSalesStats: true } });
    if (!seller?.canViewSalesStats) return;
    await this.notifications.notify(
      { userId: p.note.sellerId, type: 'NOTE_SOLD', title: 'You made a sale', message: `Someone bought "${p.note.title}".`, link: '/seller' },
      tx,
    );
  }
}

const durationLabel = (g: AccessGrantInput) =>
  g.duration === 'CUSTOM' ? `${g.customDays} day${g.customDays === 1 ? '' : 's'}` : ACCESS_DURATION_LABELS[g.duration];

function toDto(p: PurchaseRow): PurchaseDto {
  return {
    id: p.id,
    orderCode: p.orderCode,
    amount: p.amount,
    status: p.status,
    transactionId: p.transactionId,
    confirmChannel: p.confirmChannel,
    submittedAt: p.submittedAt?.toISOString() ?? null,
    hasProof: !!p.proofImageKey,
    paymentMethod: p.paymentMethod,
    paymentAccountLabel: p.paymentAccountLabel,
    rejectionReason: p.rejectionReason,
    accessStart: p.accessStart?.toISOString() ?? null,
    accessEnd: p.accessEnd?.toISOString() ?? null,
    hasActiveAccess: isActive(p),
    reviewedAt: p.reviewedAt?.toISOString() ?? null,
    createdAt: p.createdAt.toISOString(),
    note: { id: p.note.id, title: p.note.title, subject: p.note.subject },
  };
}

function toAdminDto(p: PurchaseRow): AdminPurchaseDto {
  return { ...toDto(p), buyer: p.buyer, approvedBy: p.approvedBy };
}

/** Exposed for unit tests. */
export const __test = { toDto, durationLabel };
