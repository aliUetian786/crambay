import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { adminUpdateNoteSchema, formatPrice, MAX_PREVIEW_PAGES, type AdminNoteDto } from '@noteloop/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert as RNAlert, ScrollView, Text, View } from 'react-native';
import { Toggle } from '../../src/components/admin';
import { RejectNoteSheet } from '../../src/components/adminSheets';
import { Alert, Badge, Button, Card, Chip, Empty, Field, formatDate, H2, Input, Loader, Muted } from '../../src/components/ui';
import { api, errorMessage } from '../../src/lib/api';
import { FieldErrors, serverErrors, validate } from '../../src/lib/queries';
import { useTheme } from '../../src/lib/theme';

/** Admin can read every note in full, edit it, override its price, feature, approve/reject or delete. */
export default function AdminNoteDetail() {
  const { c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const note = useQuery({ queryKey: ['admin', 'note', id], queryFn: () => api<AdminNoteDto>(`/admin/notes/${id}`) });
  const [form, setForm] = useState({ title: '', description: '', semester: '', adminPrice: '', previewPages: 1, isFeatured: false });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [rejecting, setRejecting] = useState(false);

  useEffect(() => {
    const n = note.data;
    if (n)
      setForm({
        title: n.title,
        description: n.description,
        semester: String(n.semester),
        adminPrice: n.adminPrice === null ? '' : String(n.adminPrice),
        previewPages: n.previewPages,
        isFeatured: n.isFeatured,
      });
  }, [note.data]);

  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });
  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api<AdminNoteDto>(`/admin/notes/${id}`, { method: 'PATCH', body }),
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
      router.back();
    },
    onError: (e) => RNAlert.alert('Could not delete', errorMessage(e)),
  });

  if (note.isLoading) return <Loader />;
  if (!note.data) return <Empty title="Note not found" text={note.error ? errorMessage(note.error) : undefined} />;
  const n = note.data;

  const submit = () => {
    const payload = {
      title: form.title,
      description: form.description,
      semester: Number(form.semester),
      adminPrice: form.adminPrice === '' ? null : Number(form.adminPrice),
      previewPages: form.previewPages,
      isFeatured: form.isFeatured,
    };
    const v = validate(adminUpdateNoteSchema, payload);
    setErrors(v.errors);
    setMsg(null);
    if (v.data) save.mutate(v.data as Record<string, unknown>);
  };

  const confirmDelete = () =>
    RNAlert.alert('Delete note?', 'The note will be hidden from everyone. Buyers with active access keep it until their access ends.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => del.mutate() },
    ]);

  const previewOptions = Array.from({ length: Math.max(1, Math.min(MAX_PREVIEW_PAGES, n.pageCount - 1)) }, (_, i) => i + 1);

  return (
    <ScrollView style={{ backgroundColor: c.canvas }} contentContainerStyle={{ padding: 20, paddingBottom: 48, gap: 14 }} keyboardShouldPersistTaps="handled">
      <View style={{ gap: 6 }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: c.ink }}>{n.title}</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Badge label={n.status} />
          {n.isFeatured && <Badge label="FEATURED" />}
        </View>
        <Muted>
          {n.seller.name} ({n.seller.email}) · uploaded {formatDate(n.createdAt)} · {n.salesCount} sales · {formatPrice(n.revenue)} revenue
        </Muted>
        {n.rejectionReason && <Text style={{ color: c.accentInk }}>Rejected: {n.rejectionReason}</Text>}
      </View>

      <Button title={`Read full document (${n.pageCount} pages)`} variant="secondary" onPress={() => router.push(`/viewer/${n.id}`)} />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {n.status !== 'APPROVED' && <Button title="Approve" variant="success" style={{ flex: 1 }} loading={approve.isPending} onPress={() => approve.mutate()} />}
        {n.status !== 'REJECTED' && <Button title="Reject" variant="danger" style={{ flex: 1 }} onPress={() => setRejecting(true)} />}
      </View>
      {approve.error && <Alert>{errorMessage(approve.error)}</Alert>}

      <Card style={{ gap: 14 }}>
        <H2>Edit note</H2>
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <Field label="Title" error={errors.title}>
          <Input value={form.title} onChangeText={(t) => setForm({ ...form, title: t })} />
        </Field>
        <Field label="Description" error={errors.description}>
          <Input multiline value={form.description} onChangeText={(t) => setForm({ ...form, description: t })} />
        </Field>
        <Field label="Semester" error={errors.semester}>
          <Input keyboardType="number-pad" value={form.semester} onChangeText={(t) => setForm({ ...form, semester: t.replace(/\D/g, '') })} />
        </Field>
        <Field label="Free preview pages" error={errors.previewPages}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {previewOptions.map((p) => (
              <Chip key={p} label={String(p)} active={form.previewPages === p} onPress={() => setForm({ ...form, previewPages: p })} />
            ))}
          </View>
        </Field>
        <Field label="Price override (PKR)" error={errors.adminPrice} hint={`Seller asked ${formatPrice(n.sellerPrice)}. Leave empty to use the seller's price.`}>
          <Input keyboardType="number-pad" value={form.adminPrice} placeholder={String(n.sellerPrice)} onChangeText={(t) => setForm({ ...form, adminPrice: t.replace(/\D/g, '') })} />
        </Field>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: c.subtle, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
          <Text style={{ color: c.ink, fontWeight: '600' }}>Featured on home page</Text>
          <Toggle value={form.isFeatured} onChange={(v) => setForm({ ...form, isFeatured: v })} />
        </View>
        <Button title="Save changes" loading={save.isPending} onPress={submit} />
      </Card>

      <Button title="Delete note" variant="ghost" loading={del.isPending} onPress={confirmDelete} />
      <RejectNoteSheet note={rejecting ? n : null} onClose={() => setRejecting(false)} />
    </ScrollView>
  );
}
