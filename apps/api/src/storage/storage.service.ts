export type Bucket = 'notes' | 'proofs' | 'avatars';

/**
 * Private object storage. Nothing stored here is ever publicly readable:
 * - note PDFs are only streamed through the viewer endpoint (watermarked, access checked)
 * - proofs/avatars are exposed through short-lived signed URLs only
 */
export abstract class StorageService {
  abstract put(bucket: Bucket, key: string, data: Buffer, contentType: string): Promise<void>;
  abstract get(bucket: Bucket, key: string): Promise<Buffer>;
  abstract remove(bucket: Bucket, key: string): Promise<void>;
  /** Short-lived URL. Never call this for the `notes` bucket. */
  abstract signedUrl(bucket: Bucket, key: string, expiresInSeconds: number): Promise<string>;
}
