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
  /**
   * One-time URL the app can PUT a file to directly, so big uploads skip the API function.
   * Null when the driver has no such URL (local disk): the app then uploads through the API.
   */
  abstract uploadUrl(bucket: Bucket, key: string): Promise<string | null>;
  /** Short-lived URL. Never call this for the `notes` bucket. */
  abstract signedUrl(bucket: Bucket, key: string, expiresInSeconds: number): Promise<string>;
}
