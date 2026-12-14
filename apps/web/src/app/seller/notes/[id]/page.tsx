'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatPrice, updateNoteSchema, type SellerNoteDto } from '@noteloop/shared';
import { useParams } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { emptyNote, NoteForm, NoteFormValue, notePayload } from '@/components/NoteForm';
import { ProtectedViewer } from '@/components/ProtectedViewer';
import { Alert, Badge, Button, Card, EmptyState, PageHeader, PageLoader } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { FieldErrors, serverErrors, validate } from '@/lib/form';

export default function EditNotePage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const note = useQuery({ queryKey: ['seller', 'note', id], queryFn: () => api<SellerNoteDto>(`/seller/notes/${id}`) });
  const [value, setValue] = useState<NoteFormValue>(emptyNote());
  const [errors, setErrors] = useState<FieldErrors>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [showPdf, setShowPdf] = useState(false);

  useEffect(() => {
    const n = note.data;
    if (!n) return;
    setValue({
      title: n.title,
      description: n.description,
      universityId: n.university.id,
      departmentId: n.department.id,
      subjectId: n.subject.id,
      semester: String(n.semester),
      price: String(n.sellerPrice),
      previewPages: String(n.previewPages),
    });
  }, [note.data]);

  if (note.isLoading) return <PageLoader />;
  if (!note.data) return <EmptyState title="Note not found" action={<Button href="/seller/notes">Back</Button>} />;
  const n = note.data;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const v = validate(updateNoteSchema, notePayload(value));
    setErrors(v.errors);
    if (!v.data) return;
    setBusy(true);
    setMsg(null);
    try {
      const updated = await api<SellerNoteDto>(`/seller/notes/${id}`, { method: 'PATCH', body: v.data });
      qc.setQueryData(['seller', 'note', id], updated);
      void qc.invalidateQueries({ queryKey: ['seller', 'notes'] });
      setMsg({
        tone: 'success',
        text: updated.status === 'PENDING' && n.status !== 'PENDING' ? 'Saved. Your changes were sent to an admin for review.' : 'Saved.',
      });
    } catch (err) {
      setErrors(serverErrors(err));
      setMsg({ tone: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Edit note"
        subtitle={
          <span className="flex flex-wrap items-center gap-2">
            <Badge>{n.status}</Badge> {n.pageCount} pages · selling for {formatPrice(n.price)}
            {n.adminPrice !== null && ' (price set by admin)'}
          </span>
        }
        actions={
          <Button variant="secondary" onClick={() => setShowPdf((s) => !s)}>
            {showPdf ? 'Hide PDF' : 'View PDF'}
          </Button>
        }
      />
      {n.status === 'REJECTED' && n.rejectionReason && <Alert>Rejected: {n.rejectionReason}. Edit the note to send it for review again.</Alert>}
      {showPdf && <ProtectedViewer noteId={n.id} />}
      <Card>
        <form onSubmit={submit} className="space-y-5" noValidate>
          {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
          <NoteForm value={value} onChange={setValue} errors={errors} />
          <p className="text-xs text-ink-muted">Changing the title, description, subject or semester sends the note back for review. Price and preview changes apply immediately.</p>
          <Button type="submit" loading={busy}>
            Save changes
          </Button>
        </form>
      </Card>
    </div>
  );
}
