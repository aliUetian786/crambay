'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { changePasswordSchema, EMAIL_VERIFICATION_REQUIRED, MAX_IMAGE_FILE_MB, NEW_DEVICE_COOLDOWN_HOURS, updateProfileSchema, type DevicesDto, type UserDto } from '@nootloop/shared';
import { Camera, Laptop, LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { CatalogFields, CatalogValue } from '@/components/CatalogFields';
import { RequireAuth } from '@/components/RequireAuth';
import { Alert, Badge, Button, Card, Field, formatDate, Input, PageHeader } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { FieldErrors, serverErrors, validate } from '@/lib/form';

function Profile() {
  const { user, setUser, logout } = useAuth();
  const router = useRouter();
  const u = user!;
  const [name, setName] = useState(u.name);
  const [catalog, setCatalog] = useState<CatalogValue>({
    universityId: u.university?.id ?? '',
    departmentId: u.department?.id ?? '',
    subjectIds: u.subjects.map((s) => s.id),
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const payload = u.role === 'ADMIN' ? { name } : { name, ...catalog };
    const v = validate(updateProfileSchema, payload);
    setErrors(v.errors);
    if (!v.data) return;
    setBusy(true);
    setMsg(null);
    try {
      setUser(await api<UserDto>('/users/me', { method: 'PATCH', body: v.data }));
      setMsg({ tone: 'success', text: 'Profile saved' });
    } catch (err) {
      setErrors(serverErrors(err));
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  const uploadAvatar = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_IMAGE_FILE_MB * 1024 * 1024) return setMsg({ tone: 'error', text: `Image must be at most ${MAX_IMAGE_FILE_MB} MB` });
    const fd = new FormData();
    fd.append('file', file);
    setAvatarBusy(true);
    try {
      setUser(await api<UserDto>('/users/me/avatar', { method: 'POST', body: fd }));
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setAvatarBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Profile" />
      <Card className="flex flex-col items-center gap-5 sm:flex-row">
        <label className="group relative cursor-pointer">
          {u.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={u.avatarUrl} alt="" className="size-24 rounded-full object-cover ring-4 ring-primary-soft" />
          ) : (
            <span className="flex size-24 items-center justify-center rounded-full bg-primary-soft text-3xl font-bold text-primary ring-4 ring-primary-soft">
              {u.name.charAt(0).toUpperCase()}
            </span>
          )}
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-scrim text-on-primary opacity-0 transition group-hover:opacity-100">
            {avatarBusy ? '…' : <Camera className="size-6" />}
          </span>
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => uploadAvatar(e.target.files?.[0])} />
        </label>
        <div className="text-center sm:text-left">
          <h2 className="text-xl font-bold">{u.name}</h2>
          <p className="text-sm text-ink-muted">{u.email}</p>
          <div className="mt-2 flex flex-wrap justify-center gap-2 sm:justify-start">
            {u.role && <Badge>{u.role}</Badge>}
            {(EMAIL_VERIFICATION_REQUIRED || u.emailVerified) && <Badge tone={u.emailVerified ? 'APPROVED' : 'PENDING'}>{u.emailVerified ? 'Email verified' : 'Email not verified'}</Badge>}
            <Badge tone="neutral">{u.authProvider === 'GOOGLE' ? 'Google account' : 'Email account'}</Badge>
          </div>
          <p className="mt-2 text-xs text-ink-subtle">Member since {formatDate(u.createdAt)}</p>
        </div>
      </Card>

      <Card>
        <h2 className="mb-4 font-semibold">Your details</h2>
        <form onSubmit={save} className="space-y-4" noValidate>
          {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
          <Field label="Full name" error={errors.name}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          {u.role !== 'ADMIN' && <CatalogFields value={catalog} onChange={setCatalog} errors={errors} />}
          <Button type="submit" loading={busy}>
            Save changes
          </Button>
        </form>
      </Card>

      {u.role !== 'ADMIN' && <DevicesCard />}

      {u.authProvider === 'EMAIL' && <PasswordCard />}

      {/* Phones: the top bar has no log-out button, so it lives here (like app settings screens). */}
      <Button
        variant="secondary"
        size="lg"
        className="w-full text-accent-ink md:hidden"
        onClick={async () => {
          await logout();
          router.push('/');
        }}
      >
        <LogOut className="size-4" /> Log out
      </Button>
    </div>
  );
}

/** Device limit: max 2 devices; signing one out frees a slot (a brand-new device needs 24 h after the last one). */
function DevicesCard() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['devices'], queryFn: () => api<DevicesDto>('/users/me/devices') });
  const { logout } = useAuth();
  const remove = useMutation({
    mutationFn: (id: string) => api(`/users/me/devices/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['devices'] }),
  });
  const d = q.data;
  return (
    <Card>
      <h2 className="font-semibold">Your devices</h2>
      <p className="mt-1 mb-4 text-sm text-ink-muted">
        Your account works on up to {d?.max ?? 2} devices at a time. To use another device, sign out on one of these first. A new device can be added{' '}
        {NEW_DEVICE_COOLDOWN_HOURS} hours after the last new one.
      </p>
      {q.error && <Alert>{errorMessage(q.error)}</Alert>}
      {remove.error && <Alert>{errorMessage(remove.error)}</Alert>}
      <ul className="divide-y divide-line">
        {d?.devices.map((dev) => (
          <li key={dev.id} className="flex items-center justify-between gap-3 py-3">
            <span className="flex items-center gap-3">
              <Laptop className="size-5 text-ink-muted" />
              <span>
                <span className="font-medium">{dev.name}</span> {dev.isCurrent && <Badge tone="ACTIVE">This device</Badge>}
                <span className="block text-xs text-ink-muted">
                  Added {formatDate(dev.addedAt, true)} · last used {formatDate(dev.lastSeenAt, true)}
                </span>
              </span>
            </span>
            <Button
              size="sm"
              variant="secondary"
              loading={remove.isPending && remove.variables === dev.id}
              onClick={() => (dev.isCurrent ? void logout() : remove.mutate(dev.id))}
            >
              Sign out
            </Button>
          </li>
        ))}
      </ul>
      {d?.newDeviceAllowedAt && (
        <p className="mt-3 text-xs text-ink-muted">A new device can be added after {formatDate(d.newDeviceAllowedAt, true)}. A device you have used before can sign back in without waiting (if a slot is free).</p>
      )}
    </Card>
  );
}

function PasswordCard() {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const v = validate(changePasswordSchema, form);
    setErrors(v.errors);
    if (!v.data) return;
    setBusy(true);
    setMsg(null);
    try {
      await api('/users/me/password', { method: 'POST', body: v.data });
      setForm({ currentPassword: '', newPassword: '' });
      setMsg({ tone: 'success', text: 'Password changed. Other devices were logged out.' });
    } catch (err) {
      setErrors(serverErrors(err));
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <h2 className="mb-4 font-semibold">Change password</h2>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        {msg && (
          <div className="sm:col-span-2">
            <Alert tone={msg.tone}>{msg.text}</Alert>
          </div>
        )}
        <Field label="Current password" error={errors.currentPassword}>
          <Input type="password" autoComplete="current-password" value={form.currentPassword} onChange={(e) => setForm({ ...form, currentPassword: e.target.value })} />
        </Field>
        <Field label="New password" error={errors.newPassword}>
          <Input type="password" autoComplete="new-password" value={form.newPassword} onChange={(e) => setForm({ ...form, newPassword: e.target.value })} />
        </Field>
        <div>
          <Button type="submit" variant="secondary" loading={busy}>
            Update password
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function ProfilePage() {
  return (
    <RequireAuth>
      <Profile />
    </RequireAuth>
  );
}
