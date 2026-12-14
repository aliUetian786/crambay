import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MAX_DEVICES, type AdminUserDto, type Paginated, type Role } from '@nootloop/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert as RNAlert, Pressable, Text, View } from 'react-native';
import { AdminScreen, InfoRow, Pager, Segments, Sheet, SmallButton, Toggle, useDebounced } from '../../src/components/admin';
import { Alert, Badge, Button, Card, Chip, Empty, Field, formatDate, Input, Loader, Muted } from '../../src/components/ui';
import { api, errorMessage } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth';
import { useTheme } from '../../src/lib/theme';

const ROLES: { id: Role | ''; label: string }[] = [
  { id: '', label: 'All roles' },
  { id: 'SELLER', label: 'Sellers' },
  { id: 'BUYER', label: 'Buyers' },
  { id: 'ADMIN', label: 'Admins' },
];
const STATUSES: { id: '' | 'true' | 'false'; label: string }[] = [
  { id: '', label: 'Any status' },
  { id: 'false', label: 'Active' },
  { id: 'true', label: 'Blocked' },
];

const openOrders = (buyerId: string) => router.navigate({ pathname: '/admin-payments', params: { buyerId, q: '' } });

/** Sellers, buyers and admins: block, sales-stats access, role, devices, delete. */
export default function AdminUsers() {
  const { c, tone } = useTheme();
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const [role, setRole] = useState<Role | ''>('');
  const [blocked, setBlocked] = useState<'' | 'true' | 'false'>('');
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<AdminUserDto | null>(null);

  const list = useQuery({
    queryKey: ['admin', 'users', role, blocked, q, page],
    queryFn: () => api<Paginated<AdminUserDto>>('/admin/users', { query: { role, blocked, q, page } }),
    placeholderData: keepPreviousData,
  });
  const update = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) => api<AdminUserDto>(`/admin/users/${id}`, { method: 'PATCH', body }),
    onSuccess: (u) => {
      if (editing?.id === u.id) setEditing(u);
      void qc.invalidateQueries({ queryKey: ['admin'] });
    },
  });
  const resetDevices = useMutation({
    mutationFn: (id: string) => api<AdminUserDto>(`/admin/users/${id}/devices/reset`, { method: 'POST' }),
    onSuccess: (u) => {
      if (editing?.id === u.id) setEditing(u);
      void qc.invalidateQueries({ queryKey: ['admin'] });
    },
  });
  const del = useMutation({
    mutationFn: (id: string) => api(`/admin/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setEditing(null);
      void qc.invalidateQueries({ queryKey: ['admin'] });
    },
    onError: (e) => RNAlert.alert('Could not delete', errorMessage(e)),
  });
  const confirmDelete = (u: AdminUserDto) =>
    RNAlert.alert(
      'Delete user?',
      `${u.name} (${u.email}) will be logged out and can no longer sign in. Their notes are removed from the store. Payment records are kept for accounting.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete user', style: 'destructive', onPress: () => del.mutate(u.id) },
      ],
    );

  return (
    <AdminScreen title="Users" subtitle="Sellers, buyers and admins." refreshing={list.isRefetching} onRefresh={() => void list.refetch()}>
      <Input placeholder="Search name or email" value={search} onChangeText={(t) => (setSearch(t), setPage(1))} autoCapitalize="none" />
      <Segments value={role} options={ROLES} onChange={(r) => (setRole(r), setPage(1))} />
      <Segments value={blocked} options={STATUSES} onChange={(b) => (setBlocked(b), setPage(1))} />
      {update.error && <Alert>{errorMessage(update.error)}</Alert>}

      {list.isLoading ? (
        <Loader />
      ) : list.error ? (
        <Alert>{errorMessage(list.error)}</Alert>
      ) : list.data?.items.length ? (
        <>
          {list.data.items.map((u) => (
            <Card key={u.id} style={u.isBlocked ? { backgroundColor: tone('accent').bg, borderWidth: 0 } : undefined}>
              <Pressable onPress={() => setEditing(u)} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontWeight: '700', fontSize: 16, color: c.ink }}>{u.name}</Text>
                    <Muted style={{ fontSize: 12 }}>{u.email}</Muted>
                  </View>
                  {u.role ? <Badge label={u.role} /> : <Muted style={{ fontSize: 12 }}>Incomplete</Muted>}
                </View>
                {u.university && (
                  <Muted style={{ fontSize: 12 }}>
                    {u.university.name}
                    {u.department ? ` · ${u.department.name}` : ''}
                  </Muted>
                )}
                <Muted style={{ fontSize: 12 }}>
                  {u.role === 'SELLER' ? `${u.notesCount} notes · ` : u.role === 'BUYER' ? `${u.purchasesCount} orders · ` : ''}
                  {u.role !== 'ADMIN' ? `${u.activeDevices}/${MAX_DEVICES} devices · ` : ''}joined {formatDate(u.createdAt)}
                </Muted>
              </Pressable>
              <View style={{ borderTopWidth: 1, borderColor: c.line, marginTop: 4, paddingTop: 6, gap: 2 }}>
                {u.role === 'SELLER' && (
                  <ToggleRow
                    label="Can view sales stats"
                    value={u.canViewSalesStats}
                    disabled={update.isPending}
                    onChange={(v) => update.mutate({ id: u.id, body: { canViewSalesStats: v } })}
                  />
                )}
                <ToggleRow
                  label="Blocked"
                  value={u.isBlocked}
                  disabled={update.isPending || u.id === me?.id}
                  onChange={(v) => update.mutate({ id: u.id, body: { isBlocked: v } })}
                />
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <SmallButton title="Edit" onPress={() => setEditing(u)} />
                {u.role === 'BUYER' && <SmallButton title="Orders" onPress={() => openOrders(u.id)} />}
                {u.id !== me?.id && <SmallButton title="Delete" variant="danger" onPress={() => confirmDelete(u)} />}
              </View>
            </Card>
          ))}
          <Pager page={page} pageSize={list.data.pageSize} total={list.data.total} onChange={setPage} />
        </>
      ) : (
        <Empty title="No users found" />
      )}

      <EditUserSheet
        user={editing}
        isMe={editing?.id === me?.id}
        onClose={() => setEditing(null)}
        onSave={(body) => editing && update.mutate({ id: editing.id, body })}
        saving={update.isPending}
        onResetDevices={() => editing && resetDevices.mutate(editing.id)}
        resetting={resetDevices.isPending}
        resetError={resetDevices.error ? errorMessage(resetDevices.error) : null}
      />
    </AdminScreen>
  );
}

