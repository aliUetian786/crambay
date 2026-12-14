'use client';

import { useQuery } from '@tanstack/react-query';
import { formatPrice, type AdminStatsDto } from '@nootloop/shared';
import { Ban, CheckCircle2, Clock, CreditCard, FileText, GraduationCap, KeyRound, ShoppingBag, TrendingUp, Users, Wallet } from 'lucide-react';
import Link from 'next/link';
import { PageHeader, PageLoader, StatCard } from '@/components/ui';
import { api } from '@/lib/api';

export default function AdminDashboard() {
  const q = useQuery({ queryKey: ['admin', 'stats'], queryFn: () => api<AdminStatsDto>('/admin/stats'), refetchInterval: 60_000 });
  if (q.isLoading || !q.data) return <PageLoader />;
  const s = q.data;

  return (
    <div className="space-y-8">
      <PageHeader title="Admin dashboard" subtitle="Everything happening on NootLoop at a glance." />

      {(s.pendingPayments > 0 || s.pendingNotes > 0) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {s.pendingPayments > 0 && (
            <Link href="/admin/payments" className="flex items-center justify-between rounded-2xl bg-accent-soft p-4 ring-1 ring-accent/30 transition hover:bg-accent-soft">
              <span className="flex items-center gap-2 font-semibold text-accent-ink">
                <CreditCard className="size-5" /> {s.pendingPayments} payment{s.pendingPayments === 1 ? '' : 's'} to review
              </span>
              <span className="text-sm text-accent-ink">Review →</span>
            </Link>
          )}
          {s.pendingNotes > 0 && (
            <Link href="/admin/notes?status=PENDING" className="flex items-center justify-between rounded-2xl bg-primary-soft p-4 ring-1 ring-primary transition hover:bg-primary-soft">
              <span className="flex items-center gap-2 font-semibold text-primary">
                <FileText className="size-5" /> {s.pendingNotes} note{s.pendingNotes === 1 ? '' : 's'} to review
              </span>
              <span className="text-sm text-primary">Review →</span>
            </Link>
          )}
        </div>
      )}

      <section>
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-ink-muted uppercase">Revenue</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
          <StatCard label="Total revenue" value={formatPrice(s.revenue)} icon={<Wallet className="size-5" />} tone="primary" />
          <StatCard label="Last 30 days" value={formatPrice(s.revenueLast30Days)} icon={<TrendingUp className="size-5" />} tone="primary" />
          <StatCard label="Active accesses" value={s.activeAccesses} icon={<KeyRound className="size-5" />} />
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-ink-muted uppercase">Users</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatCard label="Total users" value={s.totalUsers} icon={<Users className="size-5" />} />
          <StatCard label="Sellers" value={s.sellers} icon={<GraduationCap className="size-5" />} />
          <StatCard label="Buyers" value={s.buyers} icon={<ShoppingBag className="size-5" />} />
          <StatCard label="Blocked" value={s.blockedUsers} icon={<Ban className="size-5" />} tone="neutral" />
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-ink-muted uppercase">Notes & payments</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatCard label="Total notes" value={s.totalNotes} icon={<FileText className="size-5" />} />
          <StatCard label="Approved" value={s.approvedNotes} icon={<CheckCircle2 className="size-5" />} tone="primary" />
          <StatCard label="Pending notes" value={s.pendingNotes} icon={<Clock className="size-5" />} tone="accent" />
          <StatCard label="Pending payments" value={s.pendingPayments} icon={<CreditCard className="size-5" />} tone="accent" />
        </div>
      </section>
    </div>
  );
}
