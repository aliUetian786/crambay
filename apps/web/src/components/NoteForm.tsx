'use client';

import { MAX_NOTE_FILE_MB, MAX_SEMESTER } from '@noteloop/shared';
import clsx from 'clsx';
import { FileUp } from 'lucide-react';
import { useState } from 'react';
import { useAppConfig, useDepartments, useSubjects, useUniversities } from '@/lib/queries';
import type { FieldErrors } from '@/lib/form';
import { Field, Input, Select, Textarea } from './ui';

export interface NoteFormValue {
  title: string;
  description: string;
  universityId: string;
  departmentId: string;
  subjectId: string;
  semester: string;
  price: string;
  previewPages: string;
}

export const emptyNote = (defaults?: Partial<NoteFormValue>): NoteFormValue => ({
  title: '',
  description: '',
  universityId: '',
  departmentId: '',
  subjectId: '',
  semester: '',
  price: '',
  previewPages: '',
  ...defaults,
});

/** Fields shared by "Upload note" and "Edit note". The file input is only shown when onFile is given. */
export function NoteForm({
  value,
  onChange,
  errors,
  file,
  onFile,
}: {
  value: NoteFormValue;
  onChange: (v: NoteFormValue) => void;
  errors: FieldErrors;
  file?: File | null;
  onFile?: (f: File | null) => void;
}) {
  const unis = useUniversities();
  const depts = useDepartments(value.universityId || undefined);
  const subjects = useSubjects(value.departmentId || undefined);
  const config = useAppConfig();
  const [drag, setDrag] = useState(false);
  const set = (patch: Partial<NoteFormValue>) => onChange({ ...value, ...patch });

  return (
    <div className="space-y-4">
      {onFile && (
        <Field label="PDF file" required error={errors.file}>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              onFile(e.dataTransfer.files?.[0] ?? null);
            }}
            className={clsx(
              'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-8 text-center text-sm transition',
              file ? 'border-primary bg-primary-soft text-primary' : drag ? 'border-primary bg-primary-soft' : 'border-line text-ink-muted hover:border-primary',
            )}
          >
            <FileUp className="size-8" />
            {file ? (
              <span className="font-medium">
                {file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB
              </span>
            ) : (
              <span>
                <strong className="text-primary">Choose a PDF</strong> or drag it here (max {MAX_NOTE_FILE_MB} MB)
              </span>
            )}
            <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
          </label>
        </Field>
      )}

      <Field label="Title" required error={errors.title}>
        <Input value={value.title} onChange={(e) => set({ title: e.target.value })} placeholder="e.g. Complete DSA mid-term notes" />
      </Field>
      <Field label="Description" required error={errors.description} hint="What's covered, how it's organised, which exams it helps with">
        <Textarea value={value.description} onChange={(e) => set({ description: e.target.value })} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="University" required>
          <Select value={value.universityId} onChange={(e) => set({ universityId: e.target.value, departmentId: '', subjectId: '' })}>
            <option value="">Select</option>
            {unis.data?.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Department" required>
          <Select value={value.departmentId} disabled={!value.universityId} onChange={(e) => set({ departmentId: e.target.value, subjectId: '' })}>
            <option value="">Select</option>
            {depts.data?.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Subject / course" required error={errors.subjectId}>
          <Select value={value.subjectId} disabled={!value.departmentId} onChange={(e) => set({ subjectId: e.target.value })}>
            <option value="">Select</option>
            {subjects.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
                {s.code ? ` (${s.code})` : ''}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Semester" required error={errors.semester}>
          <Select value={value.semester} onChange={(e) => set({ semester: e.target.value })}>
            <option value="">Select</option>
            {Array.from({ length: MAX_SEMESTER }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                Semester {i + 1}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Price (PKR)" required error={errors.price} hint="An admin may adjust the final price">
          <Input type="number" min={1} inputMode="numeric" value={value.price} onChange={(e) => set({ price: e.target.value })} />
        </Field>
        <Field label="Free preview pages" error={errors.previewPages} hint={`Default ${config.data?.defaultPreviewPages ?? 2}`}>
          <Select value={value.previewPages} onChange={(e) => set({ previewPages: e.target.value })}>
            <option value="">Default</option>
            {Array.from({ length: config.data?.maxPreviewPages ?? 5 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                First {i + 1} page{i ? 's' : ''}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </div>
  );
}

/** Convert form strings to the API payload shape (numbers, optional fields dropped). */
export function notePayload(v: NoteFormValue) {
  return {
    title: v.title,
    description: v.description,
    subjectId: v.subjectId,
    semester: v.semester === '' ? undefined : Number(v.semester),
    price: v.price === '' ? undefined : Number(v.price),
    previewPages: v.previewPages === '' ? undefined : Number(v.previewPages),
  };
}
