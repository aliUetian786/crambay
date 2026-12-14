import { formatRemaining, palette, type Palette, type ThemeName, type ViewerSessionDto } from '@noteloop/shared';
import { Ionicons } from '@expo/vector-icons';
import * as ScreenCapture from 'expo-screen-capture';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Platform, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { API_ORIGIN, getAccessToken } from '../lib/api';
import { useTheme } from '../lib/theme';

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build';

/**
 * Mobile protected viewer (Section 6):
 * - screenshots & screen recording blocked on this screen (FLAG_SECURE on Android, secure layer on iOS)
 * - iOS screenshot attempts are detected: content is hidden and the user warned
 * - content is hidden whenever the app is backgrounded (so the app switcher snapshot is blank)
 * - pages are rendered to <canvas> in a WebView with a watermark; no download/share/long-press
 * - the PDF stream itself is already watermarked and access-checked by the API
 */
export function ProtectedViewer({ session }: { session: ViewerSessionDto }) {
  ScreenCapture.usePreventScreenCapture('protected-viewer');
  const { c, name } = useTheme();
  const [hidden, setHidden] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    const sub = ScreenCapture.addScreenshotListener(() => {
      setHidden(true);
      setWarning('Screenshots are not allowed. This note is watermarked with your name and email.');
      setTimeout(() => setHidden(false), 2500);
    });
    const app = AppState.addEventListener('change', (s) => setHidden(s !== 'active'));
    return () => {
      sub.remove();
      app.remove();
    };
  }, []);

  useEffect(() => {
    if (!session.accessEnd) return;
    const ms = new Date(session.accessEnd).getTime() - Date.now();
    if (ms <= 0) return setExpired(true);
    const t = setTimeout(() => setExpired(true), Math.min(ms, 2_147_000_000));
    return () => clearTimeout(t);
  }, [session.accessEnd]);

  const html = useMemo(() => viewerHtml(session, getAccessToken() ?? '', c, name), [session, c, name]);

  if (expired) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: c.canvas }}>
        <Ionicons name="lock-closed" size={32} color={c.inkMuted} />
        <Text style={{ color: c.ink, fontWeight: '700' }}>Your access to this note has ended.</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.subtle }}>
      <View style={{ backgroundColor: c.surface, borderBottomWidth: 1, borderColor: c.line, paddingHorizontal: 14, paddingVertical: 8 }}>
        <Text style={{ color: c.inkMuted, fontSize: 13 }}>
          {session.mode === 'PREVIEW'
            ? `Preview · first ${session.pageCount} of ${session.totalPages} pages`
            : `Full access · ${session.totalPages} pages${session.accessEnd ? ` · ${formatRemaining(session.accessEnd)}` : ''}`}
        </Text>
      </View>
      {warning && (
        <View style={{ backgroundColor: c.accentSoft, padding: 10 }}>
          <Text style={{ color: c.accentInk, fontSize: 13 }}>{warning}</Text>
        </View>
      )}
      <WebView
        originWhitelist={['*']}
        source={{ html, baseUrl: API_ORIGIN }}
        style={{ flex: 1, opacity: hidden ? 0 : 1 }}
        javaScriptEnabled
        allowsLinkPreview={false}
        setSupportMultipleWindows={false}
        allowFileAccess={false}
        allowsInlineMediaPlayback={false}
        textInteractionEnabled={false}
        cacheEnabled={false}
        incognito
        onShouldStartLoadWithRequest={(r) => r.url === 'about:blank' || r.url.startsWith(API_ORIGIN) || r.url.startsWith('data:')}
        {...(Platform.OS === 'android' ? { overScrollMode: 'never' as const } : {})}
      />
      {hidden && (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: c.canvas }}>
          <Ionicons name="eye-off" size={32} color={c.inkMuted} />
          <Text style={{ color: c.inkMuted, marginTop: 8 }}>Content hidden</Text>
        </View>
      )}
    </View>
  );
}

/**
 * The API builds the stream URL from its API_PUBLIC_URL (often http://localhost:4000), which on a phone
 * points at the phone itself. Keep the path + signed token but serve it from the origin this app
 * actually reaches the API on. That is also the WebView's baseUrl, so the request is same-origin (no CORS).
 */
function onAppApi(url: string): string {
  const m = url.match(/^https?:\/\/[^/]+(\/.*)$/);
  return m ? API_ORIGIN + m[1] : url;
}

/** HTML for the WebView. Background follows the theme; the paper stays white but is dimmed in dark mode. */
function viewerHtml(s: ViewerSessionDto, token: string, c: Palette, theme: ThemeName) {
  const cfg = JSON.stringify({ url: onAppApi(s.url), token, wm: `${s.watermark.name} · ${s.watermark.email} · ${s.watermark.date}` });
  return `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=4">
<style>
  *{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent}
  body{margin:0;background:${c.subtle};font-family:-apple-system,Roboto,sans-serif}
  #pages{display:flex;flex-direction:column;align-items:center;gap:10px;padding:10px}
  canvas{width:100%;height:auto;background:${palette.light.surface};border:1px solid ${c.line};border-radius:6px;pointer-events:none${theme === 'dark' ? ';filter:brightness(.86) contrast(1.05)' : ''}}
  #msg{padding:40px 20px;text-align:center;color:${c.inkMuted}}
</style></head><body oncontextmenu="return false">
<div id="msg">Loading…</div><div id="pages"></div>
<script type="module">
  const cfg = ${cfg};
  const msg = document.getElementById('msg');
  try {
    const pdfjs = await import('${PDFJS}/pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = '${PDFJS}/pdf.worker.min.mjs';
    const doc = await pdfjs.getDocument({ url: cfg.url, httpHeaders: { Authorization: 'Bearer ' + cfg.token }, isEvalSupported: false }).promise;
    msg.remove();
    const holder = document.getElementById('pages');
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: (window.innerWidth - 20) / base.width * dpr });
      const c = document.createElement('canvas');
      c.width = vp.width; c.height = vp.height;
      holder.appendChild(c);
      const ctx = c.getContext('2d');
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      ctx.save(); ctx.globalAlpha = 0.11; ctx.fillStyle = '${palette.light.inkMuted}';
      ctx.font = 'bold ' + Math.round(13 * dpr) + 'px sans-serif';
      ctx.translate(c.width / 2, c.height / 2); ctx.rotate(-Math.PI / 6);
      const w = ctx.measureText(cfg.wm).width + 60 * dpr;
      for (let y = -c.height; y < c.height; y += 90 * dpr) for (let x = -c.width; x < c.width; x += w) ctx.fillText(cfg.wm, x, y);
      ctx.restore();
    }
  } catch (e) {
    msg.textContent = 'Could not open this note. Please go back and try again.';
  }
</script></body></html>`;
}
