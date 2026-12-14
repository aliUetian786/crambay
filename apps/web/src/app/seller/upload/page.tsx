'use client';

import { useQueryClient } from '@tanstack/react-query';
import { createNoteSchema, EMAIL_VERIFICATION_REQUIRED, MAX_NOTE_FILE_MB } from '@nootloop/shared';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { emptyNote, NoteForm, notePayload } from '@/components/NoteForm';
import { Alert, Button, Card, PageHeader } from '@/components/ui';
import { errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { FieldErrors, serverErrors, validate } from '@/lib/form';
import { uploadNote } from '@/lib/upload';

export default function UploadPage() {
  const { user } = useAuth();
  const router = useRouter();
  const qc = useQueryClient();
  const [value, setValue] = useState(emptyNote({ universityId: user?.university?.id ?? '', departmentId: user?.department?.id ?? '' }));
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // 0–1 while the PDF uploads, null while the server checks it
  const [progress, setProgress] = useState<number | null>(null);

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

    setBusy(true);
    setProgress(0);
    setError(null);
    try {
      await uploadNote(v.data, file!, setProgress);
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
          {EMAIL_VERIFICATION_REQUIRED && !user?.emailVerified && <Alert tone="warning">Verify your email before uploading notes.</Alert>}
          {error && <Alert>{error}</Alert>}
          <NoteForm value={value} onChange={setValue} errors={errors} file={file} onFile={setFile} />
          <Alert tone="info">After uploading, an admin reviews your note. It becomes visible to buyers once approved.</Alert>
          {busy && <UploadBar progress={progress} />}
          <Button type="submit" size="lg" loading={busy} className="w-full sm:w-auto">
            {!busy ? 'Upload for review' : progress === null ? 'Checking PDF…' : `Uploading… ${Math.round(progress * 100)}%`}
          </Button>
        </form>
      </Card>
    </div>
  );
}

function UploadBar({ progress }: { progress: number | null }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-subtle" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress === null ? undefined : Math.round(progress * 100)}>
      <div
        className={`h-full rounded-full bg-primary transition-[width] duration-200 ${progress === null ? 'w-full animate-pulse' : ''}`}
        style={progress === null ? undefined : { width: `${Math.max(2, progress * 100)}%` }}
      />
    </div>
  );
}
