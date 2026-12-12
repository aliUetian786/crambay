'use client';

import { CheckCircle2, XCircle } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Button, Card, PageLoader, Spinner } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';

function Verify() {
  const token = useSearchParams().get('token');
  const { user, reloadUser } = useAuth();
  const [state, setState] = useState<{ status: 'loading' | 'ok' | 'error'; message?: string }>({ status: 'loading' });
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    if (!token) return setState({ status: 'error', message: 'This link is missing its token.' });
    api('/auth/verify-email', { method: 'POST', body: { token }, noRefresh: true })
      .then(() => {
        setState({ status: 'ok' });
        if (user) void reloadUser();
      })
      .catch((e) => setState({ status: 'error', message: errorMessage(e) }));
  }, [token, user, reloadUser]);

  return (
    <div className="mx-auto max-w-md py-10">
      <Card className="flex flex-col items-center p-8 text-center">
        {state.status === 'loading' && (
          <>
            <Spinner className="size-10" />
            <p className="mt-4 font-medium">Verifying your email…</p>
          </>
        )}
        {state.status === 'ok' && (
          <>
            <CheckCircle2 className="size-12 text-primary" />
            <h1 className="mt-4 text-xl font-bold">Email verified</h1>
            <p className="mt-1 text-sm text-ink-muted">You can now buy and upload notes.</p>
            <Button className="mt-6" href={user ? '/' : '/login'}>
              {user ? 'Continue' : 'Log in'}
            </Button>
          </>
        )}
        {state.status === 'error' && (
          <>
            <XCircle className="size-12 text-accent-ink" />
            <h1 className="mt-4 text-xl font-bold">Verification failed</h1>
            <p className="mt-1 text-sm text-ink-muted">{state.message}</p>
            <Button className="mt-6" variant="secondary" href="/">
              Go home
            </Button>
          </>
        )}
      </Card>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Verify />
    </Suspense>
  );
}
