import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatRemaining, type AdminPurchaseDto, type Paginated } from '@noteloop/shared';
import { useState } from 'react';
import { Alert as RNAlert, Text, View } from 'react-native';
import { AdminScreen, Pager, Segments, SmallButton, useDebounced } from '../../src/components/admin';
import { GrantSheet } from '../../src/components/adminSheets';
import { Alert, Badge, Card, Empty, formatDate, Input, Loader, Muted } from '../../src/components/ui';
import { api, errorMessage } from '../../src/lib/api';
import { useTheme } from '../../src/lib/theme';

type Filter = 'active' | 'expired' | 'revoked';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'active', label: 'Active' },
  { id: 'expired', label: 'Expired' },
  { id: 'revoked', label: 'Revoked' },
];

/** See who can read what and for how long; extend or revoke any buyer's access. */
export default function AdminAccess() {
  const { c, tone } = useTheme();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('active');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const [extending, setExtending] = useState<AdminPurchaseDto | null>(null);

  const query = filter === 'revoked' ? { status: 'REVOKED' } : { access: filter };
  const list = useQuery({
    queryKey: ['admin', 'access', filter, page, q],
    queryFn: () => api<Paginated<AdminPurchaseDto>>('/admin/purchases', { query: { ...query, page, q } }),
    placeholderData: keepPreviousData,
  });
  const revoke = useMutation({
    mutationFn: (id: string) => api(`/admin/purchases/${id}/revoke`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
    onError: (e) => RNAlert.alert('Could not revoke', errorMessage(e)),
  });
  const confirmRevoke = (p: AdminPurchaseDto) =>
    RNAlert.alert('Revoke access?', `${p.buyer.name} will immediately lose access to "${p.note.title}".`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Revoke now', style: 'destructive', onPress: () => revoke.mutate(p.id) },
    ]);

  return (
    <AdminScreen title="Access control" subtitle="See who can read what, and for how long." refreshing={list.isRefetching} onRefresh={() => void list.refetch()}>
      <Input placeholder="Search buyer or note" value={search} onChangeText={(t) => (setSearch(t), setPage(1))} autoCapitalize="none" />
      <Segments value={filter} options={FILTERS} onChange={(f) => (setFilter(f), setPage(1))} />

      {list.isLoading ? (
        <Loader />
      ) : list.error ? (
        <Alert>{errorMessage(list.error)}</Alert>
      ) : list.data?.items.length ? (
        <>
          {list.data.items.map((p) => {
            const t = tone('primary');
            return (
              <Card key={p.id}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '700', color: c.ink }}>{p.buyer.name}</Text>
                    <Muted style={{ fontSize: 12 }}>{p.buyer.email}</Muted>
                  </View>
                  {p.hasActiveAccess ? (
                    <View style={{ backgroundColor: t.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                      <Text style={{ color: t.fg, fontSize: 12, fontWeight: '700' }}>{formatRemaining(p.accessEnd)}</Text>
                    </View>
                  ) : (
                    <Badge label={p.status === 'REVOKED' ? 'REVOKED' : 'EXPIRED'} />
                  )}
                </View>
                <Text style={{ color: c.ink }}>{p.note.title}</Text>
                <Muted style={{ fontSize: 12 }}>
                  {formatDate(p.accessStart)} → {formatDate(p.accessEnd, true)}
                </Muted>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <SmallButton title="Extend" onPress={() => setExtending(p)} />
                  {p.status === 'APPROVED' && p.hasActiveAccess && (
                    <SmallButton title="Revoke" variant="danger" disabled={revoke.isPending && revoke.variables === p.id} onPress={() => confirmRevoke(p)} />
                  )}
                </View>
              </Card>
            );
          })}
          <Pager page={page} pageSize={list.data.pageSize} total={list.data.total} onChange={setPage} />
        </>
      ) : (
        <Empty title={`No ${filter} accesses`} />
      )}

      <GrantSheet
        mode="extend"
        purchase={extending}
        onClose={() => setExtending(null)}
        onDone={() => {
          setExtending(null);
          void qc.invalidateQueries({ queryKey: ['admin'] });
        }}
      />
    </AdminScreen>
  );
}
