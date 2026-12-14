'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatPrice, type AdminPurchaseDto, type Paginated, type PurchaseStatus } from '@noteloop/shared';
import clsx from 'clsx';
import { Check, ExternalLink, ImageIcon, X } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { ApproveModal } from '@/components/ApproveModal';
import { Alert, Badge, Button, Card, EmptyState, Field, formatDate, Input, Modal, PageHeader, PageLoader, Pagination, Spinner, Textarea } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';

const TABS: (PurchaseStatus | 'ALL')[] = ['PENDING', 'AWAITING_PAYMENT', 'APPROVED', 'REJECTED', 'REVOKED', 'ALL'];
const TAB_LABEL: Record<(typeof TABS)[number], string> = {
  PENDING: 'To review',
  AWAITING_PAYMENT: 'Awaiting payment',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  REVOKED: 'Revoked',
  ALL: 'All',
};

/**
 * Review payments. Buyers confirm in the app (screenshot) or on WhatsApp quoting their order number:
 * search the order number, check the payment, then approve with an access duration (or reject).
 * Opened from a user's account as /admin/payments?buyerId=…, or from a notification as ?q=NL-XXXXXX.
 */
export default function AdminPaymentsPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Payments />
    </Suspense>
  );
}

function Payments() {
  const qc = useQueryClient();
  const params = useSearchParams();
  const buyerId = params.get('buyerId') ?? undefined;
  const [status, setStatus] = useState<(typeof TABS)[number]>(params.get('q') || buyerId ? 'ALL' : 'PENDING');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(params.get('q') ?? '');
  const [approving, setApproving] = useState<AdminPurchaseDto | null>(null);
  const [rejecting, setRejecting] = useState<AdminPurchaseDto | null>(null);
  const [proofFor, setProofFor] = useState<AdminPurchaseDto | null>(null);

  const list = useQuery({
    queryKey: ['admin', 'purchases', status, page, search, buyerId],
    queryFn: () =>
      api<Paginated<AdminPurchaseDto>>('/admin/purchases', { query: { status: status === 'ALL' ? undefined : status, page, q: search.trim(), buyerId } }),
    placeholderData: keepPreviousData,
  });
  const done = () => {
    setApproving(null);
    setRejecting(null);
    void qc.invalidateQueries({ queryKey: ['admin'] });
  };

  return (
    <div>
      <PageHeader title="Payments" subtitle="Find the buyer's order number, check the payment, then grant access." />
      {buyerId && (
        <div className="mb-4">
          <Alert tone="info">
            Showing one buyer&apos;s orders{list.data?.items[0] ? ` (${list.data.items[0].buyer.name}, ${list.data.items[0].buyer.email})` : ''}.{' '}
            <Link href="/admin/payments" className="font-medium underline">
              Show everyone
            </Link>
          </Alert>
        </div>
      )}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex overflow-x-auto rounded-xl bg-subtle p-1 text-sm font-medium">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => {
                setStatus(t);
                setPage(1);
              }}
              className={clsx('rounded-lg px-3 py-1.5 whitespace-nowrap transition', status === t ? 'bg-surface shadow-sm' : 'text-ink-muted')}
            >
              {TAB_LABEL[t]}
            </button>
          ))}
        </div>
        <Input placeholder="Order no. (NL-…), buyer, note or transaction ID" value={search} onChange={(e) => (setSearch(e.target.value), setPage(1))} className="sm:w-80" />
      </div>

      {list.isLoading ? (
        <PageLoader />
      ) : list.data?.items.length ? (
        <>
          <div className="space-y-3">
            {list.data.items.map((p) => (
              <Card key={p.id} className="flex flex-col gap-4 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-lg bg-primary-soft px-2 py-0.5 font-mono text-sm font-bold text-primary">{p.orderCode}</span>
                    <span className="font-semibold">{p.note.title}</span>
                    <Badge>{p.status === 'AWAITING_PAYMENT' ? 'AWAITING PAYMENT' : p.status}</Badge>
                    {p.confirmChannel === 'WHATSAPP' && <Badge>WHATSAPP</Badge>}
                  </div>
                  <p className="text-sm text-ink-muted">
                    {p.buyer.name} · <span className="text-ink-muted">{p.buyer.email}</span>
                  </p>
                  <p className="text-xs text-ink-muted">
                    {p.transactionId ? (
                      <>
                        Txn <span className="font-mono font-medium text-ink-muted">{p.transactionId}</span>
                      </>
                    ) : p.confirmChannel === 'WHATSAPP' ? (
                      'Confirmed on WhatsApp: check the chat for this order number'
                    ) : (
                      'Not confirmed by the buyer yet'
                    )}
                    {p.paymentAccountLabel && <> · paid to {p.paymentAccountLabel}</>} ·{' '}
                    {p.submittedAt ? `confirmed ${formatDate(p.submittedAt, true)}` : `order issued ${formatDate(p.createdAt, true)}`}
                  </p>
                  {p.status === 'APPROVED' && (
                    <p className="text-xs text-primary">
                      Access {formatDate(p.accessStart)} → {formatDate(p.accessEnd, true)} {p.approvedBy && `· by ${p.approvedBy.name}`}
                    </p>
                  )}
                  {p.rejectionReason && <p className="text-xs text-accent-ink">Reason: {p.rejectionReason}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-2 text-lg font-bold">{formatPrice(p.amount)}</span>
                  {p.hasProof && (
                    <Button variant="secondary" size="sm" onClick={() => setProofFor(p)}>
                      <ImageIcon className="size-4" /> Proof
                    </Button>
                  )}
                  {(p.status === 'PENDING' || p.status === 'AWAITING_PAYMENT') && (
                    <>
                      <Button variant="success" size="sm" onClick={() => setApproving(p)}>
                        <Check className="size-4" /> Approve
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => setRejecting(p)}>
                        <X className="size-4" /> Reject
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            ))}
          </div>
          <Pagination page={page} pageSize={list.data.pageSize} total={list.data.total} onChange={setPage} />
        </>
      ) : (
        <EmptyState
          title={status === 'PENDING' ? 'No payments waiting for review 🎉' : 'Nothing here'}
          text={status === 'PENDING' ? 'Got a WhatsApp message instead? Search its order number above, or open the "Awaiting payment" tab.' : undefined}
        />
      )}

      <ProofModal purchase={proofFor} onClose={() => setProofFor(null)} />
      <ApproveModal purchase={approving} onClose={() => setApproving(null)} onDone={done} />
      <RejectModal purchase={rejecting} onClose={() => setRejecting(null)} onDone={done} />
    </div>
  );
}

