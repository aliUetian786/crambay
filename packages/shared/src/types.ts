import type { AuthProvider, ConfirmChannel, NoteStatus, NotificationType, PurchaseStatus, Role, ViewerMode } from './enums';
import type { PaymentAccount } from './schemas';

/** All dates travel as ISO strings over the wire. */
export type ISODate = string;

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ApiError {
  statusCode: number;
  message: string;
  /** Field level validation errors: { "email": ["Enter a valid email"] } */
  errors?: Record<string, string[]>;
}

export interface LookupItem {
  id: string;
  name: string;
}
export interface UniversityDto extends LookupItem {
  emailDomains: string[];
}
export interface DepartmentDto extends LookupItem {
  universityId: string;
}
export interface SubjectDto extends LookupItem {
  departmentId: string;
  code: string | null;
}
export interface FeaturedSubjectDto extends SubjectDto {
  noteCount: number;
  departmentName: string;
  universityName: string;
}

export interface UserDto {
  id: string;
  name: string;
  email: string;
  role: Role | null; // null until a Google user completes their profile
  authProvider: AuthProvider;
  emailVerified: boolean;
  profileCompleted: boolean;
  university: LookupItem | null;
  department: LookupItem | null;
  subjects: LookupItem[];
  avatarUrl: string | null;
  isBlocked: boolean;
  canViewSalesStats: boolean;
  createdAt: ISODate;
}

export interface AuthResponse {
  user: UserDto;
  accessToken: string;
  /** Returned in the body for mobile clients; web clients also receive it as an httpOnly cookie. */
  refreshToken: string;
  accessTokenExpiresIn: number; // seconds
}

export interface NoteSellerDto {
  id: string;
  name: string;
}

export interface NoteCardDto {
  id: string;
  title: string;
  description: string;
  price: number; // effective price (admin override wins)
  semester: number;
  pageCount: number;
  previewPages: number;
  status: NoteStatus;
  isFeatured: boolean;
  university: LookupItem;
  department: LookupItem;
  subject: LookupItem;
  seller: NoteSellerDto;
  createdAt: ISODate;
}

export interface MyAccessDto {
  purchaseId: string;
  orderCode: string;
  status: PurchaseStatus;
  accessStart: ISODate | null;
  accessEnd: ISODate | null;
  hasActiveAccess: boolean;
  rejectionReason: string | null;
}

export interface NoteDetailDto extends NoteCardDto {
  /** Only for the current viewer: their latest purchase of this note, if any. */
  myAccess: MyAccessDto | null;
  isOwner: boolean;
}

/** Seller's own view of a note, includes prices and review info. */
/**
 * Where the app uploads a note PDF. `url` is a one-time signed storage URL: PUT the PDF bytes there
 * (Content-Type: application/pdf), then POST /seller/notes/from-upload with `fileKey`. When `url` is null
 * (local development storage) the app sends the PDF to POST /seller/notes as multipart instead.
 */
export interface NoteUploadTargetDto {
  url: string | null;
  fileKey: string | null;
}

export interface SellerNoteDto extends NoteCardDto {
  sellerPrice: number;
  adminPrice: number | null;
  rejectionReason: string | null;
  updatedAt: ISODate;
}

export interface AdminNoteDto extends SellerNoteDto {
  salesCount: number;
  revenue: number;
  seller: NoteSellerDto & { email: string };
}

export interface ViewerSessionDto {
  mode: ViewerMode;
  /** Short-lived URL that streams the watermarked PDF through the API. Expires in `expiresIn` seconds. */
  url: string;
  expiresIn: number;
  pageCount: number; // pages included in this session (preview pages or full)
  totalPages: number;
  watermark: { name: string; email: string; date: string };
  accessEnd: ISODate | null;
}

export interface PurchaseDto {
  id: string;
  /** Order number the buyer quotes when paying / confirming on WhatsApp, e.g. NL-7K3P9Q. */
  orderCode: string;
  amount: number;
  status: PurchaseStatus;
  /** null until the buyer submits it in-app (WhatsApp confirmations may not have one). */
  transactionId: string | null;
  confirmChannel: ConfirmChannel | null;
  submittedAt: ISODate | null;
  hasProof: boolean;
  paymentMethod: string;
  paymentAccountLabel: string | null;
  rejectionReason: string | null;
  accessStart: ISODate | null;
  accessEnd: ISODate | null;
  hasActiveAccess: boolean;
  reviewedAt: ISODate | null;
  createdAt: ISODate;
  note: { id: string; title: string; subject: LookupItem };
}

export interface AdminPurchaseDto extends PurchaseDto {
  buyer: { id: string; name: string; email: string };
  approvedBy: { id: string; name: string } | null;
}

export interface NotificationDto {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  createdAt: ISODate;
}

export interface SellerStatsDto {
  totalSales: number;
  totalRevenue: number;
  notes: { id: string; title: string; status: NoteStatus; price: number; salesCount: number; revenue: number }[];
}

export interface ActivityDto {
  id: string;
  action: string;
  message: string;
  entityType: string | null;
  entityId: string | null;
  createdAt: ISODate;
}

export interface AdminStatsDto {
  totalUsers: number;
  sellers: number;
  buyers: number;
  blockedUsers: number;
  totalNotes: number;
  pendingNotes: number;
  approvedNotes: number;
  pendingPayments: number;
  activeAccesses: number;
  revenue: number;
  revenueLast30Days: number;
}

export interface AdminUserDto extends UserDto {
  notesCount: number;
  purchasesCount: number;
  activeDevices: number;
}

export interface PaymentInfoDto {
  accounts: PaymentAccount[];
  instructions: string;
  /** Digits only, with country code. Empty = WhatsApp confirmation is turned off. */
  whatsappNumber: string;
}

export interface SettingsDto {
  paymentAccounts: PaymentAccount[];
  paymentInstructions: string;
  defaultPreviewPages: number;
  whatsappNumber: string;
}

export interface DeviceDto {
  id: string;
  name: string;
  /** When this device was first signed in (starts the 24 h new-device cooldown). */
  addedAt: ISODate;
  lastSeenAt: ISODate;
  isCurrent: boolean;
}

export interface DevicesDto {
  devices: DeviceDto[];
  max: number;
  /** When a brand-new device may next be added, or null if it can be added now (given a free slot). */
  newDeviceAllowedAt: ISODate | null;
}
