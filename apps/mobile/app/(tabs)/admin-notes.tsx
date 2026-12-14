import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatPrice, type AdminNoteDto, type NoteStatus, type Paginated } from '@noteloop/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { AdminScreen, Pager, Segments, SmallButton, useDebounced } from '../../src/components/admin';
import { RejectNoteSheet } from '../../src/components/adminSheets';
import { Alert, Badge, Card, Empty, formatDate, Input, Loader, Muted } from '../../src/components/ui';
import { api, errorMessage } from '../../src/lib/api';
import { useTheme } from '../../src/lib/theme';

type Tab = NoteStatus | 'ALL';
const TABS: { id: Tab; label: string }[] = [
  { id: 'PENDING', label: 'Pending' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'REJECTED', label: 'Rejected' },
  { id: 'ALL', label: 'All' },
];

/** Review uploads, set prices and feature the best notes. */
export default function AdminNotes() {
  const { c } = useTheme();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ status?: NoteStatus }>();
  const [status, setStatus] = useState<Tab>(params.status ?? 'ALL');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const [rejecting, setRejecting] = useState<AdminNoteDto | null>(null);

  useEffect(() => {
    if (params.status) {
      setStatus(params.status);
      setPage(1);
    }
  }, [params.status]);

  const list = useQuery({
    queryKey: ['admin', 'notes', status, page, q],
    queryFn: () => api<Paginated<AdminNoteDto>>('/admin/notes', { query: { status: status === 'ALL' ? undefined : status, page, q } }),
    placeholderData: keepPreviousData,
  });
  const approve = useMutation({
    mutationFn: (id: string) => api(`/admin/notes/${id}/approve`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin'] }),
  });

  return (
    <AdminScreen title="Notes" subtitle="Review uploads, set prices and feature the best notes." refreshing={list.isRefetching} onRefresh={() => void list.refetch()}>
      <Input placeholder="Search title, subject or seller email" value={search} onChangeText={(t) => (setSearch(t), setPage(1))} autoCapitalize="none" />
      <Segments value={status} options={TABS} onChange={(t) => (setStatus(t), setPage(1))} />
      {approve.error && <Alert>{errorMessage(approve.error)}</Alert>}

      {list.isLoading ? (
        <Loader />
      ) : list.error ? (
        <Alert>{errorMessage(list.error)}</Alert>
      ) : list.data?.items.length ? (
        <>
          {list.data.items.map((n) => (
            <Card key={n.id}>
              <Pressable onPress={() => router.push(`/admin-note/${n.id}`)} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                  <Text style={{ flex: 1, fontWeight: '700', fontSize: 16, color: c.ink }}>{n.title}</Text>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ fontWeight: '800', color: c.ink }}>{formatPrice(n.price)}</Text>
                    {n.adminPrice !== null && <Muted style={{ fontSize: 11 }}>seller: {formatPrice(n.sellerPrice)}</Muted>}
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Badge label={n.status} />
                  {n.isFeatured && <Badge label="FEATURED" />}
                </View>
                <Muted>
                  {n.subject.name} · {n.university.name} · Sem {n.semester} · {n.pageCount} pages
                </Muted>
                <Muted style={{ fontSize: 12 }}>
                  by {n.seller.name} ({n.seller.email}) · {formatDate(n.createdAt)} · {n.salesCount} sale{n.salesCount === 1 ? '' : 's'}
                </Muted>
              </Pressable>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                <SmallButton title="Open" onPress={() => router.push(`/admin-note/${n.id}`)} />
                {n.status !== 'APPROVED' && (
                  <SmallButton title={approve.isPending && approve.variables === n.id ? 'Approving…' : 'Approve'} variant="primary" disabled={approve.isPending} onPress={() => approve.mutate(n.id)} />
                )}
                {n.status !== 'REJECTED' && <SmallButton title="Reject" variant="danger" onPress={() => setRejecting(n)} />}
              </View>
            </Card>
          ))}
          <Pager page={page} pageSize={list.data.pageSize} total={list.data.total} onChange={setPage} />
        </>
      ) : (
        <Empty title="No notes here" />
      )}
      <RejectNoteSheet note={rejecting} onClose={() => setRejecting(null)} />
    </AdminScreen>
  );
}
