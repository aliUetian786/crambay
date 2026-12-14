import { Body, Controller, Get, Headers, HttpCode, Injectable, Logger, Module, Param, Post, UnauthorizedException, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import { createOrderSchema, CreateOrderInput, createPurchaseSchema, CreatePurchaseInput } from '@nootloop/shared';
import type { AuthUser } from '../common/auth-user';
import { CurrentUser, Public, RequireVerified, Roles } from '../common/decorators';
import { env } from '../config/env';
import { IMAGE_UPLOAD_LIMIT } from '../common/files';
import { ZodPipe } from '../common/zod.pipe';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { ManualPaymentProvider, PaymentProviders } from './payment-provider';
import { PurchasesService } from './purchases.service';

@Controller('purchases')
export class PurchasesController {
  constructor(private readonly purchases: PurchasesService) {}

  /** Admin-configured accounts the buyer should pay into (JazzCash, Easypaisa, bank…). */
  @Get('payment-info')
  paymentInfo() {
    return this.purchases.paymentInfo();
  }

  /** Order number for a note (created the first time the buyer opens it, then reused). */
  @Roles('BUYER')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('orders')
  @HttpCode(200)
  order(@CurrentUser() user: AuthUser, @Body(new ZodPipe(createOrderSchema)) body: CreateOrderInput) {
    return this.purchases.order(user, body.noteId);
  }

  /** "I've paid — confirm on WhatsApp": marks the order for admin review. */
  @Roles('BUYER')
  @RequireVerified()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post(':id/whatsapp')
  @HttpCode(200)
  confirmWhatsapp(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.purchases.confirmWhatsapp(user, id);
  }

  /** In-app confirmation: transaction ID + screenshot. */
  @Roles('BUYER')
  @RequireVerified()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post()
  @UseInterceptors(FileInterceptor('proof', { limits: { fileSize: IMAGE_UPLOAD_LIMIT } }))
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(createPurchaseSchema)) body: CreatePurchaseInput,
    @UploadedFile() proof: Express.Multer.File,
  ) {
    return this.purchases.create(user, body, proof);
  }

  /** All purchases of the buyer (My purchases + Purchase history are filtered client side). */
  @Roles('BUYER')
  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.purchases.mine(user.id);
  }

  @Get(':id/proof')
  proof(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.purchases.proofUrl(user, id);
  }
}

/**
 * Section 7.8: access locks automatically. Every request already checks accessEnd, so this job
 * only tells buyers their access ended (once per purchase).
 */
@Injectable()
export class AccessExpiryJob {
  private readonly logger = new Logger(AccessExpiryJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES)
  async run() {
    const now = new Date();
    const expired = await this.prisma.purchase.findMany({
      where: { status: 'APPROVED', accessEnd: { lte: now }, expiryNotifiedAt: null },
      include: { note: { select: { id: true, title: true } } },
      take: 500,
    });
    for (const p of expired) {
      await this.prisma.$transaction(async (tx) => {
        const res = await tx.purchase.updateMany({ where: { id: p.id, expiryNotifiedAt: null }, data: { expiryNotifiedAt: now } });
        if (!res.count) return;
        await this.notifications.notify(
          {
            userId: p.buyerId,
            type: 'ACCESS_EXPIRED',
            title: 'Access expired',
            message: `Your access to "${p.note.title}" has ended. Buy again to keep reading.`,
            link: `/notes/${p.note.id}`,
          },
          tx,
        );
      });
    }
    if (expired.length) this.logger.log(`Notified ${expired.length} expired purchase(s)`);
  }
}

/**
 * Same job, triggered over HTTP by Vercel Cron (serverless has no long-running timers).
 * Vercel sends `Authorization: Bearer <CRON_SECRET>`; without CRON_SECRET the route is disabled.
 */
@Controller('cron')
export class CronController {
  constructor(private readonly job: AccessExpiryJob) {}

  @Public()
  @SkipThrottle()
  @Get('access-expiry')
  async accessExpiry(@Headers('authorization') auth?: string) {
    const secret = env().CRON_SECRET;
    if (!secret || auth !== `Bearer ${secret}`) throw new UnauthorizedException();
    await this.job.run();
    return { ok: true };
  }
}

@Module({
  controllers: [PurchasesController, CronController],
  providers: [PurchasesService, ManualPaymentProvider, PaymentProviders, AccessExpiryJob],
  exports: [PurchasesService],
})
export class PurchasesModule {}
