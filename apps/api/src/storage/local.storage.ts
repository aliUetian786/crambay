import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { promises as fs } from 'fs';
import * as path from 'path';
import { env } from '../config/env';
import { hmac } from '../common/crypto';
import { Bucket, StorageService } from './storage.service';

/**
 * Development-only disk storage. Files live outside any static folder and are only reachable
 * through /api/files/local with an HMAC signature + expiry (same semantics as Supabase signed URLs).
 */
@Injectable()
export class LocalStorageService extends StorageService {
  private readonly logger = new Logger(LocalStorageService.name);
  private readonly root = path.resolve(env().LOCAL_STORAGE_DIR);

  constructor() {
    super();
    this.logger.warn(`Using LOCAL disk storage at ${this.root} (development only)`);
  }

  private filePath(bucket: Bucket, key: string) {
    const full = path.resolve(this.root, bucket, key);
    if (!full.startsWith(path.resolve(this.root, bucket) + path.sep)) throw new NotFoundException('File not found');
    return full;
  }

  async put(bucket: Bucket, key: string, data: Buffer, contentType: string) {
    const p = this.filePath(bucket, key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, data);
    await fs.writeFile(`${p}.meta`, JSON.stringify({ contentType }));
  }

  async uploadUrl(): Promise<string | null> {
    return null;
  }

  async get(bucket: Bucket, key: string): Promise<Buffer> {
    try {
      return await fs.readFile(this.filePath(bucket, key));
    } catch {
      throw new NotFoundException('File not found');
    }
  }

  async contentType(bucket: Bucket, key: string): Promise<string> {
    try {
      const meta = JSON.parse(await fs.readFile(`${this.filePath(bucket, key)}.meta`, 'utf8'));
      return meta.contentType ?? 'application/octet-stream';
    } catch {
      return 'application/octet-stream';
    }
  }

  async remove(bucket: Bucket, key: string) {
    const p = this.filePath(bucket, key);
    await fs.rm(p, { force: true });
    await fs.rm(`${p}.meta`, { force: true });
  }

  async signedUrl(bucket: Bucket, key: string, expiresInSeconds: number): Promise<string> {
    if (bucket === 'notes') throw new Error('Note PDFs are never exposed via signed storage URLs');
    const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const sig = LocalStorageService.sign(bucket, key, exp);
    const q = new URLSearchParams({ b: bucket, k: key, exp: String(exp), sig });
    return `${env().API_PUBLIC_URL}/api/files/local?${q.toString()}`;
  }

  static sign(bucket: string, key: string, exp: number) {
    return hmac(env().FILE_TOKEN_SECRET, `${bucket}:${key}:${exp}`);
  }
}
