export const APP_NAME = 'NootLoop';

/** Currency used for display. Prices are stored as whole units (e.g. rupees) in integers. */
export const CURRENCY = 'PKR';

export const PASSWORD_MIN_LENGTH = 8;
export const MAX_NOTE_FILE_MB = 50;
export const MAX_IMAGE_FILE_MB = 5;

/**
 * Whether buying and uploading need a verified email. Off for now: no email sender (Resend) is set up yet,
 * so nobody could verify. Turn it on once RESEND_API_KEY is configured, then rebuild API, web and mobile.
 */
export const EMAIL_VERIFICATION_REQUIRED = false;
export const MAX_PRICE = 100_000;
export const MAX_SEMESTER = 12;

export const DEFAULT_PREVIEW_PAGES = 2;
export const MAX_PREVIEW_PAGES = 5;

/** Access durations the admin can choose when approving a purchase (Section 8). */
export const AccessDuration = {
  ONE_DAY: 'ONE_DAY',
  TWO_WEEKS: 'TWO_WEEKS',
  ONE_MONTH: 'ONE_MONTH',
  FOUR_MONTHS: 'FOUR_MONTHS',
  CUSTOM: 'CUSTOM',
} as const;
export type AccessDuration = (typeof AccessDuration)[keyof typeof AccessDuration];

export const ACCESS_DURATION_LABELS: Record<AccessDuration, string> = {
  ONE_DAY: '1 day',
  TWO_WEEKS: '2 weeks',
  ONE_MONTH: '1 month',
  FOUR_MONTHS: '4 months',
  CUSTOM: 'Custom',
};

/** Longest custom access an admin can grant in one step. */
export const MAX_CUSTOM_ACCESS_DAYS = 730;

const DAY_MS = 24 * 60 * 60 * 1000;

function addMonths(date: Date, months: number): Date {
  const d = new Date(date.getTime());
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  // Clamp e.g. Jan 31 + 1 month -> Feb 28/29 instead of rolling into March.
  if (d.getDate() < day) d.setDate(0);
  return d;
}

/**
 * Compute the end of an access window.
 * @param from   start of the window (approval time, or the current end when extending)
 * @param duration preset or CUSTOM
 * @param customDays required when duration is CUSTOM
 */
export function computeAccessEnd(from: Date, duration: AccessDuration, customDays?: number): Date {
  switch (duration) {
    case 'ONE_DAY':
      return new Date(from.getTime() + DAY_MS);
    case 'TWO_WEEKS':
      return new Date(from.getTime() + 14 * DAY_MS);
    case 'ONE_MONTH':
      return addMonths(from, 1);
    case 'FOUR_MONTHS':
      return addMonths(from, 4);
    case 'CUSTOM': {
      if (!customDays || customDays < 1 || customDays > MAX_CUSTOM_ACCESS_DAYS) {
        throw new Error(`Custom duration must be between 1 and ${MAX_CUSTOM_ACCESS_DAYS} days`);
      }
      return new Date(from.getTime() + customDays * DAY_MS);
    }
    default:
      throw new Error(`Unknown access duration: ${String(duration)}`);
  }
}

/** Human readable "3 days left" / "5 hours left" / "Expired". */
export function formatRemaining(accessEnd: string | Date | null | undefined, now: Date = new Date()): string {
  if (!accessEnd) return '—';
  const ms = new Date(accessEnd).getTime() - now.getTime();
  if (ms <= 0) return 'Expired';
  const days = Math.floor(ms / DAY_MS);
  if (days >= 1) return `${days} day${days === 1 ? '' : 's'} left`;
  const hours = Math.floor(ms / (60 * 60 * 1000));
  if (hours >= 1) return `${hours} hour${hours === 1 ? '' : 's'} left`;
  const mins = Math.max(1, Math.floor(ms / 60000));
  return `${mins} min left`;
}

export function formatPrice(amount: number): string {
  return `${CURRENCY} ${amount.toLocaleString('en-US')}`;
}

/** Keys of the admin-editable settings table. */
export const SettingKey = {
  PAYMENT_ACCOUNTS: 'paymentAccounts',
  DEFAULT_PREVIEW_PAGES: 'defaultPreviewPages',
  PAYMENT_INSTRUCTIONS: 'paymentInstructions',
  WHATSAPP_NUMBER: 'whatsappNumber',
} as const;
export type SettingKey = (typeof SettingKey)[keyof typeof SettingKey];

// ---------------------------------------------------------------------------
// Device limit
// ---------------------------------------------------------------------------

/** A (non-admin) account can be signed in on at most this many devices at once. */
export const MAX_DEVICES = 2;
/** Once an account has used MAX_DEVICES devices, a new device can only be added this long after the last one. */
export const NEW_DEVICE_COOLDOWN_HOURS = 24;

// ---------------------------------------------------------------------------
// Orders & WhatsApp confirmation
// ---------------------------------------------------------------------------

/** Order numbers look like NL-7K3P9Q (no 0/O/1/I so they are easy to read out). */
export const ORDER_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
/** Prefix of new order numbers. Orders made before the NootLoop rename start with CB- and stay valid. */
export const ORDER_CODE_PREFIX = 'NL-';
export const ORDER_CODE_PATTERN = /^(NL|CB)-[2-9A-HJ-NP-Z]{6}$/;

/** Keep digits only: "+92 300-1234567" -> "923001234567" (the format wa.me expects). */
export const normalizeWhatsapp = (n: string) => n.replace(/\D/g, '');

export interface PaymentMessageInput {
  orderCode: string;
  noteTitle: string;
  amount: number;
  buyerName: string;
  buyerEmail: string;
  transactionId?: string | null;
  paidTo?: string | null;
}

/** The message a buyer sends the admin on WhatsApp after paying. Same text on web and mobile. */
export function paymentConfirmationMessage(m: PaymentMessageInput): string {
  return [
    `Payment confirmation - ${APP_NAME}`,
    `Order no: ${m.orderCode}`,
    `Note: ${m.noteTitle}`,
    `Amount: ${formatPrice(m.amount)}`,
    m.paidTo ? `Paid to: ${m.paidTo}` : null,
    `Transaction ID: ${m.transactionId || '(attached in screenshot)'}`,
    `Name: ${m.buyerName}`,
    `Account email: ${m.buyerEmail}`,
    '',
    'Payment screenshot attached.',
  ]
    .filter((l) => l !== null)
    .join('\n');
}

/** wa.me deep link that opens WhatsApp with the message pre-filled. */
export const whatsappLink = (number: string, text: string) =>
  `https://wa.me/${normalizeWhatsapp(number)}?text=${encodeURIComponent(text)}`;
