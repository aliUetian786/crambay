'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createPurchaseSchema,
  formatPrice,
  MAX_IMAGE_FILE_MB,
  paymentConfirmationMessage,
  whatsappLink,
  type NoteDetailDto,
  type PaymentInfoDto,
  type PurchaseDto,
} from '@noteloop/shared';
import clsx from 'clsx';
import { CheckCircle2, ImageUp, MessageCircle } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { CopyButton, OrderNumber, useOrder } from '@/components/OrderNumber';
import { RequireAuth } from '@/components/RequireAuth';
import { Alert, Button, Card, EmptyState, Field, Input, PageHeader, PageLoader } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { FieldErrors, serverErrors, validate } from '@/lib/form';

/**
 * Manual payment (no gateway yet):
 * 1. the buyer gets an order number + price + the admin's accounts,
 * 2. pays outside the app,
 * 3. confirms either here (transaction ID + screenshot) or on WhatsApp (message pre-filled with the order number),
 * 4. an admin finds the order number, checks the payment and unlocks the note.
 */
function Buy() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useAuth();
  const note = useQuery({ queryKey: ['note', id, 'buy'], queryFn: () => api<NoteDetailDto>(`/notes/${id}`) });
  const info = useQuery({ queryKey: ['payment-info'], queryFn: () => api<PaymentInfoDto>('/purchases/payment-info') });
  const blocked = !!note.data?.myAccess?.hasActiveAccess || note.data?.myAccess?.status === 'PENDING';
  const order = useOrder(id, !!note.data && !blocked);

  const [accountId, setAccountId] = useState<string>('');
  const [transactionId, setTransactionId] = useState('');
  const [proof, setProof] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'upload' | 'whatsapp' | null>(null);
  const [done, setDone] = useState<{ via: 'upload' | 'whatsapp'; order: PurchaseDto } | null>(null);

  if (note.isLoading || info.isLoading || (order.isLoading && !blocked)) return <PageLoader />;
  if (!note.data) return <EmptyState title="Note not found" />;
  const n = note.data;
  if (done) {
    return (
      <Card className="mx-auto max-w-lg p-8 text-center">
        <CheckCircle2 className="mx-auto size-12 text-primary" />
        <h1 className="mt-4 text-xl font-bold">{done.via === 'whatsapp' ? 'Confirmation sent' : 'Payment submitted'}</h1>
        <div className="mx-auto mt-4 max-w-xs text-left">
          <OrderNumber code={done.order.orderCode} compact />
        </div>
        <p className="mt-4 text-sm text-ink-muted">
          {done.via === 'whatsapp'
            ? "Attach your payment screenshot in the WhatsApp chat that opened and send the message. "
            : ''}
          Your order is now <strong>pending</strong>. An admin will check the payment and unlock the full note for you. You&apos;ll get a notification.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Button href="/purchases">My purchases</Button>
          <Button variant="secondary" href="/browse">
            Keep browsing
          </Button>
        </div>
      </Card>
    );
  }

  if (blocked) {
    return (
      <EmptyState
        title={n.myAccess!.hasActiveAccess ? 'You already own this note' : 'Payment already confirmed'}
        text={n.myAccess!.hasActiveAccess ? undefined : `An admin is checking your payment for order ${n.myAccess!.orderCode}.`}
        action={<Button href={`/notes/${n.id}`}>Back to note</Button>}
      />
    );
  }
  if (order.error || !order.data) return <EmptyState title="Can't start this order" text={order.error ? errorMessage(order.error) : undefined} action={<Button href={`/notes/${n.id}`}>Back to note</Button>} />;
  const o = order.data;

  const accounts = info.data?.accounts ?? [];
  const whatsapp = info.data?.whatsappNumber ?? '';
  const account = accounts.find((a) => a.id === accountId);

  const afterConfirm = async (via: 'upload' | 'whatsapp', updated: PurchaseDto) => {
    await qc.invalidateQueries({ queryKey: ['note', id] });
    await qc.invalidateQueries({ queryKey: ['purchases'] });
    qc.removeQueries({ queryKey: ['order', id] });
    setDone({ via, order: updated });
  };

  const onUpload = async (e: FormEvent) => {
    e.preventDefault();
    const v = validate(createPurchaseSchema, { noteId: n.id, transactionId, paymentAccountId: accountId || undefined });
    const errs = { ...v.errors };
    if (!proof) errs.proof = 'Upload a screenshot of your payment';
    else if (proof.size > MAX_IMAGE_FILE_MB * 1024 * 1024) errs.proof = `Screenshot must be at most ${MAX_IMAGE_FILE_MB} MB`;
    if (accounts.length && !accountId) errs.paymentAccountId = 'Select the account you paid into';
    setErrors(errs);
    if (!v.data || Object.keys(errs).length) return;

    const fd = new FormData();
    fd.append('noteId', n.id);
    fd.append('transactionId', v.data.transactionId);
    if (accountId) fd.append('paymentAccountId', accountId);
    fd.append('proof', proof!);
    setBusy('upload');
    setError(null);
    try {
      await afterConfirm('upload', await api<PurchaseDto>('/purchases', { method: 'POST', body: fd }));
    } catch (err) {
      setErrors(serverErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const onWhatsapp = async () => {
    const text = paymentConfirmationMessage({
      orderCode: o.orderCode,
      noteTitle: n.title,
      amount: o.amount,
      buyerName: user!.name,
      buyerEmail: user!.email,
      transactionId: transactionId.trim() || null,
      paidTo: account ? `${account.method} ${account.accountNumber}` : null,
    });
    // Open the chat first (inside the click) so pop-up blockers allow it.
    window.open(whatsappLink(whatsapp, text), '_blank', 'noopener,noreferrer');
    setBusy('whatsapp');
    setError(null);
    try {
      await afterConfirm('whatsapp', await api<PurchaseDto>(`/purchases/${o.id}/whatsapp`, { method: 'POST' }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Buy note" subtitle={n.title} actions={<Button variant="ghost" onClick={() => router.back()}>Cancel</Button>} />
      {error && <div className="mb-4"><Alert>{error}</Alert></div>}
      <div className="grid gap-6 md:grid-cols-2">
        <Card className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold">1. Send payment</h2>
            <span className="text-2xl font-extrabold text-primary">{formatPrice(o.amount)}</span>
          </div>
          <OrderNumber code={o.orderCode} />
          <p className="text-sm text-ink-muted">{info.data?.instructions}</p>
          {accounts.length ? (
            <div className="space-y-2">
              {accounts.map((a) => (
                <div
                  role="button"
                  tabIndex={0}
                  key={a.id}
                  onClick={() => setAccountId(a.id)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setAccountId(a.id)}
                  className={clsx(
                    'w-full cursor-pointer rounded-xl border p-3 text-left transition',
                    accountId === a.id ? 'border-primary bg-primary-soft ring-2 ring-primary/20' : 'border-line hover:border-primary',
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{a.method}</span>
                    <CopyButton text={a.accountNumber} />
                  </div>
                  <p className="mt-1 font-mono text-sm">{a.accountNumber}</p>
                  <p className="text-xs text-ink-muted">
                    {a.accountTitle}
                    {a.bankName ? ` · ${a.bankName}` : ''}
                  </p>
                </div>
              ))}
              {errors.paymentAccountId && <p className="text-xs text-accent-ink">{errors.paymentAccountId}</p>}
            </div>
          ) : (
            <Alert tone="warning">Payment accounts haven&apos;t been set up yet. Please check back later.</Alert>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <h2 className="mb-4 font-semibold">2. Confirm here</h2>
            <form onSubmit={onUpload} className="space-y-4" noValidate>
              <Field label="Transaction ID" required error={errors.transactionId} hint="Shown in your JazzCash / Easypaisa / bank receipt">
                <Input value={transactionId} onChange={(e) => setTransactionId(e.target.value)} placeholder="e.g. 0123456789" />
              </Field>
              <Field label="Payment screenshot" required error={errors.proof}>
                <label
                  className={clsx(
                    'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center text-sm transition',
                    proof ? 'border-primary bg-primary-soft text-primary' : 'border-line text-ink-muted hover:border-primary',
                  )}
                >
                  <ImageUp className="size-6" />
                  {proof ? proof.name : `JPG, PNG or WebP, up to ${MAX_IMAGE_FILE_MB} MB`}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => setProof(e.target.files?.[0] ?? null)} />
                </label>
              </Field>
              <Button type="submit" className="w-full" size="lg" loading={busy === 'upload'} disabled={!accounts.length || !!busy}>
                Submit payment proof
              </Button>
            </form>
          </Card>

          {whatsapp && (
            <Card className="space-y-3">
              <h2 className="font-semibold">…or confirm on WhatsApp</h2>
              <p className="text-sm text-ink-muted">
                Opens WhatsApp with your order number <strong className="font-mono">{o.orderCode}</strong>, the note, the price and your account email already
                written. Attach the payment screenshot and press send.
              </p>
              <Button type="button" variant="secondary" className="w-full" size="lg" loading={busy === 'whatsapp'} disabled={!!busy} onClick={onWhatsapp}>
                <MessageCircle className="size-5" /> Send confirmation on WhatsApp
              </Button>
              <p className="text-xs text-ink-muted">
                WhatsApp number: <span className="font-mono">+{whatsapp}</span>
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

export default function BuyPage() {
  return (
    <RequireAuth roles={['BUYER']}>
      <Buy />
    </RequireAuth>
  );
}
