import { useInfiniteQuery } from '@tanstack/react-query';
import type { NoteCardDto, Paginated } from '@nootloop/shared';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NoteCard } from '../../src/components/NoteCard';
import { Picker } from '../../src/components/Picker';
import { Alert, Chip, Empty, H1, Input, Muted } from '../../src/components/ui';
import { api, errorMessage } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth';
import { useDepartments, useFeaturedSubjects, useSubjects, useUniversities } from '../../src/lib/queries';
import { useTheme } from '../../src/lib/theme';

/** Browse with cascading filters University -> Department -> Course, plus search. */
export default function Home() {
  const { c } = useTheme();
  const { user } = useAuth();
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  const [uni, setUni] = useState(user?.university?.id ?? '');
  const [dept, setDept] = useState('');
  const [subject, setSubject] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 350);
    return () => clearTimeout(t);
  }, [q]);

  const unis = useUniversities();
  const depts = useDepartments(uni || undefined);
  const subjects = useSubjects(dept || undefined);
  const featured = useFeaturedSubjects();

  const notes = useInfiniteQuery({
    queryKey: ['browse', debounced, uni, dept, subject],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      api<Paginated<NoteCardDto>>('/notes', { query: { q: debounced, universityId: uni, departmentId: dept, subjectId: subject, page: pageParam, pageSize: 10 } }),
    getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  });
  const items = notes.data?.pages.flatMap((p) => p.items) ?? [];

  const header = (
    <View style={{ gap: 14, paddingBottom: 8 }}>
      <View>
        <Text style={{ color: c.primary, fontWeight: '800' }}>NootLoop</Text>
        <H1>Find your notes</H1>
      </View>
      {user?.role === 'ADMIN' && <Alert tone="info">The admin panel is available on the NootLoop website.</Alert>}
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Input placeholder="Search by title or subject…" value={q} onChangeText={setQ} returnKeyType="search" />
        </View>
        <Chip label={showFilters ? 'Hide' : 'Filters'} active={showFilters || !!uni} onPress={() => setShowFilters((s) => !s)} />
      </View>
      {showFilters && (
        <View style={{ gap: 8 }}>
          <Picker
            placeholder="All universities"
            options={[{ id: '', label: 'All universities' }, ...(unis.data ?? []).map((u) => ({ id: u.id, label: u.name }))]}
            value={uni}
            onChange={(v) => (setUni(v as string), setDept(''), setSubject(''))}
          />
          <Picker
            placeholder="All departments"
            disabled={!uni}
            options={[{ id: '', label: 'All departments' }, ...(depts.data ?? []).map((d) => ({ id: d.id, label: d.name }))]}
            value={dept}
            onChange={(v) => (setDept(v as string), setSubject(''))}
          />
          <Picker
            placeholder="All courses"
            disabled={!dept}
            options={[{ id: '', label: 'All courses' }, ...(subjects.data ?? []).map((s) => ({ id: s.id, label: s.name }))]}
            value={subject}
            onChange={(v) => setSubject(v as string)}
          />
        </View>
      )}
      {!!featured.data?.length && !subject && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {featured.data.map((s) => (
            <Chip key={s.id} label={`${s.name} (${s.noteCount})`} onPress={() => (setUni(''), setDept(''), setSubject(s.id))} />
          ))}
        </ScrollView>
      )}
      {subject && <Chip label="Clear course filter ✕" active onPress={() => setSubject('')} />}
      {notes.error && <Alert>{errorMessage(notes.error)}</Alert>}
      {notes.data && <Muted>{notes.data.pages[0]?.total ?? 0} notes found</Muted>}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.canvas }} edges={['top']}>
      <FlatList
        data={items}
        keyExtractor={(n) => n.id}
        renderItem={({ item }) => <NoteCard note={item} />}
        ListHeaderComponent={header}
        contentContainerStyle={{ padding: 20, gap: 12 }}
        onEndReached={() => notes.hasNextPage && !notes.isFetchingNextPage && notes.fetchNextPage()}
        onEndReachedThreshold={0.4}
        refreshControl={<RefreshControl refreshing={notes.isRefetching} onRefresh={() => void notes.refetch()} />}
        ListEmptyComponent={
          notes.isLoading ? <ActivityIndicator color={c.primary} /> : <Empty title="No notes found" text="Try another search or filter." />
        }
        ListFooterComponent={notes.isFetchingNextPage ? <ActivityIndicator color={c.primary} /> : undefined}
      />
    </SafeAreaView>
  );
}
