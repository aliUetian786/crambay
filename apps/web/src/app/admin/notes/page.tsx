'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatPrice, type AdminNoteDto, type NoteStatus, type Paginated } from '@noteloop/shared';
import clsx from 'clsx';
import { Check, Eye, X } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { RejectNoteModal } from '@/components/RejectNoteModal';
import { Alert, Badge, Button, Card, EmptyState, formatDate, Input, PageHeader, PageLoader, Pagination } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';

const TABS: (NoteStatus | 'ALL')[] = ['PENDING', 'APPROVED', 'REJECTED', 'ALL'];

function Notes() {
  const qc = useQueryClient();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const status = (params.get('status') as NoteStatus | null) ?? 'ALL';
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [rejecting, setRejecting] = useState<AdminNoteDto | null>(null);

  const list = useQuery({
    queryKey: ['admin', 'notes', status, page, search],
    queryFn: () => api<Paginated<AdminNoteDto>>('/admin/notes', { query: { status: status === 'ALL' ? undefined : status, page, q: search } }),
    placeholderData: keepPreviousData,
  });
  const approve = useMutation({
    mutationFn: (id: string) => api(`/admin/notes/${id}/approve`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  });

  return (
    <div>
      <PageHeader title="Notes" subtitle="Review uploads, set prices and feature the best notes." />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl bg-subtle p-1 text-sm font-medium">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => {
                setPage(1);
                router.replace(t === 'ALL' ? pathname : `${pathname}?status=${t}`);
              }}
              className={clsx('rounded-lg px-3 py-1.5 transition', status === t ? 'bg-surface shadow-sm' : 'text-ink-muted')}
            >
              {t.charAt(0) + t.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
        <Input placeholder="Search title, subject or seller email" value={search} onChange={(e) => (setSearch(e.target.value), setPage(1))} className="sm:w-72" />
      </div>
      {approve.error && <div className="mb-3"><Alert>{errorMessage(approve.error)}</Alert></div>}

      {list.isLoading ? (
        <PageLoader />
      ) : list.data?.items.length ? (
        <>
          <div className="space-y-3">
            {list.data.items.map((n) => (
              <Card key={n.id} className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold">{n.title}</span>
                    <Badge>{n.status}</Badge>
                    {n.isFeatured && <Badge tone="FEATURED">Featured</Badge>}
                  </div>
                  <p className="text-sm text-ink-muted">
                    {n.subject.name} · {n.university.name} · Sem {n.semester} · {n.pageCount} pages
                  </p>
                  <p className="text-xs text-ink-muted">
                    by {n.seller.name} ({n.seller.email}) · {formatDate(n.createdAt)} · {n.salesCount} sale{n.salesCount === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="mr-2 text-right">
                    <p className="font-bold">{formatPrice(n.price)}</p>
                    {n.adminPrice !== null && <p className="text-xs text-ink-muted">seller: {formatPrice(n.sellerPrice)}</p>}
                  </div>
                  <Button variant="secondary" size="sm" href={`/admin/notes/${n.id}`}>
                    <Eye className="size-4" /> Open
                  </Button>
                  {n.status !== 'APPROVED' && (
                    <Button variant="success" size="sm" loading={approve.isPending && approve.variables === n.id} onClick={() => approve.mutate(n.id)}>
                      <Check className="size-4" /> Approve
                    </Button>
                  )}
                  {n.status !== 'REJECTED' && (
                    <Button variant="danger" size="sm" onClick={() => setRejecting(n)}>
                      <X className="size-4" /> Reject
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
          <Pagination page={page} pageSize={list.data.pageSize} total={list.data.total} onChange={setPage} />
        </>
      ) : (
        <EmptyState title="No notes here" />
      )}
      <RejectNoteModal note={rejecting} onClose={() => setRejecting(null)} />
    </div>
  );
}

export default function AdminNotesPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Notes />
    </Suspense>
  );
}
