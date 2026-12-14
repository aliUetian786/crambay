'use client';

import { useQueryClient } from '@tanstack/react-query';
import { createNoteSchema, MAX_NOTE_FILE_MB } from '@nootloop/shared';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { emptyNote, NoteForm, notePayload } from '@/components/NoteForm';
import { Alert, Button, Card, PageHeader } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { FieldErrors, serverErrors, validate } from '@/lib/form';

export default function UploadPage() {
  const { user } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [value, setValue] = useState(emptyNote({ universityId: user?.university?.id ?? '', departmentId: user?.department?.id ?? '' }));
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const payload = notePayload(value);
    const v = validate(createNoteSchema, payload);
    const errs = { ...v.errors };
    if (!file) errs.file = 'Choose a PDF to upload';
    else if (file.type && file.type !== 'application/pdf') errs.file = 'Only PDF files are allowed';
    else if (file.size > MAX_NOTE_FILE_MB * 1024 * 1024) errs.file = `PDF must be at most ${MAX_NOTE_FILE_MB} MB`;
    setErrors(errs);
    if (!v.data || Object.keys(errs).length) return;

    const fd = new FormData();
    for (const [k, val] of Object.entries(v.data)) if (val !== undefined) fd.append(k, String(val));
    fd.append('file', file!);
    setBusy(true);
    setError(null);
    try {
      await api('/seller/notes', { method: 'POST', body: fd });
      await qc.invalidateQueries({ queryKey: ['seller'] });
      router.push('/seller/notes');
    } catch (err) {
      setErrors(serverErrors(err));
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Upload notes" subtitle="Your PDF stays private. Buyers only ever see it inside NootLoop's protected viewer." />
      <Card>
        <form onSubmit={submit} className="space-y-5" noValidate>
          {!user?.emailVerified && <Alert tone="warning">Verify your email before uploading notes.</Alert>}
          {error && <Alert>{error}</Alert>}
          <NoteForm value={value} onChange={setValue} errors={errors} file={file} onFile={setFile} />
          <Alert tone="info">After uploading, an admin reviews your note. It becomes visible to buyers once approved.</Alert>
          <Button type="submit" size="lg" loading={busy} className="w-full sm:w-auto">
            {busy ? 'Uploading…' : 'Upload for review'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
