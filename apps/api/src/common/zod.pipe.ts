import { BadRequestException, PipeTransform } from '@nestjs/common';
import type { ZodTypeAny, z } from 'zod';

/**
 * Validates and transforms a body/query with a shared Zod schema.
 * Errors come back as { statusCode: 400, message, errors: { field: [msg] } }.
 */
export class ZodPipe<T extends ZodTypeAny> implements PipeTransform<unknown, z.infer<T>> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): z.infer<T> {
    const result = this.schema.safeParse(value ?? {});
    if (result.success) return result.data;
    const errors: Record<string, string[]> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || '_';
      (errors[key] ??= []).push(issue.message);
    }
    const first = result.error.issues[0];
    throw new BadRequestException({
      statusCode: 400,
      message: first ? first.message : 'Validation failed',
      errors,
    });
  }
}
