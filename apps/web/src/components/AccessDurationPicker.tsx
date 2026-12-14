'use client';

import { ACCESS_DURATION_LABELS, AccessDuration, AccessGrantInput, MAX_CUSTOM_ACCESS_DAYS } from '@noteloop/shared';
import clsx from 'clsx';
import { Input } from './ui';

const OPTIONS = Object.keys(ACCESS_DURATION_LABELS) as AccessDuration[];

/** 1 day / 2 weeks / 1 month / 4 months / custom (Section 8). */
export function AccessDurationPicker({ value, onChange }: { value: AccessGrantInput; onChange: (v: AccessGrantInput) => void }) {
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {OPTIONS.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => onChange({ duration: d, customDays: d === 'CUSTOM' ? value.customDays ?? 7 : undefined })}
            className={clsx(
              'rounded-xl border px-3 py-2.5 text-sm font-medium transition',
              value.duration === d ? 'border-primary bg-primary-soft text-primary ring-2 ring-primary/20' : 'border-line hover:border-primary',
            )}
          >
            {ACCESS_DURATION_LABELS[d]}
          </button>
        ))}
      </div>
      {value.duration === 'CUSTOM' && (
        <div className="flex items-center gap-2">
          <Input
            type="number"
            min={1}
            max={MAX_CUSTOM_ACCESS_DAYS}
            value={value.customDays ?? ''}
            onChange={(e) => onChange({ ...value, customDays: e.target.value ? Number(e.target.value) : undefined })}
            className="w-32"
          />
          <span className="text-sm text-ink-muted">days</span>
        </div>
      )}
    </div>
  );
}
