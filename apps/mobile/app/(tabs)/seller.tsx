import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatPrice, type ActivityDto, type SellerNoteDto, type SellerStatsDto } from '@noteloop/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert as RNAlert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Alert, Badge, Button, Card, Chip, Empty, formatDate, H1, Loader, Muted } from '../../src/components/ui';
import { api, errorMessage } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth';
import { useTheme } from '../../src/lib/theme';

/** Seller dashboard: my notes (status), sales stats (if enabled by admin) and history. */
export default function SellerDashboard() {
  const { c } = useTheme();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'notes' | 'sales' | 'history'>('notes');
  const notes = useQuery({ queryKey: ['seller', 'notes'], queryFn: () => api<SellerNoteDto[]>('/seller/notes') });
  const stats = useQuery({ queryKey: ['seller', 'stats'], queryFn: () => api<SellerStatsDto>('/seller/stats'), enabled: tab === 'sales' && !!user?.canViewSalesStats });
  const history = useQuery({ queryKey: ['seller', 'history'], queryFn: () => api<ActivityDto[]>('/seller/history'), enabled: tab === 'history' });
  const del = useMutation({
    mutationFn: (id: string) => api(`/seller/notes/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['seller'] }),
    onError: (e) => RNAlert.alert('Could not delete', errorMessage(e)),
  });

  const list = notes.data ?? [];
  const confirmDelete = (n: SellerNoteDto) =>
    RNAlert.alert('Delete note?', `"${n.title}" will be removed. Buyers with access keep it until their access ends.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => del.mutate(n.id) },
    ]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} refreshControl={<RefreshControl refreshing={notes.isRefetching} onRefresh={() => void qc.invalidateQueries({ queryKey: ['seller'] })} />}>
        <H1>Hi, {user?.name.split(' ')[0]} 👋</H1>
        <Muted>
          {user?.university?.name}
          {user?.department ? ` · ${user.department.name}` : ''}
        </Muted>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {[
            ['Notes', list.length],
            ['Live', list.filter((n) => n.status === 'APPROVED').length],
            ['Pending', list.filter((n) => n.status === 'PENDING').length],
          ].map(([label, value]) => (
            <Card key={label} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
              <Text style={{ fontSize: 24, fontWeight: '800', color: c.ink }}>{value}</Text>
              <Muted>{label}</Muted>
            </Card>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="My notes" active={tab === 'notes'} onPress={() => setTab('notes')} />
          <Chip label="Sales" active={tab === 'sales'} onPress={() => setTab('sales')} />
          <Chip label="History" active={tab === 'history'} onPress={() => setTab('history')} />
        </View>

        {tab === 'notes' &&
          (notes.isLoading ? (
            <Loader />
          ) : list.length ? (
            list.map((n) => (
              <Card key={n.id}>
                <Pressable onPress={() => router.push(`/seller-note/${n.id}`)}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={{ fontWeight: '700', fontSize: 16, flex: 1, color: c.ink }}>{n.title}</Text>
                    <Badge label={n.status} />
                  </View>
                  <Muted>
                    {n.subject.name} · Sem {n.semester} · {n.pageCount} pages · {formatPrice(n.price)}
                    {n.adminPrice !== null ? ' (set by admin)' : ''}
                  </Muted>
                  {n.status === 'REJECTED' && n.rejectionReason && <Muted style={{ color: c.accentInk }}>Reason: {n.rejectionReason}</Muted>}
                </Pressable>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button title="Edit" variant="secondary" style={{ flex: 1, height: 40 }} onPress={() => router.push(`/seller-note/${n.id}`)} />
                  <Button title="Delete" variant="ghost" style={{ height: 40 }} onPress={() => confirmDelete(n)} />
                </View>
              </Card>
            ))
          ) : (
            <Empty title="No notes yet" text="Upload your first PDF and start earning." action={<Button title="Upload notes" onPress={() => router.push('/upload')} />} />
          ))}

        {tab === 'sales' &&
          (!user?.canViewSalesStats ? (
            <Alert tone="info">Sales stats aren&apos;t enabled for your account yet. An admin can turn them on.</Alert>
          ) : stats.isLoading ? (
            <Loader />
          ) : stats.data ? (
            <>
              <Card style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
                <View style={{ alignItems: 'center' }}>
                  <Text style={{ fontSize: 22, fontWeight: '800', color: c.ink }}>{stats.data.totalSales}</Text>
                  <Muted>Buyers</Muted>
                </View>
                <View style={{ alignItems: 'center' }}>
                  <Text style={{ fontSize: 22, fontWeight: '800', color: c.ink }}>{formatPrice(stats.data.totalRevenue)}</Text>
                  <Muted>Revenue</Muted>
                </View>
              </Card>
              {stats.data.notes.map((n) => (
                <Card key={n.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ flex: 1, fontWeight: '600', color: c.ink }}>{n.title}</Text>
                  <Text style={{ fontWeight: '800', color: c.primary }}>{n.salesCount} sold</Text>
                </Card>
              ))}
            </>
          ) : (
            <Alert>{errorMessage(stats.error)}</Alert>
          ))}

        {tab === 'history' &&
          (history.isLoading ? (
            <Loader />
          ) : history.data?.length ? (
            history.data.map((a) => (
              <View key={a.id} style={{ borderLeftWidth: 2, borderColor: c.primary, paddingLeft: 12, paddingVertical: 4 }}>
                <Text style={{ color: c.ink }}>{a.message}</Text>
                <Text style={{ fontSize: 11, color: c.inkSubtle }}>{formatDate(a.createdAt, true)}</Text>
              </View>
            ))
          ) : (
            <Empty title="No activity yet" />
          ))}
      </ScrollView>
    </SafeAreaView>
  );
}
