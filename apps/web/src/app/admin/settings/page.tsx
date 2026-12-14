'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MAX_PREVIEW_PAGES, updateSettingsSchema, type PaymentAccount, type SettingsDto } from '@nootloop/shared';
import { Plus, Trash2 } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { Alert, Button, Card, Field, Input, PageHeader, PageLoader, Select, Textarea } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { validate } from '@/lib/form';

const newAccount = (): PaymentAccount => ({ id: Math.random().toString(36).slice(2, 10), method: '', accountTitle: '', accountNumber: '', bankName: '' });

export default function AdminSettingsPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api<SettingsDto>('/admin/settings') });
  const [s, setS] = useState<SettingsDto | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (q.data) setS(q.data);
  }, [q.data]);

  if (q.isLoading || !s) return <PageLoader />;

  const setAccount = (i: number, patch: Partial<PaymentAccount>) =>
    setS({ ...s, paymentAccounts: s.paymentAccounts.map((a, idx) => (idx === i ? { ...a, ...patch } : a)) });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const payload = { ...s, paymentAccounts: s.paymentAccounts.map((a) => ({ ...a, bankName: a.bankName || undefined })) };
    const v = validate(updateSettingsSchema, payload);
    if (!v.data) return setMsg({ tone: 'error', text: Object.values(v.errors)[0] ?? 'Please check the form' });
    setBusy(true);
    setMsg(null);
    try {
      const saved = await api<SettingsDto>('/admin/settings', { method: 'PUT', body: v.data });
      qc.setQueryData(['admin', 'settings'], saved);
      setMsg({ tone: 'success', text: 'Settings saved' });
    } catch (err) {
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-6" noValidate>
      <PageHeader
        title="Settings"
        subtitle="Payment details shown to buyers and app defaults."
        actions={
          <Button type="submit" loading={busy}>
            Save settings
          </Button>
        }
      />
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}

      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Payment accounts</h2>
            <p className="text-sm text-ink-muted">Buyers send money to one of these and upload proof.</p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={() => setS({ ...s, paymentAccounts: [...s.paymentAccounts, newAccount()] })}>
            <Plus className="size-4" /> Add account
          </Button>
        </div>
        {s.paymentAccounts.length === 0 && <Alert tone="warning">No payment accounts yet. Buyers can&apos;t pay until you add one.</Alert>}
        {s.paymentAccounts.map((a, i) => (
          <div key={a.id} className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-[1fr_1fr_1fr_1fr_auto] sm:items-end">
            <Field label="Method">
              <Input value={a.method} onChange={(e) => setAccount(i, { method: e.target.value })} placeholder="JazzCash" />
            </Field>
            <Field label="Account title">
              <Input value={a.accountTitle} onChange={(e) => setAccount(i, { accountTitle: e.target.value })} />
            </Field>
            <Field label="Account / phone number">
              <Input value={a.accountNumber} onChange={(e) => setAccount(i, { accountNumber: e.target.value })} />
            </Field>
            <Field label="Bank (optional)">
              <Input value={a.bankName ?? ''} onChange={(e) => setAccount(i, { bankName: e.target.value })} />
            </Field>
            <Button
              type="button"
              variant="ghost"
              aria-label="Remove account"
              onClick={() => setS({ ...s, paymentAccounts: s.paymentAccounts.filter((_, idx) => idx !== i) })}
            >
              <Trash2 className="size-4 text-accent-ink" />
            </Button>
          </div>
        ))}
        <Field label="Instructions shown to buyers">
          <Textarea value={s.paymentInstructions} onChange={(e) => setS({ ...s, paymentInstructions: e.target.value })} />
        </Field>
      </Card>

      <Card className="space-y-4">
        <div>
          <h2 className="font-semibold">WhatsApp payment confirmation</h2>
          <p className="text-sm text-ink-muted">
            Buyers can send their payment screenshot to this number. The message is pre-filled with their order number, note, price and account email. Leave
            empty to hide the WhatsApp option.
          </p>
        </div>
        <Field label="WhatsApp number" hint="With country code, digits only, e.g. 923001234567">
          <Input value={s.whatsappNumber} onChange={(e) => setS({ ...s, whatsappNumber: e.target.value })} placeholder="923001234567" inputMode="tel" className="max-w-64" />
        </Field>
      </Card>

      <Card className="space-y-4">
        <h2 className="font-semibold">Previews</h2>
        <Field label="Default number of free preview pages" hint="Used when a seller doesn't choose. Sellers can pick per note; admins can override.">
          <Select value={s.defaultPreviewPages} onChange={(e) => setS({ ...s, defaultPreviewPages: Number(e.target.value) })} className="max-w-48">
            {Array.from({ length: MAX_PREVIEW_PAGES }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {i + 1} page{i ? 's' : ''}
              </option>
            ))}
          </Select>
        </Field>
      </Card>
    </form>
  );
}
