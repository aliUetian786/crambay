'use client';

import { useEffect, useRef, useState } from 'react';
import { useTheme } from '@/lib/theme';

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

interface GoogleId {
  accounts: {
    id: {
      initialize: (cfg: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string }) => void;
      renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleId;
  }
}

let scriptPromise: Promise<void> | null = null;
function loadScript() {
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load Google sign-in'));
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/**
 * Google Identity Services button. Google returns an ID token (credential) that we send to the API,
 * which verifies it server-side. Hidden when NEXT_PUBLIC_GOOGLE_CLIENT_ID isn't configured.
 */
export function GoogleButton({ onToken, text = 'continue_with' }: { onToken: (idToken: string) => void; text?: 'signup_with' | 'continue_with' | 'signin_with' }) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onToken);
  cb.current = onToken;
  const [failed, setFailed] = useState(false);
  const { resolved } = useTheme();

  useEffect(() => {
    if (!CLIENT_ID) return;
    loadScript()
      .then(() => {
        if (!window.google || !ref.current) return;
        window.google.accounts.id.initialize({ client_id: CLIENT_ID, callback: (r) => cb.current(r.credential) });
        window.google.accounts.id.renderButton(ref.current, { theme: resolved === 'dark' ? 'filled_black' : 'outline', size: 'large', shape: 'pill', text, width: 320 });
      })
      .catch(() => setFailed(true));
  }, [text, resolved]);

  if (!CLIENT_ID) return null;
  return (
    <div className="flex flex-col items-center">
      <div ref={ref} className="min-h-11" />
      {failed && <p className="text-xs text-accent-ink">Google sign-in is unavailable right now.</p>}
    </div>
  );
}

export const googleEnabled = !!CLIENT_ID;
