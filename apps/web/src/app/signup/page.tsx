'use client';

import { registerSchema } from '@noteloop/shared';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { CatalogFields, CatalogValue } from '@/components/CatalogFields';
import { GoogleButton, googleEnabled } from '@/components/GoogleButton';
import { Logo } from '@/components/Navbar';
import { RolePicker } from '@/components/RolePicker';
import { Alert, Button, Card, Field, Input, PageLoader } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { homeFor, useAuth } from '@/lib/auth';
import { FieldErrors, serverErrors, validate } from '@/lib/form';

function SignupForm() {
  const { register, google, user, loading } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [form, setForm] = useState({ name: '', email: '', password: '', role: params.get('role') === 'SELLER' ? 'SELLER' : '' });
  const [catalog, setCatalog] = useState<CatalogValue>({ universityId: '', departmentId: '', subjectIds: [] });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace(homeFor(user));
  }, [loading, user, router]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const v = validate(registerSchema, { ...form, ...catalog });
    setErrors(v.errors);
    if (!v.data) return;
    setBusy(true);
    setError(null);
    try {
      await register(v.data);
    } catch (err) {
      setErrors(serverErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onGoogle = async (idToken: string) => {
    setError(null);
    try {
      await google(idToken); // new Google users are redirected to /complete-profile by homeFor()
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-xl py-6">
      <div className="mb-6 flex justify-center">
        <Logo />
      </div>
      <Card className="p-7">
        <h1 className="text-2xl font-bold">Create your account</h1>
        <p className="mt-1 text-sm text-ink-muted">Join NoteLoop to buy or sell study notes.</p>

        {googleEnabled && (
          <>
            <div className="mt-6">
              <GoogleButton onToken={onGoogle} text="signup_with" />
            </div>
            <div className="my-5 flex items-center gap-3 text-xs text-ink-subtle">
              <div className="h-px flex-1 bg-line" /> or sign up with email <div className="h-px flex-1 bg-line" />
            </div>
          </>
        )}

        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          {error && <Alert>{error}</Alert>}
          <RolePicker value={form.role} onChange={(role) => setForm({ ...form, role })} error={errors.role} />
          <Field label="Full name" required error={errors.name}>
            <Input autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label="Email" required error={errors.email} hint="Any email works. You'll pick your university below.">
            <Input type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label="Password" required error={errors.password} hint="At least 8 characters with a letter and a number">
            <Input type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </Field>
          <CatalogFields value={catalog} onChange={setCatalog} errors={errors} />
          <Button type="submit" className="w-full" size="lg" loading={busy}>
            Create account
          </Button>
        </form>
        <p className="mt-6 text-center text-sm text-ink-muted">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-primary">
            Log in
          </Link>
        </p>
      </Card>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <SignupForm />
    </Suspense>
  );
}
