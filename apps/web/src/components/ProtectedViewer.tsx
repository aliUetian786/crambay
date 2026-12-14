'use client';

import type { ViewerSessionDto } from '@noteloop/shared';
import { formatRemaining, palette } from '@noteloop/shared';
import { EyeOff, Lock, ZoomIn, ZoomOut } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage, getAccessToken } from '@/lib/api';
import { Alert, Button, Spinner } from './ui';

/**
 * View-only PDF renderer (Section 6):
 * - fetches a short-lived signed URL from the API, then streams the server-watermarked PDF with the
 *   user's Bearer token (no download link, no raw file URL in the page)
 * - renders pages to <canvas> with a second client-side watermark layer
 * - blocks right-click, selection, drag, Ctrl+P / Ctrl+S / Ctrl+C, and hides content on print
 * - blurs everything when the tab is hidden or the window loses focus
 * - locks itself when the access window ends while the page is open
 */
export function ProtectedViewer({ noteId, onLocked }: { noteId: string; onLocked?: () => void }) {
  const [session, setSession] = useState<ViewerSessionDto | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [expired, setExpired] = useState(false);
  const [scale, setScale] = useState(1.25);
  const rootRef = useRef<HTMLDivElement>(null);

  // ---- load session + document
  useEffect(() => {
    let cancelled = false;
    let loaded: PDFDocumentProxy | null = null;
    (async () => {
      try {
        const s = await api<ViewerSessionDto>(`/notes/${noteId}/viewer`);
        if (cancelled) return;
        setSession(s);
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
        const task = pdfjs.getDocument({
          url: s.url,
          httpHeaders: { Authorization: `Bearer ${getAccessToken() ?? ''}` },
          withCredentials: false,
          disableAutoFetch: true,
          isEvalSupported: false,
        });
        loaded = await task.promise;
        if (cancelled) return void loaded.destroy();
        setDoc(loaded);
      } catch (e) {
        if (!cancelled) setError(errorMessage(e));
      }
    })();
    return () => {
      cancelled = true;
      void loaded?.destroy();
    };
  }, [noteId]);

  // ---- deterrents
  useEffect(() => {
    document.body.classList.add('viewer-open');
    const block = (e: Event) => e.preventDefault();
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && ['p', 's', 'c', 'a', 'u'].includes(k)) {
        e.preventDefault();
        e.stopPropagation();
      }
      if (k === 'printscreen') {
        setHidden(true);
        void navigator.clipboard?.writeText('').catch(() => undefined);
        setTimeout(() => setHidden(false), 1500);
      }
    };
    const onVisibility = () => setHidden(document.hidden);
    const onBlur = () => setHidden(true);
    const onFocus = () => setHidden(document.hidden);
    const beforePrint = () => setHidden(true);

    document.addEventListener('contextmenu', block);
    document.addEventListener('copy', block);
    document.addEventListener('cut', block);
    document.addEventListener('dragstart', block);
    document.addEventListener('selectstart', block);
    window.addEventListener('keydown', onKey, true);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    window.addEventListener('beforeprint', beforePrint);
    return () => {
      document.body.classList.remove('viewer-open');
      document.removeEventListener('contextmenu', block);
      document.removeEventListener('copy', block);
      document.removeEventListener('cut', block);
      document.removeEventListener('dragstart', block);
      document.removeEventListener('selectstart', block);
      window.removeEventListener('keydown', onKey, true);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('beforeprint', beforePrint);
    };
  }, []);

  // ---- auto-lock at the end of the access window
  useEffect(() => {
    if (!session?.accessEnd) return;
    const ms = new Date(session.accessEnd).getTime() - Date.now();
    const lock = () => {
      setExpired(true);
      void doc?.destroy();
      onLocked?.();
    };
    if (ms <= 0) return lock();
    const t = setTimeout(lock, Math.min(ms, 2_147_000_000));
    return () => clearTimeout(t);
  }, [session?.accessEnd, doc, onLocked]);

  if (error) return <Alert>{error}</Alert>;
  if (expired)
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl bg-ink p-10 text-center text-canvas">
        <Lock className="size-8" />
        <p className="font-semibold">Your access to this note has ended.</p>
      </div>
    );

  return (
    <div ref={rootRef} className="protected relative" onContextMenu={(e) => e.preventDefault()}>
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-10 mb-4 md:top-16 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-ink/90 px-4 py-2 text-sm text-canvas backdrop-blur">
        <span>
          {session ? (
            session.mode === 'PREVIEW' ? (
              <>Preview · first {session.pageCount} of {session.totalPages} pages</>
            ) : (
              <>Full access · {session.totalPages} pages{session.accessEnd && <> · {formatRemaining(session.accessEnd)}</>}</>
            )
          ) : (
            'Loading…'
          )}
        </span>
        <span className="flex items-center gap-1">
          <button className="rounded p-1 hover:bg-canvas/15" onClick={() => setScale((s) => Math.max(0.6, s - 0.15))} aria-label="Zoom out">
            <ZoomOut className="size-4" />
          </button>
          <span className="w-12 text-center tabular-nums">{Math.round(scale * 80)}%</span>
          <button className="rounded p-1 hover:bg-canvas/15" onClick={() => setScale((s) => Math.min(2.5, s + 0.15))} aria-label="Zoom in">
            <ZoomIn className="size-4" />
          </button>
        </span>
      </div>

      <div className={hidden ? 'pointer-events-none blur-2xl transition' : 'transition'}>
        {!doc || !session ? (
          <div className="flex h-96 items-center justify-center rounded-2xl bg-subtle">
            <Spinner />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            {Array.from({ length: doc.numPages }, (_, i) => (
              <PdfPage key={i} doc={doc} pageNumber={i + 1} scale={scale} watermark={session.watermark} />
            ))}
          </div>
        )}
      </div>

      {hidden && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-start pt-40 text-ink-muted">
          <EyeOff className="size-8" />
          <p className="mt-2 font-semibold">Content hidden</p>
          <p className="text-sm text-ink-muted">Click here to continue reading</p>
          <Button className="mt-3" size="sm" onClick={() => setHidden(false)}>
            Show
          </Button>
        </div>
      )}
    </div>
  );
}

