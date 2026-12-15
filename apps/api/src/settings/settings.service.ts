import { Global, Injectable, Module } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  DEFAULT_PREVIEW_PAGES,
  MAX_PREVIEW_PAGES,
  PaymentAccount,
  SettingKey,
  SettingsDto,
  UpdateSettingsInput,
} from '@noteloop/shared';
import { TtlCache } from '../common/cache';
import { PrismaService } from '../prisma/prisma.service';

const DEFAULTS: SettingsDto = {
  paymentAccounts: [],
  paymentInstructions:
    'Send the exact amount to one of the accounts below and keep your order number. Then upload the payment screenshot here, or send it to us on WhatsApp with your order number.',
  defaultPreviewPages: DEFAULT_PREVIEW_PAGES,
  whatsappNumber: '',
};

@Injectable()
export class SettingsService {
  /** Read on every note open and upload, changed rarely: cached briefly, dropped when an admin saves. */
  private readonly cache = new TtlCache<SettingsDto>(20_000, 1);

  constructor(private readonly prisma: PrismaService) {}

  getAll(): Promise<SettingsDto> {
    return this.cache.get('all', () => this.load());
  }

  private async load(): Promise<SettingsDto> {
    const rows = await this.prisma.setting.findMany();
    const map = new Map(rows.map((r) => [r.key, r.value]));
    return {
      paymentAccounts: (map.get(SettingKey.PAYMENT_ACCOUNTS) as PaymentAccount[] | undefined) ?? DEFAULTS.paymentAccounts,
      paymentInstructions: (map.get(SettingKey.PAYMENT_INSTRUCTIONS) as string | undefined) ?? DEFAULTS.paymentInstructions,
      defaultPreviewPages: (map.get(SettingKey.DEFAULT_PREVIEW_PAGES) as number | undefined) ?? DEFAULTS.defaultPreviewPages,
      whatsappNumber: (map.get(SettingKey.WHATSAPP_NUMBER) as string | undefined) ?? DEFAULTS.whatsappNumber,
    };
  }

  async update(input: UpdateSettingsInput): Promise<SettingsDto> {
    const entries = Object.entries(input).filter(([, v]) => v !== undefined) as [string, Prisma.InputJsonValue][];
    await this.prisma.$transaction(
      entries.map(([key, value]) =>
        this.prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } }),
      ),
    );
    this.cache.invalidate();
    return this.getAll();
  }

  async defaultPreviewPages(): Promise<number> {
    return Math.min((await this.getAll()).defaultPreviewPages, MAX_PREVIEW_PAGES);
  }
}

@Global()
@Module({ providers: [SettingsService], exports: [SettingsService] })
export class SettingsModule {}
