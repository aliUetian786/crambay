import { z } from 'zod';
import {
  AccessDuration,
  MAX_CUSTOM_ACCESS_DAYS,
  MAX_PREVIEW_PAGES,
  MAX_PRICE,
  MAX_SEMESTER,
  PASSWORD_MIN_LENGTH,
} from './constants';
import { NoteStatus, PurchaseStatus, Role } from './enums';

// ---------- primitives ----------
const id = z.string().min(1, 'Required');
const trimmed = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`);

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email');
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Password must be at least ${PASSWORD_MIN_LENGTH} characters`)
  .max(128)
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

const selfRole = z.enum([Role.SELLER, Role.BUYER], { errorMap: () => ({ message: 'Choose Seller or Buyer' }) });

/** Accepts ["a","b"] or "a,b" (multipart forms send strings). */
const idList = z.preprocess(
  (v) => (typeof v === 'string' ? v.split(',').map((s) => s.trim()).filter(Boolean) : v),
  z.array(id).min(1, 'Pick at least one subject').max(20),
);

// ---------- auth ----------
export const profileFieldsSchema = z.object({
  role: selfRole,
  universityId: id,
  departmentId: id,
  subjectIds: idList,
});

export const registerSchema = profileFieldsSchema.extend({
  name: trimmed(2, 80, 'Name'),
  email: emailSchema,
  password: passwordSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const googleAuthSchema = z.object({
  idToken: z.string().min(10),
});
export type GoogleAuthInput = z.infer<typeof googleAuthSchema>;

export const completeProfileSchema = profileFieldsSchema;
export type CompleteProfileInput = z.infer<typeof completeProfileSchema>;

export const refreshSchema = z.object({
  refreshToken: z.string().min(10).optional(),
});

export const verifyEmailSchema = z.object({ token: z.string().min(10) });

// ---------- profile ----------
export const updateProfileSchema = z.object({
  name: trimmed(2, 80, 'Name').optional(),
  universityId: id.optional(),
  departmentId: id.optional(),
  subjectIds: idList.optional(),
});
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: passwordSchema,
});

// ---------- notes ----------
const price = z.coerce
  .number({ invalid_type_error: 'Enter a price' })
  .int('Price must be a whole number')
  .min(1, 'Price must be at least 1')
  .max(MAX_PRICE, `Price can't exceed ${MAX_PRICE}`);
const previewPages = z.coerce.number().int().min(1).max(MAX_PREVIEW_PAGES);

export const createNoteSchema = z.object({
  title: trimmed(3, 120, 'Title'),
  description: trimmed(10, 2000, 'Description'),
  subjectId: id,
  semester: z.coerce.number().int().min(1).max(MAX_SEMESTER),
  price,
  previewPages: previewPages.optional(),
});
export type CreateNoteInput = z.infer<typeof createNoteSchema>;

/** Finish an upload made straight to storage with an upload URL from POST /seller/notes/upload-url. */
export const createNoteFromUploadSchema = createNoteSchema.extend({ fileKey: z.string().min(1).max(200) });
export type CreateNoteFromUploadInput = z.infer<typeof createNoteFromUploadSchema>;

export const updateNoteSchema = createNoteSchema.partial();
export type UpdateNoteInput = z.infer<typeof updateNoteSchema>;

export const browseNotesSchema = z.object({
  q: z.string().trim().max(100).optional(),
  universityId: z.string().optional(),
  departmentId: z.string().optional(),
  subjectId: z.string().optional(),
  semester: z.coerce.number().int().min(1).max(MAX_SEMESTER).optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'popular']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
});
export type BrowseNotesQuery = z.infer<typeof browseNotesSchema>;

// ---------- purchases ----------
/** Get (or create) the buyer's order number for a note. Shown with the price and payment details. */
export const createOrderSchema = z.object({ noteId: id });
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

/** In-app payment proof: transaction ID + screenshot (the screenshot is a multipart file field). */
export const createPurchaseSchema = z.object({
  noteId: id,
  transactionId: trimmed(4, 64, 'Transaction ID'),
  paymentAccountId: z.string().max(64).optional(),
});
export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;

const accessDuration = z.enum(['ONE_DAY', 'TWO_WEEKS', 'ONE_MONTH', 'FOUR_MONTHS', 'CUSTOM']);

