import { formatPrice } from '@noteloop/shared';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { AdminScreen, StatCard, useAdminStats } from '../../src/components/admin';
import { Alert, H2, Loader } from '../../src/components/ui';
import { errorMessage } from '../../src/lib/api';
import { useTheme } from '../../src/lib/theme';

/** Admin dashboard: everything happening on NoteLoop at a glance. */
export default function AdminDashboard() {
  const { tone } = useTheme();
  const q = useAdminStats();
  const s = q.data;

  return (
    <AdminScreen title="Admin dashboard" subtitle="Everything happening on NoteLoop at a glance." refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {q.isLoading ? (
        <Loader />
      ) : !s ? (
        <Alert>{errorMessage(q.error)}</Alert>
      ) : (
        <>
          {s.pendingPayments > 0 && (
            <ReviewLink
              colors={tone('accent')}
              text={`${s.pendingPayments} payment${s.pendingPayments === 1 ? '' : 's'} to review`}
              onPress={() => router.navigate('/admin-payments')}
            />
          )}
          {s.pendingNotes > 0 && (
            <ReviewLink
              colors={tone('primary')}
              text={`${s.pendingNotes} note${s.pendingNotes === 1 ? '' : 's'} to review`}
              onPress={() => router.navigate({ pathname: '/admin-notes', params: { status: 'PENDING' } })}
            />
          )}

          <H2>Revenue</H2>
          <Grid>
            <StatCard label="Total revenue" value={formatPrice(s.revenue)} tone="primary" />
            <StatCard label="Last 30 days" value={formatPrice(s.revenueLast30Days)} tone="primary" />
            <StatCard label="Active accesses" value={s.activeAccesses} />
          </Grid>

          <H2>Users</H2>
          <Grid>
            <StatCard label="Total users" value={s.totalUsers} />
            <StatCard label="Sellers" value={s.sellers} />
            <StatCard label="Buyers" value={s.buyers} />
            <StatCard label="Blocked" value={s.blockedUsers} />
          </Grid>

          <H2>Notes & payments</H2>
          <Grid>
            <StatCard label="Total notes" value={s.totalNotes} />
            <StatCard label="Approved" value={s.approvedNotes} tone="primary" />
            <StatCard label="Pending notes" value={s.pendingNotes} tone="accent" />
            <StatCard label="Pending payments" value={s.pendingPayments} tone="accent" />
          </Grid>
        </>
      )}
    </AdminScreen>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{children}</View>;
}

function ReviewLink({ text, colors, onPress }: { text: string; colors: { bg: string; fg: string }; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ backgroundColor: colors.bg, borderRadius: 16, padding: 16, flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={{ color: colors.fg, fontWeight: '700', fontSize: 15 }}>{text}</Text>
      <Text style={{ color: colors.fg, fontWeight: '600' }}>Review →</Text>
    </Pressable>
  );
}
