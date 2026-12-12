import type { ZodTypeAny, z } from 'zod';
import { ApiError } from './api';

export type FieldErrors = Record<string, string | undefined>;

/** Validate with a shared Zod schema. Returns parsed data or a flat { field: message } map. */
export function validate<T extends ZodTypeAny>(schema: T, data: unknown): { data?: z.infer<T>; errors: FieldErrors } {
  const r = schema.safeParse(data);
  if (r.success) return { data: r.data, errors: {} };
  const errors: FieldErrors = {};
  for (const issue of r.error.issues) {
    const k = String(issue.path[0] ?? '_');
    errors[k] ??= issue.message;
  }
  return { errors };
}

/** Merge server-side field errors into the same shape. */
export function serverErrors(e: unknown): FieldErrors {
  if (!(e instanceof ApiError) || !e.errors) return {};
  return Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k, v[0]]));
}
