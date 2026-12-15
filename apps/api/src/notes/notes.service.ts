import { BadRequestException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Note, Prisma, User } from '@prisma/client';
import { randomUUID } from 'crypto';
import {
  BrowseNotesQuery,
  CreateNoteFromUploadInput,
  CreateNoteInput,
  MAX_NOTE_FILE_MB,
  NoteUploadTargetDto,
  NoteDetailDto,
  SellerStatsDto,
  UpdateNoteInput,
  ViewerMode,
  ViewerSessionDto,
} from '@noteloop/shared';
import { AccessService } from '../access/access.service';
import { ActivityService } from '../activity/activity.service';
import type { AuthUser } from '../common/auth-user';
import { TtlCache } from '../common/cache';
import { assertPdf, NOTE_UPLOAD_LIMIT } from '../common/files';
import { paged, paginate } from '../common/pagination';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { StorageService } from '../storage/storage.service';
import { effectivePrice, noteInclude, toNoteCard, toSellerNote } from './note.mapper';
import { PdfService } from './pdf.service';

interface FileTokenPayload {
  sub: string;
  nid: string;
  mode: ViewerMode;
  typ: 'file';
}

/** Business rule 1: buyers only ever see approved, non-deleted notes from active sellers. */
export const visibleNoteWhere: Prisma.NoteWhereInput = {
  status: 'APPROVED',
  deletedAt: null,
  seller: { isBlocked: false, deletedAt: null },
};

/** Preview must always leave at least one page locked, otherwise it would give the note away. */
const clampPreview = (requested: number, pageCount: number) => Math.max(1, Math.min(requested, pageCount - 1));

