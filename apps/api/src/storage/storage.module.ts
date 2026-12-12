import { Controller, ForbiddenException, Get, Global, Module, NotFoundException, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { safeEqual } from '../common/crypto';
import { Public } from '../common/decorators';
import { env } from '../config/env';
import { LocalStorageService } from './local.storage';
import { Bucket, StorageService } from './storage.service';
import { SupabaseStorageService } from './supabase.storage';

/** Serves files for the local (dev) driver only, after verifying the HMAC signature and expiry. */
@Controller('files')
export class LocalFilesController {
  constructor(private readonly storage: StorageService) {}

  @Public()
  @Get('local')
  async serve(
    @Query('b') bucket: string,
    @Query('k') key: string,
    @Query('exp') exp: string,
    @Query('sig') sig: string,
    @Res() res: Response,
  ) {
    if (!(this.storage instanceof LocalStorageService)) throw new NotFoundException();
    if (bucket === 'notes' || !['proofs', 'avatars'].includes(bucket)) throw new ForbiddenException();
    const expNum = Number(exp);
    if (!key || !sig || !Number.isFinite(expNum) || expNum < Date.now() / 1000) throw new ForbiddenException('Link expired');
    if (!safeEqual(sig, LocalStorageService.sign(bucket, key, expNum))) throw new ForbiddenException('Invalid signature');

    const data = await this.storage.get(bucket as Bucket, key);
    res.setHeader('Content-Type', await this.storage.contentType(bucket as Bucket, key));
    res.setHeader('Cache-Control', 'private, max-age=60');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.send(data);
  }
}

@Global()
@Module({
  controllers: [LocalFilesController],
  providers: [
    {
      provide: StorageService,
      useClass: env().STORAGE_DRIVER === 'supabase' ? SupabaseStorageService : LocalStorageService,
    },
  ],
  exports: [StorageService],
})
export class StorageModule {}
