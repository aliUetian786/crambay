import { Injectable, InternalServerErrorException, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { env } from '../config/env';
import { Bucket, StorageService } from './storage.service';

/** Supabase Storage driver. All buckets are created/kept PRIVATE. Uses the service-role key server-side only. */
@Injectable()
export class SupabaseStorageService extends StorageService implements OnModuleInit {
  private readonly logger = new Logger(SupabaseStorageService.name);
  private client!: SupabaseClient;
  private buckets!: Record<Bucket, string>;

  async onModuleInit() {
    const e = env();
    this.client = createClient(e.SUPABASE_URL!, e.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    this.buckets = { notes: e.SUPABASE_BUCKET_NOTES, proofs: e.SUPABASE_BUCKET_PROOFS, avatars: e.SUPABASE_BUCKET_AVATARS };
    // Awaited (not fire-and-forget): on serverless the instance is frozen after each response,
    // which kills a pending background request and logs a spurious "fetch failed".
    await this.ensureBuckets().catch((err: Error) => this.logger.warn(`Bucket check failed: ${err.message}`));
  }

  private async ensureBuckets() {
    await Promise.all(Object.values(this.buckets).map((name) => this.ensureBucket(name)));
  }

  private async ensureBucket(name: string) {
    const { data } = await this.client.storage.getBucket(name);
    if (!data) {
      const { error } = await this.client.storage.createBucket(name, { public: false });
      if (error) this.logger.warn(`Could not create bucket ${name}: ${error.message}`);
      else this.logger.log(`Created private bucket ${name}`);
    } else if (data.public) {
      this.logger.error(`Bucket "${name}" is PUBLIC. Make it private in Supabase — files must never be publicly accessible.`);
    }
  }

  async put(bucket: Bucket, key: string, data: Buffer, contentType: string) {
    const { error } = await this.client.storage.from(this.buckets[bucket]).upload(key, data, { contentType, upsert: true });
    if (error) throw new InternalServerErrorException(`Upload failed: ${error.message}`);
  }

  async get(bucket: Bucket, key: string): Promise<Buffer> {
    const { data, error } = await this.client.storage.from(this.buckets[bucket]).download(key);
    if (error || !data) throw new NotFoundException('File not found');
    return Buffer.from(await data.arrayBuffer());
  }

  async remove(bucket: Bucket, key: string) {
    const { error } = await this.client.storage.from(this.buckets[bucket]).remove([key]);
    if (error) this.logger.warn(`Failed to delete ${bucket}/${key}: ${error.message}`);
  }

  async uploadUrl(bucket: Bucket, key: string): Promise<string | null> {
    const { data, error } = await this.client.storage.from(this.buckets[bucket]).createSignedUploadUrl(key);
    if (error || !data) throw new InternalServerErrorException(`Could not start the upload: ${error?.message ?? 'unknown error'}`);
    return data.signedUrl;
  }

  async signedUrl(bucket: Bucket, key: string, expiresInSeconds: number): Promise<string> {
    if (bucket === 'notes') throw new Error('Note PDFs are never exposed via signed storage URLs');
    const { data, error } = await this.client.storage.from(this.buckets[bucket]).createSignedUrl(key, expiresInSeconds);
    if (error || !data) throw new NotFoundException('File not found');
    return data.signedUrl;
  }
}
