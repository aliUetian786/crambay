import { useQueryClient } from '@tanstack/react-query';
import { createNoteSchema, MAX_NOTE_FILE_MB } from '@nootloop/shared';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { emptyNoteValue, NoteFields, notePayload } from '../../src/components/NoteFields';
import { Alert, Button, H1, Muted, Screen } from '../../src/components/ui';
import { api, errorMessage, filePart } from '../../src/lib/api';
import { useAuth } from '../../src/lib/auth';
import { FieldErrors, serverErrors, validate } from '../../src/lib/queries';
import { useTheme } from '../../src/lib/theme';

export default function Upload() {
  const { c } = useTheme();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [value, setValue] = useState(emptyNoteValue({ universityId: user?.university?.id ?? '', departmentId: user?.department?.id ?? '' }));
  const [file, setFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const pick = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    if (!r.canceled && r.assets[0]) setFile(r.assets[0]);
  };

  const submit = async () => {
    const v = validate(createNoteSchema, notePayload(value));
    const errs = { ...v.errors };
    if (!file) errs.file = 'Choose a PDF';
    else if ((file.size ?? 0) > MAX_NOTE_FILE_MB * 1024 * 1024) errs.file = `PDF must be at most ${MAX_NOTE_FILE_MB} MB`;
    setErrors(errs);
    if (!v.data || Object.keys(errs).length) return setMsg({ tone: 'error', text: errs.file ?? 'Please fix the highlighted fields' });

    const fd = new FormData();
    for (const [k, val] of Object.entries(v.data)) if (val !== undefined) fd.append(k, String(val));
    fd.append('file', filePart(file!.uri, file!.name || 'notes.pdf', 'application/pdf'));
    setBusy(true);
    setMsg(null);
    try {
      await api('/seller/notes', { method: 'POST', body: fd });
      await qc.invalidateQueries({ queryKey: ['seller'] });
      setValue(emptyNoteValue({ universityId: value.universityId, departmentId: value.departmentId }));
      setFile(null);
      router.push('/seller');
    } catch (e) {
      setErrors(serverErrors(e));
      setMsg({ tone: 'error', text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <H1>Upload notes</H1>
      <Muted>Your PDF stays private. Buyers only see it inside NootLoop&apos;s protected viewer.</Muted>
      {!user?.emailVerified && <Alert tone="warning">Verify your email before uploading notes.</Alert>}
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <Pressable
        onPress={pick}
        style={{
          borderWidth: 2,
          borderStyle: 'dashed',
          borderColor: file ? c.primary : c.line,
          backgroundColor: file ? c.primarySoft : c.surface,
          borderRadius: 16,
          padding: 24,
          alignItems: 'center',
          gap: 6,
        }}
      >
        <Ionicons name="document-attach" size={30} color={file ? c.primary : c.inkMuted} />
        <Text style={{ fontWeight: '600', color: c.ink, textAlign: 'center' }}>
          {file ? `${file.name} · ${((file.size ?? 0) / 1024 / 1024).toFixed(1)} MB` : `Choose a PDF (max ${MAX_NOTE_FILE_MB} MB)`}
        </Text>
      </Pressable>
      <NoteFields value={value} onChange={setValue} errors={errors} />
      <Alert tone="info">An admin reviews every upload. Your note goes live once approved.</Alert>
      <Button title={busy ? 'Uploading…' : 'Upload for review'} onPress={submit} loading={busy} />
    </Screen>
  );
}
