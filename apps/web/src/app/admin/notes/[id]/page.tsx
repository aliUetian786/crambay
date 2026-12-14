'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminUpdateNoteSchema, formatPrice, MAX_PREVIEW_PAGES, type AdminNoteDto } from '@noteloop/shared';
import { ArrowLeft, Check, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { ProtectedViewer } from '@/components/ProtectedViewer';
import { RejectNoteModal } from '@/components/RejectNoteModal';
import { Alert, Badge, Button, Card, EmptyState, Field, formatDate, Input, Modal, PageLoader, Select, Textarea, Toggle } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { FieldErrors, serverErrors, validate } from '@/lib/form';

/** Admin can read every note in full, edit it, override its price, feature, approve/reject or delete. */
export default function AdminNoteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const note = useQuery({ queryKey: ['admin', 'note', id], queryFn: () => api<AdminNoteDto>(`/admin/notes/${id}`) });
  const [form, setForm] = useState({ title: '', description: '', semester: '', adminPrice: '', previewPages: '', isFeatured: false });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const n = note.data;
    if (n)
      setForm({
        title: n.title,
        description: n.description,
        semester: String(n.semester),
        adminPrice: n.adminPrice === null ? '' : String(n.adminPrice),
        previewPages: String(n.previewPages),
        isFeatured: n.isFeatured,
      });
  }, [note.data]);

  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });
  const save = useMutation({
    mutationFn: (body: unknown) => api<AdminNoteDto>(`/admin/notes/${id}`, { method: 'PATCH', body: body as Record<string, unknown> }),
    onSuccess: () => {
      setMsg({ tone: 'success', text: 'Saved' });
      void refresh();
    },
    onError: (e) => {
      setErrors(serverErrors(e));
      setMsg({ tone: 'error', text: errorMessage(e) });
    },
  });
  const approve = useMutation({ mutationFn: () => api(`/admin/notes/${id}/approve`, { method: 'POST' }), onSuccess: refresh });
  const del = useMutation({
    mutationFn: () => api(`/admin/notes/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void refresh();
      router.push('/admin/notes');
    },
  });

  if (note.isLoading) return <PageLoader />;
  if (!note.data) return <EmptyState title="Note not found" />;
  const n = note.data;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const payload = {
      title: form.title,
      description: form.description,
      semester: Number(form.semester),
      adminPrice: form.adminPrice === '' ? null : Number(form.adminPrice),
      previewPages: Number(form.previewPages),
      isFeatured: form.isFeatured,
    };
    const v = validate(adminUpdateNoteSchema, payload);
    setErrors(v.errors);
    setMsg(null);
    if (v.data) save.mutate(v.data);
  };

  return (
    <div className="space-y-6">
      <Link href="/admin/notes" className="inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft className="size-4" /> All notes
      </Link>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold">{n.title}</h1>
            <Badge>{n.status}</Badge>
          </div>
          <p className="text-sm text-ink-muted">
            {n.seller.name} ({n.seller.email}) · uploaded {formatDate(n.createdAt)} · {n.salesCount} sales · {formatPrice(n.revenue)} revenue
          </p>
          {n.rejectionReason && <p className="mt-1 text-sm text-accent-ink">Rejected: {n.rejectionReason}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {n.status !== 'APPROVED' && (
            <Button variant="success" loading={approve.isPending} onClick={() => approve.mutate()}>
              <Check className="size-4" /> Approve
            </Button>
          )}
          {n.status !== 'REJECTED' && (
            <Button variant="danger" onClick={() => setRejecting(true)}>
              <X className="size-4" /> Reject
            </Button>
          )}
          <Button variant="ghost" onClick={() => setDeleting(true)}>
            <Trash2 className="size-4 text-accent-ink" /> Delete
          </Button>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div>
          <h2 className="mb-3 font-semibold">Full document</h2>
          <ProtectedViewer noteId={n.id} />
        </div>
        <Card className="h-fit xl:sticky xl:top-24">
          <h2 className="mb-4 font-semibold">Edit note</h2>
          <form onSubmit={submit} className="space-y-4" noValidate>
            {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
            <Field label="Title" error={errors.title}>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
            <Field label="Description" error={errors.description}>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Semester" error={errors.semester}>
                <Input type="number" min={1} value={form.semester} onChange={(e) => setForm({ ...form, semester: e.target.value })} />
              </Field>
              <Field label="Preview pages" error={errors.previewPages}>
                <Select value={form.previewPages} onChange={(e) => setForm({ ...form, previewPages: e.target.value })}>
                  {Array.from({ length: Math.min(MAX_PREVIEW_PAGES, n.pageCount - 1) }, (_, i) => (
                    <option key={i + 1} value={i + 1}>
                      {i + 1}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Price override (PKR)" error={errors.adminPrice} hint={`Seller asked ${formatPrice(n.sellerPrice)}. Leave empty to use the seller's price.`}>
              <Input type="number" min={1} value={form.adminPrice} onChange={(e) => setForm({ ...form, adminPrice: e.target.value })} placeholder={String(n.sellerPrice)} />
            </Field>
            <div className="flex items-center justify-between rounded-xl bg-subtle px-3 py-2.5">
              <span className="text-sm font-medium">Featured on home page</span>
              <Toggle checked={form.isFeatured} onChange={(v) => setForm({ ...form, isFeatured: v })} label="Featured" />
            </div>
            <Button type="submit" className="w-full" loading={save.isPending}>
              Save changes
            </Button>
          </form>
        </Card>
      </div>

      <RejectNoteModal note={rejecting ? n : null} onClose={() => setRejecting(false)} />
      <Modal
        open={deleting}
        onClose={() => setDeleting(false)}
        title="Delete note?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleting(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={del.isPending} onClick={() => del.mutate()}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">The note will be hidden from everyone. Buyers with active access keep it until their access ends.</p>
        {del.error && <Alert>{errorMessage(del.error)}</Alert>}
      </Modal>
    </div>
  );
}
