import { BadRequestException, Injectable } from '@nestjs/common';
import { env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Single place that decides which email addresses may sign up.
 * Today any email is allowed. To require university emails later, fill University.emailDomains
 * (admin settings) and set ENFORCE_UNIVERSITY_EMAIL=true — no other code changes needed.
 */
@Injectable()
export class EmailPolicyService {
  constructor(private readonly prisma: PrismaService) {}

  async assertAllowed(email: string, universityId: string | null | undefined) {
    if (!env().ENFORCE_UNIVERSITY_EMAIL || !universityId) return;
    const uni = await this.prisma.university.findUnique({ where: { id: universityId }, select: { emailDomains: true, name: true } });
    if (!uni?.emailDomains.length) return;
    const domain = email.split('@')[1]?.toLowerCase() ?? '';
    const ok = uni.emailDomains.some((d) => domain === d || domain.endsWith(`.${d}`));
    if (!ok) {
      throw new BadRequestException({
        statusCode: 400,
        message: `Please use your ${uni.name} email address (${uni.emailDomains.join(', ')})`,
        errors: { email: ['University email required'] },
      });
    }
  }
}