function PdfPage({
  doc,
  pageNumber,
  scale,
  watermark,
}: {
  doc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  watermark: ViewerSessionDto['watermark'];
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(pageNumber <= 2);

  // Lazy render pages as they scroll into view.
  useEffect(() => {
    const el = holderRef.current;
    if (!el || visible) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setVisible(true), { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [visible]);

  const draw = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const page = await doc.getPage(pageNumber);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const viewport = page.getViewport({ scale: scale * dpr });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    canvas.style.width = `${viewport.width / dpr}px`;
    canvas.style.height = 'auto'; // keeps the aspect ratio when max-width shrinks it on phones
    const ctx = canvas.getContext('2d')!;
    await page.render({ canvasContext: ctx, viewport }).promise;

    // Client-side watermark layer (the server already baked one into the PDF too).
    const text = `${watermark.name} · ${watermark.email} · ${watermark.date}`;
    ctx.save();
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = palette.light.inkMuted; // paper is always white, so use the light neutral
    ctx.font = `bold ${Math.round(16 * dpr * scale)}px sans-serif`;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(-Math.PI / 6);
    const w = ctx.measureText(text).width + 80 * dpr;
    for (let y = -canvas.height; y < canvas.height; y += 110 * dpr * scale) {
      for (let x = -canvas.width; x < canvas.width; x += w) ctx.fillText(text, x, y);
    }
    ctx.restore();
  }, [doc, pageNumber, scale, watermark]);

  useEffect(() => {
    if (visible) void draw();
  }, [visible, draw]);

  return (
    <div ref={holderRef} className="relative overflow-hidden rounded-lg bg-surface shadow-md ring-1 ring-line" style={{ minHeight: visible ? undefined : 500, width: visible ? undefined : '100%', maxWidth: '100%' }}>
      <canvas ref={canvasRef} className="block max-w-full" draggable={false} />
      <span className="absolute right-2 bottom-2 rounded bg-ink/60 px-1.5 py-0.5 text-[10px] text-canvas">{pageNumber}</span>
    </div>
  );
}
