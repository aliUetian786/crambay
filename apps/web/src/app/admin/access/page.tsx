'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatRemaining, type AdminPurchaseDto, type Paginated } from '@nootloop/shared';
import clsx from 'clsx';
import { useState } from 'react';
import { ApproveModal } from '@/components/ApproveModal';
import { Alert, Badge, Button, Card, EmptyState, formatDate, Input, Modal, PageHeader, PageLoader, Pagination } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';

type Filter = 'active' | 'expired' | 'revoked';

/** Section 8: extend or revoke any buyer's access at any time. */
export default function AdminAccessPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('active');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [extending, setExtending] = useState<AdminPurchaseDto | null>(null);
  const [revoking, setRevoking] = useState<AdminPurchaseDto | null>(null);

  const query = filter === 'revoked' ? { status: 'REVOKED' } : { access: filter };
  const list = useQuery({
    queryKey: ['admin', 'access', filter, page, search],
    queryFn: () => api<Paginated<AdminPurchaseDto>>('/admin/purchases', { query: { ...query, page, q: search } }),
    placeholderData: keepPreviousData,
  });
  const revoke = useMutation({
    mutationFn: (id: string) => api(`/admin/purchases/${id}/revoke`, { method: 'POST' }),
    onSuccess: () => {
      setRevoking(null);
      void qc.invalidateQueries({ queryKey: ['admin'] });
    },
  });

  return (
    <div>
      <PageHeader title="Access control" subtitle="See who can read what, and for how long." />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl bg-subtle p-1 text-sm font-medium">
          {(['active', 'expired', 'revoked'] as Filter[]).map((f) => (
            <button
              key={f}
              onClick={() => (setFilter(f), setPage(1))}
              className={clsx('rounded-lg px-3 py-1.5 capitalize transition', filter === f ? 'bg-surface shadow-sm' : 'text-ink-muted')}
            >
              {f}
            </button>
          ))}
        </div>
        <Input placeholder="Search buyer or note" value={search} onChange={(e) => (setSearch(e.target.value), setPage(1))} className="sm:w-72" />
      </div>

      {list.isLoading ? (
        <PageLoader />
      ) : list.data?.items.length ? (
        <>
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs text-ink-muted uppercase">
                <tr>
                  <th className="px-4 py-3">Buyer</th>
                  <th className="px-4 py-3">Note</th>
                  <th className="px-4 py-3">Access window</th>
                  <th className="px-4 py-3">Remaining</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.data.items.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium">{p.buyer.name}</p>
                      <p className="text-xs text-ink-muted">{p.buyer.email}</p>
                    </td>
                    <td className="px-4 py-3">{p.note.title}</td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap">
                      {formatDate(p.accessStart)} → {formatDate(p.accessEnd, true)}
                    </td>
                    <td className="px-4 py-3">
                      {p.hasActiveAccess ? <Badge tone="ACTIVE">{formatRemaining(p.accessEnd)}</Badge> : <Badge tone={p.status === 'REVOKED' ? 'REVOKED' : 'EXPIRED'}>{p.status === 'REVOKED' ? 'Revoked' : 'Expired'}</Badge>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => setExtending(p)}>
                          Extend
                        </Button>
                        {p.status === 'APPROVED' && p.hasActiveAccess && (
                          <Button size="sm" variant="danger" onClick={() => setRevoking(p)}>
                            Revoke
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Pagination page={page} pageSize={list.data.pageSize} total={list.data.total} onChange={setPage} />
        </>
      ) : (
        <EmptyState title={`No ${filter} accesses`} />
      )}

      <ApproveModal
        mode="extend"
        purchase={extending}
        onClose={() => setExtending(null)}
        onDone={() => {
          setExtending(null);
          void qc.invalidateQueries({ queryKey: ['admin'] });
        }}
      />
      <Modal
        open={!!revoking}
        onClose={() => setRevoking(null)}
        title="Revoke access?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRevoking(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={revoke.isPending} onClick={() => revoking && revoke.mutate(revoking.id)}>
              Revoke now
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          {revoking?.buyer.name} will immediately lose access to &quot;{revoking?.note.title}&quot;.
        </p>
        {revoke.error && <Alert>{errorMessage(revoke.error)}</Alert>}
      </Modal>
    </div>
  );
}
