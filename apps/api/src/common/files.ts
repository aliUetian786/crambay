import { BadRequestException } from '@nestjs/common';
import { MAX_IMAGE_FILE_MB, MAX_NOTE_FILE_MB } from '@nootloop/shared';

export const NOTE_UPLOAD_LIMIT = MAX_NOTE_FILE_MB * 1024 * 1024;
export const IMAGE_UPLOAD_LIMIT = MAX_IMAGE_FILE_MB * 1024 * 1024;

const IMAGE_SIGNATURES: { mime: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { mime: 'image/jpeg', ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/png', ext: 'png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: 'image/webp', ext: 'webp', test: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
];

/** Check the real file bytes (not the client-sent mimetype). Returns the detected type. */
export function assertImage(file: Express.Multer.File | undefined, label = 'Image'): { mime: string; ext: string } {
  if (!file) throw new BadRequestException(`${label} is required`);
  if (file.size > IMAGE_UPLOAD_LIMIT) throw new BadRequestException(`${label} must be at most ${MAX_IMAGE_FILE_MB} MB`);
  const match = IMAGE_SIGNATURES.find((s) => s.test(file.buffer));
  if (!match) throw new BadRequestException(`${label} must be a JPG, PNG or WebP image`);
  return match;
}

export function assertPdf(file: Express.Multer.File | undefined) {
  if (!file) throw new BadRequestException('PDF file is required');
  if (file.size > NOTE_UPLOAD_LIMIT) throw new BadRequestException(`PDF must be at most ${MAX_NOTE_FILE_MB} MB`);
  if (file.buffer.subarray(0, 5).toString() !== '%PDF-') throw new BadRequestException('File must be a PDF');
}
