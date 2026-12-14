'use client';

import { completeProfileSchema } from '@nootloop/shared';
import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { CatalogFields, CatalogValue } from '@/components/CatalogFields';
import { RequireAuth } from '@/components/RequireAuth';
import { RolePicker } from '@/components/RolePicker';
import { Alert, Button, Card } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { homeFor, useAuth } from '@/lib/auth';
import { FieldErrors, serverErrors, validate } from '@/lib/form';

/** Shown after Google sign-up: collect role, university, department and subjects. */
function CompleteProfile() {
  const { user, completeProfile } = useAuth();
  const router = useRouter();
  const [role, setRole] = useState<string>(user?.role ?? '');
  const [catalog, setCatalog] = useState<CatalogValue>({ universityId: '', departmentId: '', subjectIds: [] });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user?.profileCompleted) router.replace(homeFor(user));
  }, [user, router]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const v = validate(completeProfileSchema, { role, ...catalog });
    setErrors(v.errors);
    if (!v.data) return;
    setBusy(true);
    setError(null);
    try {
      const u = await completeProfile(v.data);
      router.replace(homeFor(u));
    } catch (err) {
      setErrors(serverErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl py-6">
      <Card className="p-7">
        <h1 className="text-2xl font-bold">Complete your profile</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Hi {user?.name.split(' ')[0]}! Tell us a bit about your studies so we can show you the right notes.
        </p>
        <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
          {error && <Alert>{error}</Alert>}
          <RolePicker value={role} onChange={setRole} error={errors.role} />
          <CatalogFields value={catalog} onChange={setCatalog} errors={errors} />
          <Button type="submit" size="lg" className="w-full" loading={busy}>
            Continue
          </Button>
        </form>
      </Card>
    </div>
  );
}

export default function CompleteProfilePage() {
  return (
    <RequireAuth allowIncomplete>
      <CompleteProfile />
    </RequireAuth>
  );
}
