import { z } from 'zod';

const bool = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const csv = z
  .string()
  .optional()
  .transform((v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []));

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().default(4000),
    API_PUBLIC_URL: z.string().url().default('http://localhost:4000'),
    WEB_URL: z.string().url().default('http://localhost:3000'),
    CORS_ORIGINS: csv,

    DATABASE_URL: z.string().min(1),

    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    JWT_REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(30),
    FILE_TOKEN_SECRET: z.string().min(32, 'FILE_TOKEN_SECRET must be at least 32 characters'),
    FILE_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(120),
    COOKIE_SECURE: bool,
    // Vercel Cron bearer secret for GET /api/cron/access-expiry (empty = route disabled)
    CRON_SECRET: z.string().optional(),

    GOOGLE_CLIENT_IDS: csv,
    ENFORCE_UNIVERSITY_EMAIL: bool,

    STORAGE_DRIVER: z.enum(['local', 'supabase']).default('local'),
    LOCAL_STORAGE_DIR: z.string().default('./storage'),
    SUPABASE_URL: z.string().optional(),
    SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
    SUPABASE_BUCKET_NOTES: z.string().default('notes'),
    SUPABASE_BUCKET_PROOFS: z.string().default('payment-proofs'),
    SUPABASE_BUCKET_AVATARS: z.string().default('avatars'),

    RESEND_API_KEY: z.string().optional(),
    MAIL_FROM: z.string().default('NoteLoop <no-reply@noteloop.app>'),
  })
  .superRefine((env, ctx) => {
    if (env.STORAGE_DRIVER === 'supabase' && (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required when STORAGE_DRIVER=supabase',
      });
    }
    if (env.NODE_ENV === 'production' && env.STORAGE_DRIVER === 'local') {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'STORAGE_DRIVER=local is not allowed in production' });
    }
  });

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

/** Parse and validate process.env once. Throws with a readable message on bad config. */
export function env(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.') || 'env'}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  cached = parsed.data;
  return cached;
}
