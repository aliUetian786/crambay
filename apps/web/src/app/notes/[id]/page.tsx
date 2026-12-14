'use client';

import { useQuery } from '@tanstack/react-query';
import { formatPrice, formatRemaining, type NoteDetailDto, type PaymentInfoDto } from '@nootloop/shared';
import { BookOpen, Clock, FileText, GraduationCap, Lock, User } from 'lucide-react';
import { useParams } from 'next/navigation';
import { CopyButton, OrderNumber, useOrder } from '@/components/OrderNumber';
import { ProtectedViewer } from '@/components/ProtectedViewer';
import { Alert, Badge, Button, Card, EmptyState, PageLoader } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function NoteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useAuth();
  const note = useQuery({
    queryKey: ['note', id, user?.id],
    queryFn: () => api<NoteDetailDto>(`/notes/${id}`),
    enabled: !loading,
  });

  if (note.isLoading || loading) return <PageLoader />;
  if (note.error || !note.data) return <EmptyState title="Note not found" text={note.error ? errorMessage(note.error) : undefined} action={<Button href="/browse">Browse notes</Button>} />;
  const n = note.data;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
      <div className="order-2 lg:order-1">
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
          <BookOpen className="size-5 text-primary" /> Preview
        </h2>
        {user ? (
          <ProtectedViewer noteId={n.id} />
        ) : (
          <EmptyState
            icon={<Lock className="size-10" />}
            title="Log in to preview this note"
            text={`Read the first ${n.previewPages} pages for free after logging in.`}
            action={<Button href={`/login?next=/notes/${n.id}`}>Log in to preview</Button>}
          />
        )}
      </div>

      <aside className="order-1 lg:order-2">
        <Card className="space-y-5 lg:sticky lg:top-24">
          <div>
            <div className="mb-2 flex flex-wrap gap-2">
              <Badge tone="BUYER">{n.subject.name}</Badge>
              {n.isFeatured && <Badge tone="FEATURED">Featured</Badge>}
              {n.status !== 'APPROVED' && <Badge>{n.status}</Badge>}
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{n.title}</h1>
            <p className="mt-2 text-sm whitespace-pre-line text-ink-muted">{n.description}</p>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm">
            <Info icon={<GraduationCap className="size-4" />} label="University" value={n.university.name} />
            <Info icon={<BookOpen className="size-4" />} label="Department" value={n.department.name} />
            <Info icon={<Clock className="size-4" />} label="Semester" value={`Semester ${n.semester}`} />
            <Info icon={<FileText className="size-4" />} label="Pages" value={`${n.pageCount} (${n.previewPages} free)`} />
            <Info icon={<User className="size-4" />} label="Seller" value={n.seller.name} />
          </dl>

          <div className="border-t border-line pt-5">
            <p className="text-3xl font-extrabold">{formatPrice(n.price)}</p>
            <div className="mt-4">
              <BuyAction note={n} />
            </div>
          </div>
        </Card>
      </aside>
    </div>
  );
}

function Info({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-subtle p-3">
      <dt className="flex items-center gap-1.5 text-xs text-ink-muted">
        {icon} {label}
      </dt>
      <dd className="mt-0.5 line-clamp-2 font-medium">{value}</dd>
    </div>
  );
}

function BuyAction({ note }: { note: NoteDetailDto }) {
  const { user } = useAuth();
  const a = note.myAccess;
  // Buyers get their order number as soon as they open (preview) the note.
  const canOrder = user?.role === 'BUYER' && !note.isOwner && !a?.hasActiveAccess && a?.status !== 'PENDING';
  const order = useOrder(note.id, canOrder);
  const info = useQuery({ queryKey: ['payment-info'], queryFn: () => api<PaymentInfoDto>('/purchases/payment-info'), enabled: canOrder });

  if (!user) return <Button href={`/login?next=/notes/${note.id}`} className="w-full" size="lg">Log in to buy</Button>;
  if (note.isOwner) return <Alert tone="info">This is your note. You can read it in full from your dashboard.</Alert>;
  if (user.role === 'ADMIN') return <Button href={`/admin/notes/${note.id}`} variant="secondary" className="w-full">Open in admin panel</Button>;
  if (a?.hasActiveAccess)
    return (
      <div className="space-y-2">
        <Button href={`/notes/${note.id}/view`} variant="success" className="w-full" size="lg">
          Read full note
        </Button>
        <p className="text-center text-xs text-ink-muted">Access: {formatRemaining(a.accessEnd)}</p>
      </div>
    );
  if (a?.status === 'PENDING')
    return (
      <Alert tone="warning">
        Your payment for order <strong className="font-mono">{a.orderCode}</strong> is being reviewed. You&apos;ll get a notification once it&apos;s approved.
      </Alert>
    );
  if (user.role !== 'BUYER') return <Alert tone="info">Only buyer accounts can purchase notes.</Alert>;

  return (
    <div className="space-y-3">
      {a?.status === 'REJECTED' && <Alert>Your last payment was rejected{a.rejectionReason ? `: ${a.rejectionReason}` : ''}. You can try again.</Alert>}
      {a && (a.status === 'APPROVED' || a.status === 'REVOKED') && !a.hasActiveAccess && <Alert tone="warning">Your access has ended. Buy again to keep reading.</Alert>}
      {order.data ? <OrderNumber code={order.data.orderCode} /> : order.error ? <Alert>{errorMessage(order.error)}</Alert> : null}
      {!!info.data?.accounts.length && (
        <div className="space-y-1.5 rounded-xl bg-subtle p-3 text-sm">
          <p className="text-xs font-medium text-ink-muted">Send {formatPrice(note.price)} to any of these</p>
          {info.data.accounts.map((acc) => (
            <div key={acc.id} className="flex items-center justify-between gap-2">
              <span className="min-w-0">
                <span className="font-medium">{acc.method}</span> · <span className="font-mono">{acc.accountNumber}</span>
                <span className="block truncate text-xs text-ink-muted">{acc.accountTitle}{acc.bankName ? ` · ${acc.bankName}` : ''}</span>
              </span>
              <CopyButton text={acc.accountNumber} />
            </div>
          ))}
        </div>
      )}
      <Button href={`/notes/${note.id}/buy`} className="w-full" size="lg">
        I&apos;ve paid: confirm payment
      </Button>
      <p className="text-center text-xs text-ink-muted">Upload the screenshot here or send it on WhatsApp with your order number</p>
    </div>
  );
}
