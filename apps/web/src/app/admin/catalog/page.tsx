'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Alert, Button, Card, Input, PageHeader, Spinner } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { useDepartments, useSubjects, useUniversities } from '@/lib/queries';

interface Item {
  id: string;
  name: string;
  code?: string | null;
}

/** Manage the University -> Department -> Subject lists used across the app. */
export default function AdminCatalogPage() {
  const qc = useQueryClient();
  const [uniId, setUniId] = useState<string>('');
  const [deptId, setDeptId] = useState<string>('');
  const unis = useUniversities();
  const depts = useDepartments(uniId || undefined);
  const subjects = useSubjects(deptId || undefined);

  const m = useMutation({
    mutationFn: ({ method, path, body }: { method: 'POST' | 'PATCH' | 'DELETE'; path: string; body?: Record<string, unknown> }) => api(path, { method, body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['catalog'] }),
  });

  return (
    <div>
      <PageHeader title="Catalog" subtitle="Universities, departments and courses shown in sign-up forms and filters." />
      {m.error && (
        <div className="mb-4">
          <Alert>{errorMessage(m.error)}</Alert>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        <Column
          title="Universities"
          items={unis.data}
          loading={unis.isLoading}
          selected={uniId}
          onSelect={(id) => {
            setUniId(id);
            setDeptId('');
          }}
          onAdd={(name) => m.mutate({ method: 'POST', path: '/admin/universities', body: { name } })}
          onRename={(id, name) => m.mutate({ method: 'PATCH', path: `/admin/universities/${id}`, body: { name } })}
          onDelete={(id) => m.mutate({ method: 'DELETE', path: `/admin/universities/${id}` })}
        />
        <Column
          title="Departments"
          disabledText={!uniId ? 'Select a university' : undefined}
          items={depts.data}
          loading={depts.isLoading && !!uniId}
          selected={deptId}
          onSelect={setDeptId}
          onAdd={(name) => m.mutate({ method: 'POST', path: '/admin/departments', body: { name, universityId: uniId } })}
          onRename={(id, name) => m.mutate({ method: 'PATCH', path: `/admin/departments/${id}`, body: { name } })}
          onDelete={(id) => m.mutate({ method: 'DELETE', path: `/admin/departments/${id}` })}
        />
        <Column
          title="Subjects / courses"
          disabledText={!deptId ? 'Select a department' : undefined}
          items={subjects.data}
          loading={subjects.isLoading && !!deptId}
          onAdd={(name) => {
            const [n, code] = name.split('|').map((s) => s.trim());
            m.mutate({ method: 'POST', path: '/admin/subjects', body: { name: n, code: code || undefined, departmentId: deptId } });
          }}
          addHint="Tip: “Operating Systems | CS-330” adds a course code"
          onRename={(id, name) => {
            const [n, code] = name.split('|').map((s) => s.trim());
            m.mutate({ method: 'PATCH', path: `/admin/subjects/${id}`, body: { name: n, code: code || undefined } });
          }}
          onDelete={(id) => m.mutate({ method: 'DELETE', path: `/admin/subjects/${id}` })}
        />
      </div>
      <p className="mt-4 text-xs text-ink-muted">Items that are used by notes can&apos;t be deleted. Deleting a university also deletes its empty departments and subjects.</p>
    </div>
  );
}

function Column({
  title,
  items,
  loading,
  selected,
  onSelect,
  onAdd,
  onRename,
  onDelete,
  disabledText,
  addHint,
}: {
  title: string;
  items?: Item[];
  loading?: boolean;
  selected?: string;
  onSelect?: (id: string) => void;
  onAdd: (name: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  disabledText?: string;
  addHint?: string;
}) {
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  return (
    <Card className="flex flex-col p-0">
      <div className="border-b border-line px-4 py-3 font-semibold">{title}</div>
      {disabledText ? (
        <p className="px-4 py-8 text-center text-sm text-ink-subtle">{disabledText}</p>
      ) : (
        <>
          <ul className="max-h-[420px] flex-1 divide-y divide-line overflow-y-auto">
            {loading && (
              <li className="flex justify-center py-6">
                <Spinner />
              </li>
            )}
            {items?.map((it) => (
              <li
                key={it.id}
                className={clsx('group flex items-center gap-2 px-4 py-2 text-sm', onSelect && 'cursor-pointer hover:bg-subtle', selected === it.id && 'bg-primary-soft text-primary')}
                onClick={() => onSelect?.(it.id)}
              >
                {editing === it.id ? (
                  <form
                    className="flex flex-1 gap-1"
                    onClick={(e) => e.stopPropagation()}
                    onSubmit={(e) => {
                      e.preventDefault();
                      onRename(it.id, editName);
                      setEditing(null);
                    }}
                  >
                    <Input value={editName} onChange={(e) => setEditName(e.target.value)} className="py-1" autoFocus />
                    <Button size="sm" type="submit">
                      Save
                    </Button>
                  </form>
                ) : (
                  <>
                    <span className="flex-1">
                      {it.name}
                      {it.code && <span className="ml-2 text-xs text-ink-subtle">{it.code}</span>}
                    </span>
                    <button
                      className="rounded p-1 text-ink-subtle opacity-0 group-hover:opacity-100 hover:text-ink-muted"
                      aria-label="Rename"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditing(it.id);
                        setEditName(it.code ? `${it.name} | ${it.code}` : it.name);
                      }}
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    <button
                      className="rounded p-1 text-ink-subtle opacity-0 group-hover:opacity-100 hover:text-accent-ink"
                      aria-label="Delete"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (confirm(`Delete "${it.name}"?`)) onDelete(it.id);
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </>
                )}
              </li>
            ))}
            {!loading && !items?.length && <li className="px-4 py-6 text-center text-sm text-ink-subtle">Nothing yet</li>}
          </ul>
          <form
            className="border-t border-line p-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim().length < 2) return;
              onAdd(name.trim());
              setName('');
            }}
          >
            <div className="flex gap-2">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={`Add ${title.toLowerCase().split(' ')[0].replace(/s$/, '').replace(/ie$/, 'y')}`} />
              <Button type="submit" size="md" aria-label="Add">
                <Plus className="size-4" />
              </Button>
            </div>
            {addHint && <p className="mt-1.5 text-xs text-ink-subtle">{addHint}</p>}
          </form>
        </>
      )}
    </Card>
  );
}
