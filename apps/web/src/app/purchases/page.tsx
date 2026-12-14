'use client';

import { useQuery } from '@tanstack/react-query';
import { formatPrice, formatRemaining, type PurchaseDto } from '@noteloop/shared';
import clsx from 'clsx';
import { ShoppingBag } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { RequireAuth } from '@/components/RequireAuth';
import { Badge, Button, Card, EmptyState, formatDate, PageHeader, PageLoader } from '@/components/ui';
import { api } from '@/lib/api';

function statusOf(p: PurchaseDto) {
  if (p.hasActiveAccess) return 'ACTIVE';
  if (p.status === 'APPROVED') return 'EXPIRED';
  return p.status;
}

function Purchases() {
  const [tab, setTab] = useState<'library' | 'history'>('library');
  const q = useQuery({ queryKey: ['purchases', 'mine'], queryFn: () => api<PurchaseDto[]>('/purchases/mine') });
  if (q.isLoading) return <PageLoader />;
  const all = q.data ?? [];
  const library = all.filter((p) => p.hasActiveAccess || p.status === 'PENDING');

  return (
    <div>
      <PageHeader title="My purchases" subtitle="Your notes, remaining access time and payment history." />
      <div className="mb-5 inline-flex rounded-xl bg-subtle p-1 text-sm font-medium">
        {(['library', 'history'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={clsx('rounded-lg px-4 py-1.5 transition', tab === t ? 'bg-surface shadow-sm' : 'text-ink-muted')}>
            {t === 'library' ? `My notes (${library.length})` : `History (${all.length})`}
          </button>
        ))}
      </div>

      {tab === 'library' ? (
        library.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {library.map((p) => (
              <Card key={p.id} className="flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link href={`/notes/${p.note.id}`} className="font-semibold hover:text-primary">
                      {p.note.title}
                    </Link>
                    <p className="text-sm text-ink-muted">
                      {p.note.subject.name} · order <span className="font-mono">{p.orderCode}</span>
                    </p>
                  </div>
                  <Badge tone={statusOf(p)}>{statusOf(p)}</Badge>
                </div>
                {p.hasActiveAccess ? (
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-ink-muted">
                      <strong>{formatRemaining(p.accessEnd)}</strong> · until {formatDate(p.accessEnd, true)}
                    </span>
                    <Button size="sm" href={`/notes/${p.note.id}/view`}>
                      Read
                    </Button>
                  </div>
                ) : (
                  <p className="text-sm text-ink-muted">
                    Waiting for an admin to verify your payment{p.confirmChannel === 'WHATSAPP' ? ' (confirmed on WhatsApp)' : ''}.
                  </p>
                )}
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState icon={<ShoppingBag className="size-10" />} title="No notes yet" text="Notes you buy will appear here." action={<Button href="/browse">Browse notes</Button>} />
        )
      ) : all.length ? (
        <>
        {/* Phones: one card per order instead of a wide table. */}
        <div className="space-y-3 md:hidden">
          {all.map((p) => (
            <Card key={p.id} className="space-y-2">
              <div className="flex items-start justify-between gap-3">
                <Link href={`/notes/${p.note.id}`} className="line-clamp-2 font-semibold hover:text-primary">
                  {p.note.title}
                </Link>
                <Badge tone={statusOf(p)}>{statusOf(p)}</Badge>
              </div>
              {p.rejectionReason && <p className="text-xs text-accent-ink">{p.rejectionReason}</p>}
              <div className="flex items-end justify-between gap-3 text-sm">
                <div className="min-w-0 text-xs text-ink-muted">
                  <p className="font-mono">{p.orderCode}</p>
                  <p className="truncate">
                    {p.transactionId ?? (p.confirmChannel === 'WHATSAPP' ? 'via WhatsApp' : '—')} · {formatDate(p.submittedAt ?? p.createdAt)}
                  </p>
                </div>
                <span className="shrink-0 text-base font-bold">{formatPrice(p.amount)}</span>
              </div>
            </Card>
          ))}
        </div>
        <Card className="hidden overflow-x-auto p-0 md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs text-ink-muted uppercase">
              <tr>
                <th className="px-4 py-3">Note</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Order / transaction</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {all.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3">
                    <Link href={`/notes/${p.note.id}`} className="font-medium hover:text-primary">
                      {p.note.title}
                    </Link>
                    {p.rejectionReason && <p className="text-xs text-accent-ink">{p.rejectionReason}</p>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatPrice(p.amount)}</td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {p.orderCode}
                    <p className="text-ink-muted">{p.transactionId ?? (p.confirmChannel === 'WHATSAPP' ? 'via WhatsApp' : '—')}</p>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatDate(p.submittedAt ?? p.createdAt)}</td>
                  <td className="px-4 py-3">
                    <Badge tone={statusOf(p)}>{statusOf(p)}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        </>
      ) : (
        <EmptyState title="No purchase history" />
      )}
    </div>
  );
}

export default function PurchasesPage() {
  return (
    <RequireAuth roles={['BUYER']}>
      <Purchases />
    </RequireAuth>
  );
}
