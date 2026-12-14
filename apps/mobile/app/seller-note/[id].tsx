import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatPrice, updateNoteSchema, type SellerNoteDto } from '@noteloop/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { emptyNoteValue, NoteFields, notePayload, NoteValue } from '../../src/components/NoteFields';
import { Alert, Badge, Button, H1, Loader, Muted, Screen } from '../../src/components/ui';
import { api, errorMessage } from '../../src/lib/api';
import { FieldErrors, serverErrors, validate } from '../../src/lib/queries';

export default function EditSellerNote() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['seller', 'note', id], queryFn: () => api<SellerNoteDto>(`/seller/notes/${id}`) });
  const [value, setValue] = useState<NoteValue>(emptyNoteValue());
  const [errors, setErrors] = useState<FieldErrors>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const n = q.data;
    if (n)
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
  }, [q.data]);

  if (q.isLoading) return <Loader />;
  if (!q.data) return <Screen><Alert>{errorMessage(q.error)}</Alert></Screen>;
  const n = q.data;

  const save = async () => {
    const v = validate(updateNoteSchema, notePayload(value));
    setErrors(v.errors);
    if (!v.data) return;
    setBusy(true);
    setMsg(null);
    try {
      const updated = await api<SellerNoteDto>(`/seller/notes/${id}`, { method: 'PATCH', body: v.data });
      qc.setQueryData(['seller', 'note', id], updated);
      void qc.invalidateQueries({ queryKey: ['seller', 'notes'] });
      setMsg({ tone: 'success', text: updated.status === 'PENDING' && n.status !== 'PENDING' ? 'Saved and sent for review again.' : 'Saved.' });
    } catch (e) {
      setErrors(serverErrors(e));
      setMsg({ tone: 'error', text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Badge label={n.status} />
      <H1>{n.title}</H1>
      <Muted>
        {n.pageCount} pages · selling for {formatPrice(n.price)}
        {n.adminPrice !== null ? ' (price set by admin)' : ''}
      </Muted>
      {n.status === 'REJECTED' && n.rejectionReason && <Alert>Rejected: {n.rejectionReason}</Alert>}
      <Button title="View PDF" variant="secondary" onPress={() => router.push(`/viewer/${n.id}`)} />
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <NoteFields value={value} onChange={setValue} errors={errors} />
      <Muted>Changing the title, description, subject or semester sends the note back for review.</Muted>
      <Button title="Save changes" onPress={save} loading={busy} />
    </Screen>
  );
}
