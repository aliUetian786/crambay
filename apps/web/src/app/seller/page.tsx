'use client';

import { useQuery } from '@tanstack/react-query';
import { formatPrice, type SellerNoteDto, type SellerStatsDto } from '@noteloop/shared';
import { BarChart3, CheckCircle2, Clock, FileText, Lock, Upload, Wallet } from 'lucide-react';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, PageLoader, StatCard } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function SellerDashboard() {
  const { user } = useAuth();
  const notes = useQuery({ queryKey: ['seller', 'notes'], queryFn: () => api<SellerNoteDto[]>('/seller/notes') });
  const stats = useQuery({
    queryKey: ['seller', 'stats'],
    queryFn: () => api<SellerStatsDto>('/seller/stats'),
    enabled: !!user?.canViewSalesStats,
  });

  if (notes.isLoading) return <PageLoader />;
  const list = notes.data ?? [];
  const count = (s: string) => list.filter((n) => n.status === s).length;

  return (
    <div className="space-y-8">
      <PageHeader
        title={`Hi, ${user?.name.split(' ')[0]} 👋`}
        subtitle={`${user?.university?.name ?? ''}${user?.department ? ` · ${user.department.name}` : ''}`}
        actions={
          <Button href="/seller/upload">
            <Upload className="size-4" /> Upload notes
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="Total notes" value={list.length} icon={<FileText className="size-5" />} />
        <StatCard label="Live" value={count('APPROVED')} icon={<CheckCircle2 className="size-5" />} tone="primary" />
        <StatCard label="Waiting for review" value={count('PENDING')} icon={<Clock className="size-5" />} tone="accent" />
        {user?.canViewSalesStats ? (
          <StatCard label="Revenue" value={stats.data ? formatPrice(stats.data.totalRevenue) : '…'} icon={<Wallet className="size-5" />} tone="primary" />
        ) : (
          <StatCard label="Rejected" value={count('REJECTED')} icon={<FileText className="size-5" />} tone="neutral" />
        )}
      </div>

      <section>
        <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
          <BarChart3 className="size-5 text-primary" /> Sales
        </h2>
        {!user?.canViewSalesStats ? (
          <Card className="flex items-center gap-3 text-sm text-ink-muted">
            <Lock className="size-5 text-ink-subtle" />
            Sales stats aren&apos;t enabled for your account yet. An admin can turn them on for you.
          </Card>
        ) : stats.isLoading ? (
          <PageLoader />
        ) : stats.error ? (
          <Alert>Could not load sales stats.</Alert>
        ) : stats.data?.notes.length ? (
          <>
          {/* Phones: compact list with the totals on top. */}
          <Card className="divide-y divide-line p-0 md:hidden">
            <div className="flex items-center justify-between px-4 py-3 text-sm font-semibold">
              <span>
                Total · {stats.data.totalSales} sale{stats.data.totalSales === 1 ? '' : 's'}
              </span>
              <span>{formatPrice(stats.data.totalRevenue)}</span>
            </div>
            {stats.data.notes.map((n) => (
              <div key={n.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{n.title}</p>
                  <div className="mt-1 flex items-center gap-2 text-xs text-ink-muted">
                    <Badge>{n.status}</Badge>
                    <span>{formatPrice(n.price)}</span>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold">{formatPrice(n.revenue)}</p>
                  <p className="text-xs text-ink-muted">
                    {n.salesCount} buyer{n.salesCount === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
            ))}
          </Card>
          <Card className="hidden overflow-x-auto p-0 md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs text-ink-muted uppercase">
                <tr>
                  <th className="px-4 py-3">Note</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3 text-right">Buyers</th>
                  <th className="px-4 py-3 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {stats.data.notes.map((n) => (
                  <tr key={n.id}>
                    <td className="px-4 py-3 font-medium">{n.title}</td>
                    <td className="px-4 py-3">
                      <Badge>{n.status}</Badge>
                    </td>
                    <td className="px-4 py-3">{formatPrice(n.price)}</td>
                    <td className="px-4 py-3 text-right font-semibold">{n.salesCount}</td>
                    <td className="px-4 py-3 text-right">{formatPrice(n.revenue)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-line font-semibold">
                <tr>
                  <td className="px-4 py-3" colSpan={3}>
                    Total
                  </td>
                  <td className="px-4 py-3 text-right">{stats.data.totalSales}</td>
                  <td className="px-4 py-3 text-right">{formatPrice(stats.data.totalRevenue)}</td>
                </tr>
              </tfoot>
            </table>
          </Card>
          </>
        ) : (
          <EmptyState title="No sales yet" />
        )}
      </section>

      {list.some((n) => n.status === 'REJECTED') && (
        <Alert tone="warning">
          Some of your notes were rejected. Open <a className="font-semibold underline" href="/seller/notes">My notes</a> to see why and fix them.
        </Alert>
      )}
    </div>
  );
}
