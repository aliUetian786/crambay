import { BadRequestException, Injectable } from '@nestjs/common';
import { degrees, ParseSpeeds, PDFDocument, rgb, StandardFonts } from 'pdf-lib';

// pdf-lib's default parse speed pauses every 100 objects (meant for browsers); on the server that only adds latency.
const LOAD_OPTIONS = { updateMetadata: false, parseSpeed: ParseSpeeds.Fastest } as const;

export interface Watermark {
  name: string;
  email: string;
  date: string;
}

/** Tiny LRU so popular notes aren't downloaded from storage on every page view. */
class LruCache<V> {
  private map = new Map<string, V>();
  constructor(private readonly max: number) {}
  get(key: string) {
    const v = this.map.get(key);
    if (v !== undefined) {
      this.map.delete(key);
      this.map.set(key, v);
    }
    return v;
  }
  set(key: string, v: V) {
    this.map.delete(key);
    this.map.set(key, v);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value as string);
  }
}

const TILT_DEG = 35;
const TILT = (TILT_DEG * Math.PI) / 180;

/** Standard PDF fonts only cover WinAnsi; replace anything else so drawing never throws. */
const ascii = (s: string) => s.replace(/[^\x20-\x7E]/g, '?');

@Injectable()
export class PdfService {
  private readonly originals = new LruCache<Buffer>(20);

  cacheOriginal(key: string, data: Buffer) {
    this.originals.set(key, data);
  }

  cachedOriginal(key: string) {
    return this.originals.get(key);
  }

  /** Validate an uploaded PDF and return its page count. Rejects encrypted/corrupt files. */
  async inspect(data: Buffer): Promise<{ pageCount: number }> {
    try {
      const doc = await PDFDocument.load(data, LOAD_OPTIONS);
      const pageCount = doc.getPageCount();
      if (pageCount < 1) throw new Error('empty');
      return { pageCount };
    } catch (e) {
      const msg = (e as Error).message ?? '';
      if (/encrypt/i.test(msg)) throw new BadRequestException('Password-protected PDFs are not supported');
      throw new BadRequestException('This PDF could not be read. Please upload a valid PDF file.');
    }
  }

  /**
   * Produce the bytes actually sent to a viewer:
   *  - only the first `pages` pages for previews (the rest never leaves the server)
   *  - a diagonal, semi-transparent watermark (name + email + date) tiled on every page
   *  - a footer line with the same details
   * The watermark is baked into the PDF, so even an intercepted file is traceable.
   */
  async render(original: Buffer, opts: { pages?: number; watermark: Watermark }): Promise<Uint8Array> {
    const src = await PDFDocument.load(original, LOAD_OPTIONS);
    let doc: PDFDocument;
    if (opts.pages && opts.pages < src.getPageCount()) {
      doc = await PDFDocument.create();
      const copied = await doc.copyPages(src, Array.from({ length: opts.pages }, (_, i) => i));
      copied.forEach((p) => doc.addPage(p));
    } else {
      doc = src;
    }

    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const small = await doc.embedFont(StandardFonts.Helvetica);
    const { name, email, date } = opts.watermark;
    const line = ascii(`${name} | ${email} | ${date}`);
    const footer = ascii(`Licensed to ${name} (${email}) on ${date} - NoteLoop. Sharing is prohibited.`);

    for (const page of doc.getPages()) {
      const { width, height } = page.getSize();
      const size = Math.max(10, Math.min(width, height) / 32);
      const textWidth = font.widthOfTextAtSize(line, size);
      const stepX = textWidth + size * 4;
      const stepY = size * 7;
      // Tile diagonally across the page so cropping can't remove it. The grid is anchored at (-width, -height)
      // as before, but tiles whose rotated text can't reach the page are skipped (about 7x fewer draw calls).
      const reachX = textWidth * Math.cos(TILT); // how far a tile's text extends right of its origin
      const reachY = textWidth * Math.sin(TILT) + size; // ... and up
      const firstX = -width + Math.max(0, Math.ceil((-reachX + width) / stepX)) * stepX;
      const firstY = -height + Math.max(0, Math.ceil((-reachY + height) / stepY)) * stepY;
      for (let y = firstY; y < height + size; y += stepY) {
        for (let x = firstX; x < width + size; x += stepX) {
          page.drawText(line, {
            x,
            y,
            size,
            font,
            color: rgb(0.35, 0.35, 0.45),
            opacity: 0.13,
            rotate: degrees(TILT_DEG),
          });
        }
      }
      page.drawText(footer, { x: 16, y: 10, size: 7, font: small, color: rgb(0.4, 0.4, 0.4), opacity: 0.8 });
    }

    doc.setTitle('NoteLoop protected document');
    doc.setProducer('NoteLoop');
    doc.setCreator('NoteLoop');
    return doc.save({ useObjectStreams: true });
  }
}
