import { View } from 'react-native';
import { useDepartments, useSubjects, useUniversities } from '../lib/queries';
import { Picker } from './Picker';
import { Field } from './ui';

export interface CatalogValue {
  universityId: string;
  departmentId: string;
  subjectIds: string[];
}

/** University -> Department -> Subjects (multi), each step resets the next. */
export function CatalogFields({ value, onChange, errors = {} }: { value: CatalogValue; onChange: (v: CatalogValue) => void; errors?: Record<string, string | undefined> }) {
  const unis = useUniversities();
  const depts = useDepartments(value.universityId || undefined);
  const subjects = useSubjects(value.departmentId || undefined);
  return (
    <View style={{ gap: 14 }}>
      <Field label="University" error={errors.universityId}>
        <Picker
          placeholder="Select your university"
          options={(unis.data ?? []).map((u) => ({ id: u.id, label: u.name }))}
          value={value.universityId}
          onChange={(v) => onChange({ universityId: v as string, departmentId: '', subjectIds: [] })}
        />
      </Field>
      <Field label="Department" error={errors.departmentId}>
        <Picker
          placeholder={value.universityId ? 'Select your department' : 'Select a university first'}
          disabled={!value.universityId}
          options={(depts.data ?? []).map((d) => ({ id: d.id, label: d.name }))}
          value={value.departmentId}
          onChange={(v) => onChange({ ...value, departmentId: v as string, subjectIds: [] })}
        />
      </Field>
      <Field label="Subjects" error={errors.subjectIds} hint="Pick one or more">
        <Picker
          multiple
          placeholder={value.departmentId ? 'Select your subjects' : 'Select a department first'}
          disabled={!value.departmentId}
          options={(subjects.data ?? []).map((s) => ({ id: s.id, label: s.name, sub: s.code ?? undefined }))}
          value={value.subjectIds}
          onChange={(v) => onChange({ ...value, subjectIds: v as string[] })}
        />
      </Field>
    </View>
  );
}
