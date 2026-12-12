import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Alert as RNAlert, Pressable, Text, View } from 'react-native';
import { AdminScreen, SmallButton } from '../../src/components/admin';
import { Alert, Card, Input, Muted } from '../../src/components/ui';
import { api, errorMessage } from '../../src/lib/api';
import { useDepartments, useSubjects, useUniversities } from '../../src/lib/queries';
import { useTheme } from '../../src/lib/theme';

interface Item {
  id: string;
  name: string;
  code?: string | null;
}
type Level = 'uni' | 'dept' | 'subject';

/** Manage the University -> Department -> Subject lists used in sign-up forms and filters. Tap a row to drill down. */
export default function AdminCatalog() {
  const qc = useQueryClient();
  const [uni, setUni] = useState<Item | null>(null);
  const [dept, setDept] = useState<Item | null>(null);
  const unis = useUniversities();
  const depts = useDepartments(uni?.id);
  const subjects = useSubjects(dept?.id);

  const m = useMutation({
    mutationFn: ({ method, path, body }: { method: 'POST' | 'PATCH' | 'DELETE'; path: string; body?: Record<string, unknown> }) => api(path, { method, body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
  });

  const level: Level = dept ? 'subject' : uni ? 'dept' : 'uni';
  const cfg = {
    uni: { title: 'Universities', items: unis.data, loading: unis.isLoading, base: '/admin/universities', addLabel: 'Add university' },
    dept: { title: `Departments · ${uni?.name}`, items: depts.data, loading: depts.isLoading, base: '/admin/departments', addLabel: 'Add department' },
    subject: { title: `Subjects · ${dept?.name}`, items: subjects.data, loading: subjects.isLoading, base: '/admin/subjects', addLabel: 'Add subject' },
  }[level];

  // "Operating Systems | CS-330" sets a course code for subjects.
  const parse = (name: string) => {
    if (level !== 'subject') return { name };
    const [n, code] = name.split('|').map((s) => s.trim());
    return { name: n, code: code || undefined };
  };
  const add = (name: string) =>
    m.mutate({
      method: 'POST',
      path: cfg.base,
      body: { ...parse(name), ...(level === 'dept' ? { universityId: uni!.id } : level === 'subject' ? { departmentId: dept!.id } : {}) },
    });
  const rename = (id: string, name: string) => m.mutate({ method: 'PATCH', path: `${cfg.base}/${id}`, body: parse(name) });
  const remove = (it: Item) =>
    RNAlert.alert(`Delete "${it.name}"?`, "Items used by notes can't be deleted.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => m.mutate({ method: 'DELETE', path: `${cfg.base}/${it.id}` }) },
    ]);
  const open = level === 'uni' ? (it: Item) => setUni(it) : level === 'dept' ? (it: Item) => setDept(it) : undefined;

  return (
    <AdminScreen
      title="Catalog"
      subtitle="Universities, departments and courses shown in sign-up forms and filters."
      refreshing={false}
      onRefresh={() => void qc.invalidateQueries({ queryKey: ['catalog'] })}
    >
      {/* Breadcrumb */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
        <Crumb label="Universities" active={level === 'uni'} onPress={() => (setUni(null), setDept(null))} />
        {uni && <Crumb label={uni.name} active={level === 'dept'} onPress={() => setDept(null)} />}
        {dept && <Crumb label={dept.name} active />}
      </View>
      {m.error && <Alert>{errorMessage(m.error)}</Alert>}

      <ItemList key={level} title={cfg.title} items={cfg.items} loading={cfg.loading} onOpen={open} onRename={rename} onDelete={remove} />
      <AddRow
        key={`add-${level}`}
        placeholder={cfg.addLabel}
        hint={level === 'subject' ? 'Tip: "Operating Systems | CS-330" adds a course code' : undefined}
        busy={m.isPending}
        onAdd={add}
      />
      <Muted style={{ fontSize: 12 }}>Items that are used by notes can&apos;t be deleted. Deleting a university also deletes its empty departments and subjects.</Muted>
    </AdminScreen>
  );
}

function Crumb({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress || active} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Text style={{ color: active ? c.ink : c.primary, fontWeight: active ? '700' : '600' }} numberOfLines={1}>
        {label}
      </Text>
      {!active && <Ionicons name="chevron-forward" size={14} color={c.inkSubtle} />}
    </Pressable>
  );
}

function ItemList({
  title,
  items,
  loading,
  onOpen,
  onRename,
  onDelete,
}: {
  title: string;
  items?: Item[];
  loading: boolean;
  onOpen?: (it: Item) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (it: Item) => void;
}) {
  const { c } = useTheme();
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  return (
    <Card style={{ padding: 0, gap: 0 }}>
      <Text style={{ padding: 14, fontWeight: '700', color: c.ink, borderBottomWidth: 1, borderColor: c.line }} numberOfLines={1}>
        {title}
      </Text>
      {loading && <ActivityIndicator color={c.primary} style={{ padding: 20 }} />}
      {!loading && !items?.length && <Muted style={{ padding: 20, textAlign: 'center' }}>Nothing yet</Muted>}
      {items?.map((it, i) => (
        <View key={it.id} style={{ borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
          {editing === it.id ? (
            <View style={{ flexDirection: 'row', gap: 8, padding: 10, alignItems: 'center' }}>
              <Input value={editName} onChangeText={setEditName} autoFocus style={{ flex: 1, paddingVertical: 8 }} />
              <SmallButton
                title="Save"
                variant="primary"
                onPress={() => {
                  if (editName.trim().length >= 2) onRename(it.id, editName.trim());
                  setEditing(null);
                }}
              />
              <SmallButton title="Cancel" onPress={() => setEditing(null)} />
            </View>
          ) : (
            <Pressable
              onPress={onOpen ? () => onOpen(it) : undefined}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 14, paddingRight: 6, paddingVertical: 6, backgroundColor: pressed && onOpen ? c.subtle : 'transparent' })}
            >
              <Text style={{ flex: 1, color: c.ink, fontSize: 15 }}>
                {it.name}
                {it.code ? <Text style={{ color: c.inkSubtle, fontSize: 12 }}>{`  ${it.code}`}</Text> : null}
              </Text>
              <IconBtn
                name="pencil"
                label="Rename"
                onPress={() => {
                  setEditing(it.id);
                  setEditName(it.code ? `${it.name} | ${it.code}` : it.name);
                }}
              />
              <IconBtn name="trash-outline" label="Delete" onPress={() => onDelete(it)} />
              {onOpen && <Ionicons name="chevron-forward" size={18} color={c.inkSubtle} />}
            </Pressable>
          )}
        </View>
      ))}
    </Card>
  );
}

function IconBtn({ name, label, onPress }: { name: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityLabel={label} style={{ padding: 8 }}>
      <Ionicons name={name} size={17} color={c.inkMuted} />
    </Pressable>
  );
}

function AddRow({ placeholder, hint, busy, onAdd }: { placeholder: string; hint?: string; busy: boolean; onAdd: (name: string) => void }) {
  const [name, setName] = useState('');
  const submit = () => {
    if (name.trim().length < 2) return;
    onAdd(name.trim());
    setName('');
  };
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        <Input value={name} onChangeText={setName} placeholder={placeholder} style={{ flex: 1 }} onSubmitEditing={submit} returnKeyType="done" />
        <SmallButton title="Add" variant="primary" disabled={busy || name.trim().length < 2} onPress={submit} />
      </View>
      {hint && <Muted style={{ fontSize: 12 }}>{hint}</Muted>}
    </View>
  );
}
