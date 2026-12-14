'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MAX_DEVICES, type AdminUserDto, type Paginated, type Role } from '@noteloop/shared';
import { Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Alert, Badge, Button, Card, EmptyState, Field, formatDate, Input, Modal, PageHeader, PageLoader, Pagination, Select, Toggle } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';

export default function AdminUsersPage() {
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const [role, setRole] = useState<Role | ''>('');
  const [blocked, setBlocked] = useState<'' | 'true' | 'false'>('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<AdminUserDto | null>(null);
  const [deleting, setDeleting] = useState<AdminUserDto | null>(null);

  const list = useQuery({
    queryKey: ['admin', 'users', role, blocked, search, page],
    queryFn: () => api<Paginated<AdminUserDto>>('/admin/users', { query: { role, blocked, q: search, page } }),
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
      setDeleting(null);
      void qc.invalidateQueries({ queryKey: ['admin'] });
    },
  });

  return (
    <div>
      <PageHeader title="Users" subtitle="Sellers, buyers and admins." />
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_180px_180px]">
        <Input placeholder="Search name or email" value={search} onChange={(e) => (setSearch(e.target.value), setPage(1))} />
        <Select value={role} onChange={(e) => (setRole(e.target.value as Role | ''), setPage(1))}>
          <option value="">All roles</option>
          <option value="SELLER">Sellers</option>
          <option value="BUYER">Buyers</option>
          <option value="ADMIN">Admins</option>
        </Select>
        <Select value={blocked} onChange={(e) => (setBlocked(e.target.value as '' | 'true' | 'false'), setPage(1))}>
          <option value="">Any status</option>
          <option value="false">Active</option>
          <option value="true">Blocked</option>
        </Select>
      </div>
      {update.error && <div className="mb-3"><Alert>{errorMessage(update.error)}</Alert></div>}

      {list.isLoading ? (
        <PageLoader />
      ) : list.data?.items.length ? (
        <>
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-xs text-ink-muted uppercase">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">University</th>
                  <th className="px-4 py-3">Activity</th>
                  <th className="px-4 py-3">Sales stats</th>
                  <th className="px-4 py-3">Blocked</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.data.items.map((u) => (
                  <tr key={u.id} className={u.isBlocked ? 'bg-accent-soft/40' : undefined}>
                    <td className="px-4 py-3">
                      <button className="text-left" onClick={() => setEditing(u)}>
                        <p className="font-medium hover:text-primary">{u.name}</p>
                        <p className="text-xs text-ink-muted">{u.email}</p>
                      </button>
                    </td>
                    <td className="px-4 py-3">{u.role ? <Badge>{u.role}</Badge> : <span className="text-xs text-ink-subtle">Incomplete</span>}</td>
                    <td className="px-4 py-3 text-xs">
                      <p>{u.university?.name ?? '—'}</p>
                      <p className="text-ink-muted">{u.department?.name}</p>
                    </td>
                    <td className="px-4 py-3 text-xs whitespace-nowrap text-ink-muted">
                      {u.role === 'SELLER' ? (
                        `${u.notesCount} notes`
                      ) : u.role === 'BUYER' ? (
                        <Link href={`/admin/payments?buyerId=${u.id}`} className="text-primary hover:underline">
                          {u.purchasesCount} orders
                        </Link>
                      ) : (
                        '—'
                      )}
                      {u.role !== 'ADMIN' && (
                        <p>
                          {u.activeDevices}/{MAX_DEVICES} devices
                        </p>
                      )}
                      <p className="text-ink-subtle">joined {formatDate(u.createdAt)}</p>
                    </td>
                    <td className="px-4 py-3">
                      {u.role === 'SELLER' ? (
                        <Toggle
                          checked={u.canViewSalesStats}
                          label="Can view sales stats"
                          disabled={update.isPending}
                          onChange={(v) => update.mutate({ id: u.id, body: { canViewSalesStats: v } })}
                        />
                      ) : (
                        <span className="text-xs text-ink-subtle">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Toggle
                        checked={u.isBlocked}
                        label="Blocked"
                        disabled={update.isPending || u.id === me?.id}
                        onChange={(v) => update.mutate({ id: u.id, body: { isBlocked: v } })}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      {u.id !== me?.id && (
                        <button onClick={() => setDeleting(u)} className="rounded-lg p-1.5 text-ink-subtle hover:bg-accent-soft hover:text-accent-ink" aria-label="Delete user">
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Pagination page={page} pageSize={list.data.pageSize} total={list.data.total} onChange={setPage} />
        </>
      ) : (
        <EmptyState title="No users found" />
      )}

      <EditUserModal
        user={editing}
        onClose={() => setEditing(null)}
        onSave={(body) => editing && update.mutate({ id: editing.id, body })}
        saving={update.isPending}
        isMe={editing?.id === me?.id}
        onResetDevices={() => editing && resetDevices.mutate(editing.id)}
        resetting={resetDevices.isPending}
        resetError={resetDevices.error ? errorMessage(resetDevices.error) : null}
      />

      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete user?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={del.isPending} onClick={() => deleting && del.mutate(deleting.id)}>
              Delete user
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          {deleting?.name} ({deleting?.email}) will be logged out and can no longer sign in. Their notes are removed from the store. Payment records are kept for
          accounting.
        </p>
        {del.error && <Alert>{errorMessage(del.error)}</Alert>}
      </Modal>
    </div>
  );
}

function EditUserModal({
  user,
  onClose,
  onSave,
  saving,
  isMe,
  onResetDevices,
  resetting,
  resetError,
}: {
  user: AdminUserDto | null;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => void;
  saving: boolean;
  isMe: boolean;
  onResetDevices: () => void;
  resetting: boolean;
  resetError: string | null;
}) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role | ''>('');
  const [lastId, setLastId] = useState<string | null>(null);
  if (user && user.id !== lastId) {
    setLastId(user.id);
    setName(user.name);
    setRole(user.role ?? '');
  }
  return (
    <Modal
      open={!!user}
      onClose={onClose}
      title="Edit user"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          <Button loading={saving} onClick={() => onSave({ name, ...(role ? { role } : {}) })}>
            Save
          </Button>
        </>
      }
    >
      {user && (
        <>
          <p className="text-sm text-ink-muted">{user.email}</p>
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Role" hint={isMe ? "You can't change your own role" : undefined}>
            <Select value={role} disabled={isMe} onChange={(e) => setRole(e.target.value as Role)}>
              <option value="" disabled>
                Not set
              </option>
              <option value="BUYER">Buyer</option>
              <option value="SELLER">Seller</option>
              <option value="ADMIN">Admin</option>
            </Select>
          </Field>
          <div className="rounded-xl bg-subtle p-3 text-sm">
            <p>
              <span className="text-ink-muted">University:</span> {user.university?.name ?? '—'}
            </p>
            <p>
              <span className="text-ink-muted">Department:</span> {user.department?.name ?? '—'}
            </p>
            <p>
              <span className="text-ink-muted">Subjects:</span> {user.subjects.map((s) => s.name).join(', ') || '—'}
            </p>
            <p>
              <span className="text-ink-muted">Sign-in:</span> {user.authProvider === 'GOOGLE' ? 'Google' : 'Email'} · {user.emailVerified ? 'verified' : 'unverified'}
            </p>
          </div>
          {user.role === 'BUYER' && (
            <Button href={`/admin/payments?buyerId=${user.id}`} variant="secondary" className="w-full">
              View this buyer&apos;s orders &amp; payments ({user.purchasesCount})
            </Button>
          )}
          {user.role !== 'ADMIN' && (
            <div className="space-y-2 rounded-xl border border-line p-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span>
                  Signed in on <strong>{user.activeDevices}</strong> of {MAX_DEVICES} devices
                </span>
                {confirmReset ? (
                  <span className="flex gap-1">
                    <Button size="sm" variant="secondary" onClick={() => setConfirmReset(false)}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      loading={resetting}
                      onClick={() => {
                        onResetDevices();
                        setConfirmReset(false);
                      }}
                    >
                      Sign out everywhere
                    </Button>
                  </span>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => setConfirmReset(true)}>
                    Reset devices
                  </Button>
                )}
              </div>
              <p className="text-xs text-ink-muted">For a lost or replaced phone: signs the user out on all devices and lifts the 24-hour wait for a new device.</p>
              {resetError && <Alert>{resetError}</Alert>}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
