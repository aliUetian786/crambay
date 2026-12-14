import { MAX_PREVIEW_PAGES, MAX_SEMESTER } from '@nootloop/shared';
import { View } from 'react-native';
import { useDepartments, useSubjects, useUniversities } from '../lib/queries';
import type { FieldErrors } from '../lib/queries';
import { Picker } from './Picker';
import { Field, Input } from './ui';

export interface NoteValue {
  title: string;
  description: string;
  universityId: string;
  departmentId: string;
  subjectId: string;
  semester: string;
  price: string;
  previewPages: string;
}

export const emptyNoteValue = (d?: Partial<NoteValue>): NoteValue => ({
  title: '',
  description: '',
  universityId: '',
  departmentId: '',
  subjectId: '',
  semester: '',
  price: '',
  previewPages: '',
  ...d,
});

export const notePayload = (v: NoteValue) => ({
  title: v.title,
  description: v.description,
  subjectId: v.subjectId,
  semester: v.semester ? Number(v.semester) : undefined,
  price: v.price ? Number(v.price) : undefined,
  previewPages: v.previewPages ? Number(v.previewPages) : undefined,
});

export function NoteFields({ value, onChange, errors }: { value: NoteValue; onChange: (v: NoteValue) => void; errors: FieldErrors }) {
  const unis = useUniversities();
  const depts = useDepartments(value.universityId || undefined);
  const subjects = useSubjects(value.departmentId || undefined);
  const set = (p: Partial<NoteValue>) => onChange({ ...value, ...p });
  return (
    <View style={{ gap: 14 }}>
      <Field label="Title" error={errors.title}>
        <Input value={value.title} onChangeText={(title) => set({ title })} placeholder="e.g. Complete DSA mid-term notes" />
      </Field>
      <Field label="Description" error={errors.description}>
        <Input value={value.description} onChangeText={(description) => set({ description })} multiline />
      </Field>
      <Field label="University">
        <Picker
          placeholder="Select university"
          options={(unis.data ?? []).map((u) => ({ id: u.id, label: u.name }))}
          value={value.universityId}
          onChange={(v) => set({ universityId: v as string, departmentId: '', subjectId: '' })}
        />
      </Field>
      <Field label="Department">
        <Picker
          placeholder="Select department"
          disabled={!value.universityId}
          options={(depts.data ?? []).map((d) => ({ id: d.id, label: d.name }))}
          value={value.departmentId}
          onChange={(v) => set({ departmentId: v as string, subjectId: '' })}
        />
      </Field>
      <Field label="Subject / course" error={errors.subjectId}>
        <Picker
          placeholder="Select subject"
          disabled={!value.departmentId}
          options={(subjects.data ?? []).map((s) => ({ id: s.id, label: s.name, sub: s.code ?? undefined }))}
          value={value.subjectId}
          onChange={(v) => set({ subjectId: v as string })}
        />
      </Field>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Field label="Semester" error={errors.semester}>
            <Picker
              placeholder="Select"
              options={Array.from({ length: MAX_SEMESTER }, (_, i) => ({ id: String(i + 1), label: `Semester ${i + 1}` }))}
              value={value.semester}
              onChange={(v) => set({ semester: v as string })}
            />
          </Field>
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Price (PKR)" error={errors.price}>
            <Input value={value.price} onChangeText={(price) => set({ price: price.replace(/[^0-9]/g, '') })} keyboardType="number-pad" />
          </Field>
        </View>
      </View>
      <Field label="Free preview pages" error={errors.previewPages} hint="Leave as default to use the admin setting">
        <Picker
          placeholder="Default"
          options={[{ id: '', label: 'Default' }, ...Array.from({ length: MAX_PREVIEW_PAGES }, (_, i) => ({ id: String(i + 1), label: `First ${i + 1} page${i ? 's' : ''}` }))]}
          value={value.previewPages}
          onChange={(v) => set({ previewPages: v as string })}
        />
      </Field>
    </View>
  );
}
