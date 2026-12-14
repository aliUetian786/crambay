'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NotificationDto, Paginated } from '@noteloop/shared';
import clsx from 'clsx';
import { Bell } from 'lucide-react';
import Link from 'next/link';
import { RequireAuth } from '@/components/RequireAuth';
import { Button, EmptyState, formatDate, PageHeader, PageLoader } from '@/components/ui';
import { api } from '@/lib/api';

function Notifications() {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<Paginated<NotificationDto> & { unread: number }>('/notifications', { query: { pageSize: 50 } }),
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['notifications'] });
  };
  const readAll = useMutation({ mutationFn: () => api('/notifications/read-all', { method: 'POST' }), onSuccess: refresh });
  const readOne = useMutation({ mutationFn: (id: string) => api(`/notifications/${id}/read`, { method: 'POST' }), onSuccess: refresh });

  if (q.isLoading) return <PageLoader />;
  const items = q.data?.items ?? [];

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Notifications"
        actions={
          !!q.data?.unread && (
            <Button variant="secondary" size="sm" onClick={() => readAll.mutate()} loading={readAll.isPending}>
              Mark all as read
            </Button>
          )
        }
      />
      {items.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {items.map((n) => {
            const body = (
              <div className={clsx('flex gap-3 px-4 py-4 transition hover:bg-subtle', !n.read && 'bg-primary-soft/50')}>
                <span className={clsx('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-primary')} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{n.title}</p>
                  <p className="text-sm text-ink-muted">{n.message}</p>
                  <p className="mt-1 text-xs text-ink-subtle">{formatDate(n.createdAt, true)}</p>
                </div>
              </div>
            );
            return (
              <li key={n.id} onClick={() => !n.read && readOne.mutate(n.id)}>
                {n.link ? <Link href={n.link}>{body}</Link> : body}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState icon={<Bell className="size-10" />} title="You're all caught up" text="Updates about your notes and purchases will show up here." />
      )}
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <RequireAuth>
      <Notifications />
    </RequireAuth>
  );
}
