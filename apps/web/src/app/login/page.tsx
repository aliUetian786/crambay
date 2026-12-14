'use client';

import { loginSchema } from '@nootloop/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { GoogleButton, googleEnabled } from '@/components/GoogleButton';
import { Logo } from '@/components/Navbar';
import { Alert, Button, Card, Field, Input, PageLoader } from '@/components/ui';
import { errorMessage, takeSessionEndedReason } from '@/lib/api';
import { homeFor, useAuth } from '@/lib/auth';
import { FieldErrors, validate } from '@/lib/form';

function LoginForm() {
  const { login, google, user, loading } = useAuth();
  const router = useRouter();
  const next = useSearchParams().get('next');
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  // e.g. "You were signed out on this device" when another device removed this one.
  const [error, setError] = useState<string | null>(() => takeSessionEndedReason());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace(next && user.profileCompleted ? next : homeFor(user));
  }, [loading, user, next, router]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const v = validate(loginSchema, form);
    setErrors(v.errors);
    if (!v.data) return;
    setBusy(true);
    setError(null);
    try {
      await login(v.data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onGoogle = async (idToken: string) => {
    setError(null);
    try {
      await google(idToken);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-md py-6">
      <div className="mb-6 flex justify-center">
        <Logo />
      </div>
      <Card className="p-7">
        <h1 className="text-2xl font-bold">Welcome back</h1>
        <p className="mt-1 text-sm text-ink-muted">Log in to continue to NootLoop.</p>

        {googleEnabled && (
          <>
            <div className="mt-6">
              <GoogleButton onToken={onGoogle} text="continue_with" />
            </div>
            <div className="my-5 flex items-center gap-3 text-xs text-ink-subtle">
              <div className="h-px flex-1 bg-line" /> or with email <div className="h-px flex-1 bg-line" />
            </div>
          </>
        )}

        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          {error && <Alert>{error}</Alert>}
          <Field label="Email" error={errors.email}>
            <Input type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Password" error={errors.password}>
            <Input type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </Field>
          <Button type="submit" className="w-full" size="lg" loading={busy}>
            Log in
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-ink-muted">
          New to NootLoop?{' '}
          <Link href="/signup" className="font-semibold text-primary">
            Create an account
          </Link>
        </p>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <LoginForm />
    </Suspense>
  );
}