export const accessGrantSchema = z
  .object({
    duration: accessDuration,
    customDays: z.coerce.number().int().min(1).max(MAX_CUSTOM_ACCESS_DAYS).optional(),
  })
  .refine((v) => v.duration !== AccessDuration.CUSTOM || !!v.customDays, {
    message: 'Enter the number of days for a custom duration',
    path: ['customDays'],
  });
export type AccessGrantInput = z.infer<typeof accessGrantSchema>;

export const rejectSchema = z.object({
  reason: trimmed(3, 500, 'Reason'),
});
export type RejectInput = z.infer<typeof rejectSchema>;

// ---------- admin ----------
export const adminUpdateUserSchema = z.object({
  name: trimmed(2, 80, 'Name').optional(),
  role: z.enum([Role.SELLER, Role.BUYER, Role.ADMIN]).optional(),
  universityId: id.optional(),
  departmentId: id.optional(),
  subjectIds: idList.optional(),
  isBlocked: z.boolean().optional(),
  canViewSalesStats: z.boolean().optional(),
});
export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;

export const adminListUsersSchema = z.object({
  q: z.string().trim().max(100).optional(),
  role: z.enum([Role.SELLER, Role.BUYER, Role.ADMIN]).optional(),
  blocked: z.enum(['true', 'false']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminListNotesSchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum([NoteStatus.PENDING, NoteStatus.APPROVED, NoteStatus.REJECTED]).optional(),
  sellerId: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const adminUpdateNoteSchema = z.object({
  title: trimmed(3, 120, 'Title').optional(),
  description: trimmed(10, 2000, 'Description').optional(),
  subjectId: id.optional(),
  semester: z.coerce.number().int().min(1).max(MAX_SEMESTER).optional(),
  /** null clears the override so the seller price applies again. */
  adminPrice: price.nullable().optional(),
  previewPages: previewPages.optional(),
  isFeatured: z.boolean().optional(),
});
export type AdminUpdateNoteInput = z.infer<typeof adminUpdateNoteSchema>;

export const adminListPurchasesSchema = z.object({
  status: z
    .enum([
      PurchaseStatus.AWAITING_PAYMENT,
      PurchaseStatus.PENDING,
      PurchaseStatus.APPROVED,
      PurchaseStatus.REJECTED,
      PurchaseStatus.REVOKED,
    ])
    .optional(),
  /** Only this buyer's orders (admin opens a user's account and checks their order numbers). */
  buyerId: z.string().max(64).optional(),
  /** active = approved and not yet expired; expired = approved and past accessEnd */
  access: z.enum(['active', 'expired']).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const paymentAccountSchema = z.object({
  id: z.string().min(1).max(64),
  method: trimmed(2, 40, 'Method'), // e.g. "JazzCash", "Easypaisa", "Bank Transfer"
  accountTitle: trimmed(2, 80, 'Account title'),
  accountNumber: trimmed(4, 64, 'Account number'),
  bankName: z.string().trim().max(80).optional(),
});
export type PaymentAccount = z.infer<typeof paymentAccountSchema>;

export const updateSettingsSchema = z.object({
  paymentAccounts: z.array(paymentAccountSchema).max(10).optional(),
  paymentInstructions: z.string().trim().max(1000).optional(),
  defaultPreviewPages: previewPages.optional(),
  /** WhatsApp number buyers send payment confirmations to, with country code (e.g. 923001234567). Empty hides the button. */
  whatsappNumber: z
    .string()
    .trim()
    .max(24)
    .transform((v) => v.replace(/\D/g, ''))
    .refine((v) => v === '' || (v.length >= 10 && v.length <= 15), 'Enter the number with country code, e.g. 923001234567')
    .optional(),
});
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;

export const catalogNameSchema = z.object({ name: trimmed(2, 120, 'Name') });
export const createDepartmentSchema = catalogNameSchema.extend({ universityId: id });
export const createSubjectSchema = catalogNameSchema.extend({
  departmentId: id,
  code: z.string().trim().max(20).optional(),
});
export const createUniversitySchema = catalogNameSchema.extend({
  /** Reserved for a future university-email restriction, e.g. ["nust.edu.pk"]. */
  emailDomains: z.array(z.string().trim().toLowerCase()).max(10).optional(),
});