function ToggleRow({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Text style={{ color: c.ink, fontSize: 14 }}>{label}</Text>
      <Toggle value={value} onChange={onChange} disabled={disabled} />
    </View>
  );
}

function EditUserSheet({
  user,
  isMe,
  onClose,
  onSave,
  saving,
  onResetDevices,
  resetting,
  resetError,
}: {
  user: AdminUserDto | null;
  isMe: boolean;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => void;
  saving: boolean;
  onResetDevices: () => void;
  resetting: boolean;
  resetError: string | null;
}) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role | ''>('');
  const [lastId, setLastId] = useState<string | null>(null);
  if (user && user.id !== lastId) {
    setLastId(user.id);
    setName(user.name);
    setRole(user.role ?? '');
  }
  const confirmReset = () =>
    RNAlert.alert('Sign out everywhere?', 'For a lost or replaced phone: signs the user out on all devices and lifts the 24-hour wait for a new device.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reset devices', style: 'destructive', onPress: onResetDevices },
    ]);

  return (
    <Sheet
      open={!!user}
      onClose={onClose}
      title="Edit user"
      footer={
        <>
          <Button title="Close" variant="secondary" style={{ flex: 1 }} onPress={onClose} />
          <Button title="Save" style={{ flex: 1 }} loading={saving} onPress={() => onSave({ name, ...(role ? { role } : {}) })} />
        </>
      }
    >
      {user && (
        <>
          <Muted>{user.email}</Muted>
          <Field label="Name">
            <Input value={name} onChangeText={setName} />
          </Field>
          <Field label="Role" hint={isMe ? "You can't change your own role" : undefined}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['BUYER', 'SELLER', 'ADMIN'] as Role[]).map((r) => (
                <Chip key={r} label={r.charAt(0) + r.slice(1).toLowerCase()} active={role === r} onPress={isMe ? undefined : () => setRole(r)} />
              ))}
            </View>
          </Field>
          <Card style={{ gap: 6 }}>
            <InfoRow label="University" value={user.university?.name ?? '—'} />
            <InfoRow label="Department" value={user.department?.name ?? '—'} />
            <InfoRow label="Subjects" value={user.subjects.map((s) => s.name).join(', ') || '—'} />
            <InfoRow label="Sign-in" value={`${user.authProvider === 'GOOGLE' ? 'Google' : 'Email'} · ${user.emailVerified ? 'verified' : 'unverified'}`} />
          </Card>
          {user.role === 'BUYER' && (
            <Button
              title={`View orders & payments (${user.purchasesCount})`}
              variant="secondary"
              onPress={() => {
                onClose();
                openOrders(user.id);
              }}
            />
          )}
          {user.role !== 'ADMIN' && (
            <Card style={{ gap: 8 }}>
              <Muted>
                Signed in on {user.activeDevices} of {MAX_DEVICES} devices
              </Muted>
              <SmallButton title={resetting ? 'Resetting…' : 'Reset devices'} disabled={resetting} onPress={confirmReset} />
              {resetError && <Alert>{resetError}</Alert>}
            </Card>
          )}
        </>
      )}
    </Sheet>
  );
}
