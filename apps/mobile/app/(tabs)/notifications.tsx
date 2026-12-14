import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NotificationDto, Paginated } from '@noteloop/shared';
import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Empty, formatDate, H1, Loader, Muted } from '../../src/components/ui';
import { api } from '../../src/lib/api';
import { useTheme } from '../../src/lib/theme';

/** Maps web links from notifications to mobile routes. */
function openLink(link: string | null) {
  if (!link) return;
  const view = link.match(/^\/notes\/([^/]+)\/view/);
  const note = link.match(/^\/notes\/([^/]+)$/);
  const adminNote = link.match(/^\/admin\/notes\/([^/?]+)/);
  const query = Object.fromEntries(new URLSearchParams(link.split('?')[1] ?? ''));
  if (adminNote) router.push(`/admin-note/${adminNote[1]}`);
  else if (link.startsWith('/admin/payments')) router.navigate({ pathname: '/admin-payments', params: { q: query.q ?? '', buyerId: query.buyerId ?? '' } });
  else if (link.startsWith('/admin/notes')) router.navigate({ pathname: '/admin-notes', params: query.status ? { status: query.status } : {} });
  else if (link.startsWith('/admin/users')) router.navigate('/admin-users');
  else if (link.startsWith('/admin/access')) router.navigate('/admin-access');
  else if (link.startsWith('/admin')) router.navigate('/admin');
  else if (view) router.push(`/viewer/${view[1]}`);
  else if (note) router.push(`/note/${note[1]}`);
  else if (link.startsWith('/purchases')) router.push('/purchases');
  else if (link.startsWith('/seller')) router.push('/seller');
}

export default function Notifications() {
  const { c } = useTheme();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<Paginated<NotificationDto> & { unread: number }>('/notifications', { query: { pageSize: 50 } }),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ['notifications'] });
  const readAll = useMutation({ mutationFn: () => api('/notifications/read-all', { method: 'POST' }), onSuccess: refresh });
  const readOne = useMutation({ mutationFn: (id: string) => api(`/notifications/${id}/read`, { method: 'POST' }), onSuccess: refresh });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 10 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <H1>Alerts</H1>
          {!!q.data?.unread && <Button title="Mark all read" variant="ghost" onPress={() => readAll.mutate()} />}
        </View>
        {q.isLoading ? (
          <Loader />
        ) : q.data?.items.length ? (
          q.data.items.map((n) => (
            <Pressable
              key={n.id}
              onPress={() => {
                if (!n.read) readOne.mutate(n.id);
                openLink(n.link);
              }}
              style={{
                backgroundColor: n.read ? c.surface : c.primarySoft,
                borderRadius: 14,
                padding: 14,
                gap: 2,
                borderWidth: 1,
                borderColor: c.line,
              }}
            >
              <Text style={{ fontWeight: '700', color: c.ink }}>{n.title}</Text>
              <Muted>{n.message}</Muted>
              <Text style={{ fontSize: 11, color: c.inkSubtle, marginTop: 4 }}>{formatDate(n.createdAt, true)}</Text>
            </Pressable>
          ))
        ) : (
          <Empty title="You're all caught up" text="Updates about your notes and purchases show up here." />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
