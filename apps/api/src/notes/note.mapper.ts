import type { Prisma } from '@prisma/client';
import type { AdminNoteDto, NoteCardDto, SellerNoteDto } from '@nootloop/shared';

export const noteInclude = {
  university: { select: { id: true, name: true } },
  department: { select: { id: true, name: true } },
  subject: { select: { id: true, name: true } },
  seller: { select: { id: true, name: true, email: true, isBlocked: true, deletedAt: true } },
} satisfies Prisma.NoteInclude;

export type NoteWithRelations = Prisma.NoteGetPayload<{ include: typeof noteInclude }>;

/** Business rule 6: the admin price overrides the seller's price. */
export const effectivePrice = (n: { sellerPrice: number; adminPrice: number | null }) => n.adminPrice ?? n.sellerPrice;
// Note.price stores the same value so browse can sort by it; always write it through effectivePrice().

export function toNoteCard(n: NoteWithRelations): NoteCardDto {
  return {
    id: n.id,
    title: n.title,
    description: n.description,
    price: effectivePrice(n),
    semester: n.semester,
    pageCount: n.pageCount,
    previewPages: Math.min(n.previewPages, n.pageCount),
    status: n.status,
    isFeatured: n.isFeatured,
    university: n.university,
    department: n.department,
    subject: n.subject,
    seller: { id: n.seller.id, name: n.seller.name },
    createdAt: n.createdAt.toISOString(),
  };
}

export function toSellerNote(n: NoteWithRelations): SellerNoteDto {
  return {
    ...toNoteCard(n),
    sellerPrice: n.sellerPrice,
    adminPrice: n.adminPrice,
    rejectionReason: n.rejectionReason,
    updatedAt: n.updatedAt.toISOString(),
  };
}

export function toAdminNote(n: NoteWithRelations, sales: { count: number; revenue: number }): AdminNoteDto {
  return {
    ...toSellerNote(n),
    seller: { id: n.seller.id, name: n.seller.name, email: n.seller.email },
    salesCount: sales.count,
    revenue: sales.revenue,
  };
}
