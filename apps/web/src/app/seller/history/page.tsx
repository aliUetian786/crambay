'use client';

import { useQuery } from '@tanstack/react-query';
import type { ActivityDto } from '@noteloop/shared';
import { History } from 'lucide-react';
import { EmptyState, formatDate, PageHeader, PageLoader } from '@/components/ui';
import { api } from '@/lib/api';

export default function SellerHistoryPage() {
  const q = useQuery({ queryKey: ['seller', 'history'], queryFn: () => api<ActivityDto[]>('/seller/history') });
  if (q.isLoading) return <PageLoader />;
  const items = q.data ?? [];
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="History" subtitle="Your uploads, edits and review results." />
      {items.length ? (
        <ol className="relative space-y-5 border-l border-line pl-6">
          {items.map((a) => (
            <li key={a.id} className="relative">
              <span className="absolute top-1.5 -left-[29px] size-2.5 rounded-full bg-primary ring-4 ring-line" />
              <p className="text-sm font-medium">{a.message}</p>
              <p className="text-xs text-ink-subtle">{formatDate(a.createdAt, true)}</p>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState icon={<History className="size-10" />} title="No activity yet" />
      )}
    </div>
  );
}