function ProofModal({ purchase, onClose }: { purchase: AdminPurchaseDto | null; onClose: () => void }) {
  const q = useQuery({
    queryKey: ['proof', purchase?.id],
    queryFn: () => api<{ url: string }>(`/purchases/${purchase!.id}/proof`),
    enabled: !!purchase,
    staleTime: 60_000,
  });
  return (
    <Modal open={!!purchase} onClose={onClose} title="Payment proof">
      {q.isLoading ? (
        <div className="flex justify-center py-10">
          <Spinner />
        </div>
      ) : q.error ? (
        <Alert>{errorMessage(q.error)}</Alert>
      ) : (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={q.data?.url} alt="Payment screenshot" className="max-h-[60vh] w-full rounded-xl object-contain ring-1 ring-line" />
          <a href={q.data?.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary">
            Open full size <ExternalLink className="size-3.5" />
          </a>
        </>
      )}
      {purchase && (
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <dt className="text-ink-muted">Order number</dt>
          <dd className="font-mono">{purchase.orderCode}</dd>
          <dt className="text-ink-muted">Transaction ID</dt>
          <dd className="font-mono">{purchase.transactionId ?? '—'}</dd>
          <dt className="text-ink-muted">Amount</dt>
          <dd className="font-semibold">{formatPrice(purchase.amount)}</dd>
          <dt className="text-ink-muted">Paid to</dt>
          <dd>{purchase.paymentAccountLabel ?? '—'}</dd>
        </dl>
      )}
    </Modal>
  );
}

function RejectModal({ purchase, onClose, onDone }: { purchase: AdminPurchaseDto | null; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const m = useMutation({
    mutationFn: () => api(`/admin/purchases/${purchase!.id}/reject`, { method: 'POST', body: { reason } }),
    onSuccess: () => {
      setReason('');
      onDone();
    },
  });
  return (
    <Modal
      open={!!purchase}
      onClose={onClose}
      title="Reject payment"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={m.isPending} disabled={reason.trim().length < 3} onClick={() => m.mutate()}>
            Reject
          </Button>
        </>
      }
    >
      <Field label="Reason (sent to the buyer)" required>
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Transaction ID not found / amount doesn't match" />
      </Field>
      {m.error && <Alert>{errorMessage(m.error)}</Alert>}
    </Modal>
  );
}
