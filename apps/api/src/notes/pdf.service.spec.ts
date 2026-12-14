import { PDFDocument } from 'pdf-lib';
import { computeAccessEnd } from '@nootloop/shared';
import { PdfService } from './pdf.service';

async function makePdf(pages: number) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) doc.addPage([300, 400]);
  return Buffer.from(await doc.save());
}

describe('PdfService', () => {
  const svc = new PdfService();
  const watermark = { name: 'Bilal Junior', email: 'buyer@nootloop.app', date: '2026-12-10 10:00 UTC' };

  it('counts pages and rejects non-PDF data', async () => {
    await expect(svc.inspect(await makePdf(5))).resolves.toEqual({ pageCount: 5 });
    await expect(svc.inspect(Buffer.from('%PDF-not really'))).rejects.toThrow();
  });

  it('only includes preview pages in a preview render', async () => {
    const out = await svc.render(await makePdf(6), { pages: 2, watermark });
    expect((await PDFDocument.load(out)).getPageCount()).toBe(2);
  });

  it('includes every page in a full render and handles non-latin names', async () => {
    const out = await svc.render(await makePdf(4), { watermark: { ...watermark, name: 'علی خان' } });
    expect((await PDFDocument.load(out)).getPageCount()).toBe(4);
  });
});

describe('computeAccessEnd', () => {
  const start = new Date('2026-01-31T12:00:00Z');

  it('handles the preset durations', () => {
    expect(computeAccessEnd(start, 'ONE_DAY').toISOString()).toBe('2026-02-01T12:00:00.000Z');
    expect(computeAccessEnd(start, 'TWO_WEEKS').toISOString()).toBe('2026-02-14T12:00:00.000Z');
    // Jan 31 + 1 month clamps to the end of February instead of overflowing into March.
    expect(computeAccessEnd(start, 'ONE_MONTH').getUTCMonth()).toBe(1);
    expect(computeAccessEnd(start, 'FOUR_MONTHS').getUTCMonth()).toBe(4);
  });

  it('validates custom durations', () => {
    expect(computeAccessEnd(start, 'CUSTOM', 10).toISOString()).toBe('2026-02-10T12:00:00.000Z');
    expect(() => computeAccessEnd(start, 'CUSTOM')).toThrow();
    expect(() => computeAccessEnd(start, 'CUSTOM', 10_000)).toThrow();
  });
});
