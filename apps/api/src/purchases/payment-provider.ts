import { BadRequestException, Injectable } from '@nestjs/common';
import type { PaymentMethod } from '@prisma/client';
import { randomUUID } from 'crypto';
import { assertImage } from '../common/files';
import { StorageService } from '../storage/storage.service';

export interface PaymentContext {
  buyerId: string;
  noteId: string;
  amount: number;
  transactionId: string;
  proof?: Express.Multer.File;
}

export interface PaymentResult {
  method: PaymentMethod;
  proofImageKey: string | null;
  gatewayRef: string | null;
  /** MANUAL payments always wait for an admin. A gateway could return true after a successful charge. */
  autoApprove: boolean;
}

/**
 * Strategy interface for taking payments. Today only MANUAL exists (bank / JazzCash / Easypaisa
 * transfer + screenshot, reviewed by an admin). To add an online gateway, implement this interface
 * (e.g. create a checkout session, verify a webhook) and register it in PaymentProviders.
 */
export interface PaymentProvider {
  readonly method: PaymentMethod;
  initiate(ctx: PaymentContext): Promise<PaymentResult>;
}

@Injectable()
export class ManualPaymentProvider implements PaymentProvider {
  readonly method = 'MANUAL' as const;

  constructor(private readonly storage: StorageService) {}

  async initiate(ctx: PaymentContext): Promise<PaymentResult> {
    const { mime, ext } = assertImage(ctx.proof, 'Payment screenshot');
    const key = `${ctx.buyerId}/${ctx.noteId}/${randomUUID()}.${ext}`;
    await this.storage.put('proofs', key, ctx.proof!.buffer, mime);
    return { method: 'MANUAL', proofImageKey: key, gatewayRef: null, autoApprove: false };
  }
}

@Injectable()
export class PaymentProviders {
  private readonly providers: Map<PaymentMethod, PaymentProvider>;

  constructor(manual: ManualPaymentProvider) {
    this.providers = new Map<PaymentMethod, PaymentProvider>([[manual.method, manual]]);
  }

  get(method: PaymentMethod): PaymentProvider {
    const p = this.providers.get(method);
    if (!p) throw new BadRequestException(`Payment method ${method} is not available`);
    return p;
  }
}
