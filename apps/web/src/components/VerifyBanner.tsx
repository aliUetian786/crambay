'use client';

import { EMAIL_VERIFICATION_REQUIRED } from '@noteloop/shared';
import { MailWarning } from 'lucide-react';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export function VerifyBanner() {
  const { user } = useAuth();
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | string>('idle');
  // Verification is optional for now (no email sender yet), so don't nag about it.
  if (!EMAIL_VERIFICATION_REQUIRED || !user || user.emailVerified) return null;

  const resend = async () => {
    setState('sending');
    try {
      await api('/auth/resend-verification', { method: 'POST' });
      setState('sent');
    } catch (e) {
      setState(errorMessage(e));
    }
  };

  return (
    <div className="border-b border-accent/30 bg-accent-soft">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-2 text-sm text-accent-ink sm:px-6">
        <MailWarning className="size-4" />
        <span>Please verify your email ({user.email}) to buy or upload notes.</span>
        {state === 'sent' ? (
          <span className="font-medium">Email sent — check your inbox.</span>
        ) : (
          <button onClick={resend} disabled={state === 'sending'} className="font-semibold underline underline-offset-2">
            {state === 'sending' ? 'Sending…' : 'Resend email'}
          </button>
        )}
        {state !== 'idle' && state !== 'sending' && state !== 'sent' && <span className="text-accent-ink">{state}</span>}
      </div>
    </div>
  );
}