@Injectable()
export class NotesService {
  /** The shared (not personalised) part of the home page: same for everyone, so a few seconds of caching is safe. */
  private readonly publicFeed = new TtlCache<{ featured: ReturnType<typeof toNoteCard>[]; latest: ReturnType<typeof toNoteCard>[] }>(10_000, 1);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly pdf: PdfService,
    private readonly settings: SettingsService,
    private readonly access: AccessService,
    private readonly activity: ActivityService,
    private readonly jwt: JwtService,
  ) {}

  // ------------------------------------------------------------------ browse

  async browse(q: BrowseNotesQuery) {
    const where: Prisma.NoteWhereInput = {
      ...visibleNoteWhere,
      universityId: q.universityId || undefined,
      departmentId: q.departmentId || undefined,
      subjectId: q.subjectId || undefined,
      semester: q.semester || undefined,
    };
    if (q.q) {
      where.OR = [
        { title: { contains: q.q, mode: 'insensitive' } },
        { description: { contains: q.q, mode: 'insensitive' } },
        { subject: { name: { contains: q.q, mode: 'insensitive' } } },
        { subject: { code: { contains: q.q, mode: 'insensitive' } } },
      ];
    }
    const orderBy: Prisma.NoteOrderByWithRelationInput[] =
      q.sort === 'price_asc'
        ? [{ price: 'asc' }, { createdAt: 'desc' }]
        : q.sort === 'price_desc'
          ? [{ price: 'desc' }, { createdAt: 'desc' }]
          : q.sort === 'popular'
            ? [{ purchases: { _count: 'desc' } }, { createdAt: 'desc' }]
            : [{ isFeatured: 'desc' }, { createdAt: 'desc' }];

    const [items, total] = await Promise.all([
      this.prisma.note.findMany({ where, include: noteInclude, orderBy, ...paginate(q.page, q.pageSize) }),
      this.prisma.note.count({ where }),
    ]);
    return paged(items.map(toNoteCard), total, q.page, q.pageSize);
  }

  /** Home page: featured notes, then newest. Personalised by the user's subjects when logged in. */
  async home(user?: AuthUser) {
    // Shared feeds (cached) and the user's own "for you" list load at the same time.
    const [shared, forYou] = await Promise.all([this.publicFeed.get('home', () => this.loadPublicFeed()), user ? this.forYou(user) : []]);
    return { ...shared, forYou };
  }

  private async loadPublicFeed() {
    const [featured, latest] = await Promise.all([
      this.prisma.note.findMany({
        where: { ...visibleNoteWhere, isFeatured: true },
        include: noteInclude,
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      this.prisma.note.findMany({ where: visibleNoteWhere, include: noteInclude, orderBy: { createdAt: 'desc' }, take: 8 }),
    ]);
    return { featured: featured.map(toNoteCard), latest: latest.map(toNoteCard) };
  }

  private async forYou(user: AuthUser) {
    // One query: notes whose subject is one of the user's subjects (no separate round trip for the ids).
    const notes = await this.prisma.note.findMany({
      where: { ...visibleNoteWhere, subject: { users: { some: { userId: user.id } } }, sellerId: { not: user.id } },
      include: noteInclude,
      orderBy: { createdAt: 'desc' },
      take: 8,
    });
    return notes.map(toNoteCard);
  }

  async detail(noteId: string, user?: AuthUser): Promise<NoteDetailDto> {
    const note = await this.prisma.note.findUnique({ where: { id: noteId }, include: noteInclude });
    if (!note) throw new NotFoundException('Note not found');
    const isOwner = !!user && note.sellerId === user.id;
    const isAdmin = user?.role === 'ADMIN';
    const myAccess = user ? await this.access.myAccess(user.id, noteId) : null;
    const visible = await this.isPubliclyVisible(note);
    if (!visible && !isOwner && !isAdmin && !myAccess?.hasActiveAccess) throw new NotFoundException('Note not found');
    return { ...toNoteCard(note), myAccess, isOwner };
  }

  // ------------------------------------------------------------------ seller

  /** Multipart upload through the API (local storage, or small files). */
  async create(seller: AuthUser, input: CreateNoteInput, file: Express.Multer.File | undefined) {
    assertPdf(file);
    const fileKey = this.newNoteKey(seller.id);
    // Check the PDF before storing it, so a bad file is never written.
    const pageCount = await this.checkedPageCount(file!.buffer);
    await this.storage.put('notes', fileKey, file!.buffer, 'application/pdf');
    return this.saveNote(seller, input, fileKey, file!.size, pageCount);
  }

  /** A one-time storage URL for a direct upload, or null url when the storage driver has none. */
  async uploadTarget(seller: AuthUser): Promise<NoteUploadTargetDto> {
    const fileKey = this.newNoteKey(seller.id);
    const url = await this.storage.uploadUrl('notes', fileKey);
    return url ? { url, fileKey } : { url: null, fileKey: null };
  }

  /** Finish a direct upload: the PDF is already in storage under a key this seller was given. */
  async createFromUpload(seller: AuthUser, input: CreateNoteFromUploadInput) {
    const { fileKey, ...fields } = input;
    if (!new RegExp(`^${seller.id}/[0-9a-f-]{36}\\.pdf$`).test(fileKey)) throw new BadRequestException('Invalid upload');
    const data = await this.storage.get('notes', fileKey).catch(() => {
      throw new BadRequestException('The upload did not finish. Please try again.');
    });
    try {
      if (data.length > NOTE_UPLOAD_LIMIT) throw new BadRequestException(`PDF must be at most ${MAX_NOTE_FILE_MB} MB`);
      if (data.subarray(0, 5).toString() !== '%PDF-') throw new BadRequestException('File must be a PDF');
      const pageCount = await this.checkedPageCount(data);
      return await this.saveNote(seller, fields, fileKey, data.length, pageCount);
    } catch (e) {
      await this.storage.remove('notes', fileKey).catch(() => undefined);
      throw e;
    }
  }

  private newNoteKey(sellerId: string) {
    return `${sellerId}/${randomUUID()}.pdf`;
  }

  private async checkedPageCount(data: Buffer) {
    const { pageCount } = await this.pdf.inspect(data);
    if (pageCount < 2) throw new BadRequestException('Notes must have at least 2 pages so a preview can be shown');
    return pageCount;
  }

  /** Create the note row for a PDF already in storage; removes the file again if that fails. */
  private async saveNote(seller: AuthUser, input: CreateNoteInput, fileKey: string, fileSize: number, pageCount: number) {
    try {
      const [subject, defaultPreview] = await Promise.all([
        this.prisma.subject.findUnique({ where: { id: input.subjectId }, include: { department: true } }),
        input.previewPages === undefined ? this.settings.defaultPreviewPages() : Promise.resolve(input.previewPages),
      ]);
      if (!subject) throw new BadRequestException({ statusCode: 400, message: 'Subject not found', errors: { subjectId: ['Invalid subject'] } });
      const previewPages = clampPreview(defaultPreview, pageCount);
      const note = await this.prisma.note.create({
        data: {
          sellerId: seller.id,
          title: input.title,
          description: input.description,
          subjectId: subject.id,
          departmentId: subject.departmentId,
          universityId: subject.department.universityId,
          semester: input.semester,
          sellerPrice: input.price,
          price: input.price,
          fileKey,
          fileSize,
          pageCount,
          previewPages,
        },
        include: noteInclude,
      });
      await this.activity.log(seller.id, 'NOTE_UPLOADED', `Uploaded "${note.title}" (${pageCount} pages)`, { type: 'note', id: note.id });
      return toSellerNote(note);
    } catch (e) {
      await this.storage.remove('notes', fileKey).catch(() => undefined);
      throw e;
    }
  }

  async mine(sellerId: string) {
    const notes = await this.prisma.note.findMany({
      where: { sellerId, deletedAt: null },
      include: noteInclude,
      orderBy: { createdAt: 'desc' },
    });
    return notes.map(toSellerNote);
  }

  async mineOne(sellerId: string, noteId: string) {
    return toSellerNote(await this.ownNote(sellerId, noteId));
  }

  async update(seller: AuthUser, noteId: string, input: UpdateNoteInput) {
    const note = await this.ownNote(seller.id, noteId);
    const data: Prisma.NoteUncheckedUpdateInput = {};
    let contentChanged = false;

    if (input.title !== undefined && input.title !== note.title) (data.title = input.title), (contentChanged = true);
    if (input.description !== undefined && input.description !== note.description) (data.description = input.description), (contentChanged = true);
    if (input.semester !== undefined && input.semester !== note.semester) (data.semester = input.semester), (contentChanged = true);
    if (input.subjectId !== undefined && input.subjectId !== note.subjectId) {
      const subject = await this.prisma.subject.findUnique({ where: { id: input.subjectId }, include: { department: true } });
      if (!subject) throw new BadRequestException('Subject not found');
      data.subjectId = subject.id;
      data.departmentId = subject.departmentId;
      data.universityId = subject.department.universityId;
      contentChanged = true;
    }
    if (input.price !== undefined) {
      data.sellerPrice = input.price;
      data.price = effectivePrice({ sellerPrice: input.price, adminPrice: note.adminPrice });
    }
    if (input.previewPages !== undefined) data.previewPages = clampPreview(input.previewPages, note.pageCount);
    // Content edits go back to the admin for review; price/preview tweaks don't.
    if (contentChanged) Object.assign(data, { status: 'PENDING', rejectionReason: null, reviewedAt: null });

    const updated = await this.prisma.note.update({ where: { id: noteId }, data, include: noteInclude });
    await this.activity.log(
      seller.id,
      'NOTE_UPDATED',
      `Edited "${updated.title}"${contentChanged ? ' (sent for review again)' : ''}`,
      { type: 'note', id: noteId },
    );
    return toSellerNote(updated);
  }

  /** Soft delete: hidden everywhere, but buyers with active access can still read it until expiry. */
  async remove(seller: AuthUser, noteId: string) {
    const note = await this.ownNote(seller.id, noteId);
    await this.prisma.note.update({ where: { id: noteId }, data: { deletedAt: new Date() } });
    await this.activity.log(seller.id, 'NOTE_DELETED', `Deleted "${note.title}"`, { type: 'note', id: noteId });
  }

  async sellerStats(user: AuthUser): Promise<SellerStatsDto> {
    // Business rule 7: hidden unless the admin enabled it for this seller.
    if (!user.canViewSalesStats) throw new ForbiddenException({ statusCode: 403, message: 'Sales stats are not enabled for your account', code: 'STATS_DISABLED' });
    const notes = await this.prisma.note.findMany({
      where: { sellerId: user.id, deletedAt: null },
      select: { id: true, title: true, status: true, sellerPrice: true, adminPrice: true },
      orderBy: { createdAt: 'desc' },
    });
    const sales = await this.prisma.purchase.groupBy({
      by: ['noteId'],
      where: { note: { sellerId: user.id }, status: { in: ['APPROVED', 'REVOKED'] }, approvedById: { not: null } },
      _count: { _all: true },
      _sum: { amount: true },
    });
    const byNote = new Map(sales.map((s) => [s.noteId, s]));
    const rows = notes.map((n) => ({
      id: n.id,
      title: n.title,
      status: n.status,
      price: effectivePrice(n),
      salesCount: byNote.get(n.id)?._count._all ?? 0,
      revenue: byNote.get(n.id)?._sum.amount ?? 0,
    }));
    return {
      totalSales: rows.reduce((a, r) => a + r.salesCount, 0),
      totalRevenue: rows.reduce((a, r) => a + r.revenue, 0),
      notes: rows,
    };
  }

  private async ownNote(sellerId: string, noteId: string) {
    const note = await this.prisma.note.findUnique({ where: { id: noteId }, include: noteInclude });
    // Business rule 5: sellers can only touch their own notes. Same 404 either way to avoid leaking ids.
    if (!note || note.deletedAt || note.sellerId !== sellerId) throw new NotFoundException('Note not found');
    return note;
  }

  // ------------------------------------------------------------------ protected viewer

  /** Decide what this user may see of a note. Re-evaluated on every stream request (rule 4). */
  private async resolveMode(
    note: Note & { seller: Pick<User, 'isBlocked' | 'deletedAt'> },
    user: AuthUser,
  ): Promise<{ mode: ViewerMode; accessEnd: Date | null } | null> {
    if (user.role === 'ADMIN') return { mode: 'FULL', accessEnd: null };
    if (note.sellerId === user.id && !note.deletedAt) return { mode: 'FULL', accessEnd: null };
    const purchase = await this.access.activePurchase(user.id, note.id);
    if (purchase) return { mode: 'FULL', accessEnd: purchase.accessEnd };
    if (await this.isPubliclyVisible(note)) return { mode: 'PREVIEW', accessEnd: null };
    return null;
  }

  private async isPubliclyVisible(note: Pick<Note, 'status' | 'deletedAt' | 'sellerId'> & { seller?: Pick<User, 'isBlocked' | 'deletedAt'> }) {
    if (note.status !== 'APPROVED' || note.deletedAt) return false;
    const seller = note.seller ?? (await this.prisma.user.findUnique({ where: { id: note.sellerId }, select: { isBlocked: true, deletedAt: true } }));
    return !!seller && !seller.isBlocked && !seller.deletedAt;
  }

  async viewerSession(noteId: string, user: AuthUser): Promise<ViewerSessionDto> {
    const note = await this.prisma.note.findUnique({ where: { id: noteId }, include: { seller: true } });
    if (!note) throw new NotFoundException('Note not found');
    const resolved = await this.resolveMode(note, user);
    if (!resolved) throw new NotFoundException('Note not found');
    const { mode, accessEnd } = resolved;

    const payload: FileTokenPayload = { sub: user.id, nid: note.id, mode, typ: 'file' };
    const ttl = env().FILE_TOKEN_TTL_SECONDS;
    const token = await this.jwt.signAsync(payload, { secret: env().FILE_TOKEN_SECRET, expiresIn: ttl });

    return {
      mode,
      url: `${env().API_PUBLIC_URL}/api/viewer/stream/${token}`,
      expiresIn: ttl,
      pageCount: mode === 'FULL' ? note.pageCount : clampPreview(note.previewPages, note.pageCount),
      totalPages: note.pageCount,
      watermark: { name: user.name, email: user.email, date: watermarkDate() },
      accessEnd: accessEnd?.toISOString() ?? null,
    };
  }

  /**
   * Streams the watermarked PDF. Requires BOTH the short-lived signed token in the URL and the
   * user's own Bearer token (so a leaked URL alone is useless), and re-checks access in the DB.
   */
  async stream(token: string, user: AuthUser | undefined): Promise<Uint8Array> {
    if (!user) throw new UnauthorizedException('Please log in');
    let payload: FileTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<FileTokenPayload>(token, { secret: env().FILE_TOKEN_SECRET });
    } catch {
      throw new ForbiddenException({ statusCode: 403, message: 'This viewer link has expired, reopen the note', code: 'FILE_TOKEN_EXPIRED' });
    }
    if (payload.typ !== 'file' || payload.sub !== user.id) throw new ForbiddenException('Invalid viewer link');

    const note = await this.prisma.note.findUnique({ where: { id: payload.nid }, include: { seller: true } });
    if (!note) throw new NotFoundException('Note not found');
    const mode = (await this.resolveMode(note, user))?.mode;
    if (!mode || (payload.mode === 'FULL' && mode !== 'FULL')) throw new ForbiddenException({ statusCode: 403, message: 'Your access to this note has ended', code: 'ACCESS_ENDED' });

    let original = this.pdf.cachedOriginal(note.fileKey);
    if (!original) {
      original = await this.storage.get('notes', note.fileKey);
      this.pdf.cacheOriginal(note.fileKey, original);
    }
    return this.pdf.render(original, {
      pages: mode === 'PREVIEW' ? clampPreview(note.previewPages, note.pageCount) : undefined,
      watermark: { name: user.name, email: user.email, date: watermarkDate() },
    });
  }
}

const watermarkDate = () => new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
