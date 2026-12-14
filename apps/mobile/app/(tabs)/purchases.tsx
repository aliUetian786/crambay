import { useQuery } from '@tanstack/react-query';
import { formatPrice, formatRemaining, type PurchaseDto } from '@noteloop/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Badge, Button, Card, Chip, Empty, formatDate, H1, Loader, Muted } from '../../src/components/ui';
import { api } from '../../src/lib/api';
import { useTheme } from '../../src/lib/theme';

const statusOf = (p: PurchaseDto) => (p.hasActiveAccess ? 'ACTIVE' : p.status === 'APPROVED' ? 'EXPIRED' : p.status);

export default function Purchases() {
  const { c } = useTheme();
  const [tab, setTab] = useState<'library' | 'history'>('library');
  const q = useQuery({ queryKey: ['purchases', 'mine'], queryFn: () => api<PurchaseDto[]>('/purchases/mine') });
  const all = q.data ?? [];
  const library = all.filter((p) => p.hasActiveAccess || p.status === 'PENDING');
  const list = tab === 'library' ? library : all;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}>
        <H1>My purchases</H1>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label={`My notes (${library.length})`} active={tab === 'library'} onPress={() => setTab('library')} />
          <Chip label={`History (${all.length})`} active={tab === 'history'} onPress={() => setTab('history')} />
        </View>
        {q.isLoading ? (
          <Loader />
        ) : list.length ? (
          list.map((p) => (
            <Card key={p.id}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ fontWeight: '700', fontSize: 16, flex: 1, color: c.ink }}>{p.note.title}</Text>
                <Badge label={statusOf(p)} />
              </View>
              <Muted>
                {p.note.subject.name} · {formatPrice(p.amount)} · Order {p.orderCode}
                {p.transactionId ? ` · Txn ${p.transactionId}` : ''}
              </Muted>
              {p.hasActiveAccess ? (
                <>
                  <Muted>
                    {formatRemaining(p.accessEnd)} · until {formatDate(p.accessEnd, true)}
                  </Muted>
                  <Button title="Read" onPress={() => router.push(`/viewer/${p.note.id}`)} />
                </>
              ) : p.status === 'PENDING' ? (
                <Muted>Waiting for an admin to verify your payment{p.confirmChannel === 'WHATSAPP' ? ' (confirmed on WhatsApp)' : ''}.</Muted>
              ) : p.rejectionReason ? (
                <Muted style={{ color: c.accentInk }}>Reason: {p.rejectionReason}</Muted>
              ) : (
                <Muted>Submitted {formatDate(p.createdAt)}</Muted>
              )}
            </Card>
          ))
        ) : (
          <Empty title="Nothing here yet" text="Notes you buy will appear here." action={<Button title="Browse notes" onPress={() => router.push('/home')} />} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
