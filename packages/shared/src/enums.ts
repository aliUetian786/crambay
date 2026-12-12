// Mirrors the Prisma enums. Kept as const objects so they work in RN, Next and Nest alike.

export const Role = {
  SELLER: 'SELLER',
  BUYER: 'BUYER',
  ADMIN: 'ADMIN',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

/** Roles a user may pick for themselves at sign-up. ADMIN is never self-assignable. */
export const SELF_ASSIGNABLE_ROLES = [Role.SELLER, Role.BUYER] as const;
export type SelfAssignableRole = (typeof SELF_ASSIGNABLE_ROLES)[number];

export const AuthProvider = {
  EMAIL: 'EMAIL',
  GOOGLE: 'GOOGLE',
} as const;
export type AuthProvider = (typeof AuthProvider)[keyof typeof AuthProvider];

export const NoteStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;
export type NoteStatus = (typeof NoteStatus)[keyof typeof NoteStatus];

/**
 * Order lifecycle:
 * AWAITING_PAYMENT: order number issued when a buyer opens a note; nothing paid/confirmed yet.
 * PENDING: buyer says they paid (in-app proof or WhatsApp confirmation); waiting for an admin.
 * APPROVED / REJECTED: admin decision. REVOKED: admin took access away.
 */
export const PurchaseStatus = {
  AWAITING_PAYMENT: 'AWAITING_PAYMENT',
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  REVOKED: 'REVOKED',
} as const;
export type PurchaseStatus = (typeof PurchaseStatus)[keyof typeof PurchaseStatus];

/** How the buyer paid. MANUAL = proof uploaded and reviewed by admin. GATEWAY reserved for a future online gateway. */
export const PaymentMethod = {
  MANUAL: 'MANUAL',
  GATEWAY: 'GATEWAY',
} as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

/** How the buyer told us they paid. */
export const ConfirmChannel = {
  IN_APP: 'IN_APP',
  WHATSAPP: 'WHATSAPP',
} as const;
export type ConfirmChannel = (typeof ConfirmChannel)[keyof typeof ConfirmChannel];

export const NotificationType = {
  PURCHASE_SUBMITTED: 'PURCHASE_SUBMITTED',
  PURCHASE_APPROVED: 'PURCHASE_APPROVED',
  PURCHASE_REJECTED: 'PURCHASE_REJECTED',
  ACCESS_EXTENDED: 'ACCESS_EXTENDED',
  ACCESS_REVOKED: 'ACCESS_REVOKED',
  ACCESS_EXPIRED: 'ACCESS_EXPIRED',
  NOTE_APPROVED: 'NOTE_APPROVED',
  NOTE_REJECTED: 'NOTE_REJECTED',
  NOTE_SOLD: 'NOTE_SOLD',
  SYSTEM: 'SYSTEM',
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

export const ViewerMode = {
  PREVIEW: 'PREVIEW',
  FULL: 'FULL',
} as const;
export type ViewerMode = (typeof ViewerMode)[keyof typeof ViewerMode];
