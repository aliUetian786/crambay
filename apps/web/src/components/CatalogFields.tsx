'use client';

import clsx from 'clsx';
import { Check } from 'lucide-react';
import { useDepartments, useSubjects, useUniversities } from '@/lib/queries';
import { Field, Select, Spinner } from './ui';

export interface CatalogValue {
  universityId: string;
  departmentId: string;
  subjectIds: string[];
}

/** University -> Department -> Subjects (multi-select), each step resets the ones below it. */
export function CatalogFields({
  value,
  onChange,
  errors = {},
}: {
  value: CatalogValue;
  onChange: (v: CatalogValue) => void;
  errors?: Partial<Record<keyof CatalogValue, string>>;
}) {
  const unis = useUniversities();
  const depts = useDepartments(value.universityId || undefined);
  const subjects = useSubjects(value.departmentId || undefined);

  const toggle = (id: string) =>
    onChange({
      ...value,
      subjectIds: value.subjectIds.includes(id) ? value.subjectIds.filter((s) => s !== id) : [...value.subjectIds, id],
    });

  return (
    <div className="space-y-4">
      <Field label="University" required error={errors.universityId}>
        <Select value={value.universityId} onChange={(e) => onChange({ universityId: e.target.value, departmentId: '', subjectIds: [] })}>
          <option value="">{unis.isLoading ? 'Loading…' : 'Select your university'}</option>
          {unis.data?.map((u) => (
            <option key={u.id} value={u.id}>
              {u.name}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Department" required error={errors.departmentId}>
        <Select
          value={value.departmentId}
          disabled={!value.universityId}
          onChange={(e) => onChange({ ...value, departmentId: e.target.value, subjectIds: [] })}
        >
          <option value="">{!value.universityId ? 'Select a university first' : depts.isLoading ? 'Loading…' : 'Select your department'}</option>
          {depts.data?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </Select>
      </Field>

      <Field label="Subjects" required error={errors.subjectIds} hint="Pick one or more subjects you study or teach">
        {!value.departmentId ? (
          <p className="rounded-xl border border-dashed border-line px-3 py-3 text-sm text-ink-muted">Select a department to see its subjects</p>
        ) : subjects.isLoading ? (
          <Spinner className="size-5" />
        ) : (
          <div className="flex flex-wrap gap-2">
            {subjects.data?.map((s) => {
              const on = value.subjectIds.includes(s.id);
              return (
                <button
                  type="button"
                  key={s.id}
                  onClick={() => toggle(s.id)}
                  className={clsx(
                    'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition',
                    on ? 'border-primary bg-primary text-on-primary' : 'border-line bg-surface text-ink-muted hover:border-primary',
                  )}
                >
                  {on && <Check className="size-3.5" />}
                  {s.name}
                  {s.code && <span className={clsx('text-xs', on ? 'text-on-primary/80' : 'text-ink-subtle')}>{s.code}</span>}
                </button>
              );
            })}
            {!subjects.data?.length && <p className="text-sm text-ink-muted">No subjects listed for this department yet.</p>}
          </div>
        )}
      </Field>
    </div>
  );
}
