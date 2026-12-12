'use client';

import clsx from 'clsx';
import { GraduationCap, ShoppingBag } from 'lucide-react';

export function RolePicker({ value, onChange, error }: { value: string; onChange: (r: 'SELLER' | 'BUYER') => void; error?: string }) {
  const options = [
    { id: 'BUYER' as const, title: "I'm a junior", text: 'Buy & read notes', icon: <ShoppingBag className="size-5" /> },
    { id: 'SELLER' as const, title: "I'm a senior", text: 'Upload & sell notes', icon: <GraduationCap className="size-5" /> },
  ];
  return (
    <div>
      <span className="text-sm font-medium text-ink-muted">
        I want to <span className="text-accent-ink">*</span>
      </span>
      <div className="mt-1.5 grid grid-cols-2 gap-3">
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => onChange(o.id)}
            className={clsx(
              'flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition',
              value === o.id ? 'border-primary bg-primary-soft ring-2 ring-primary/20' : 'border-line hover:border-primary',
            )}
          >
            <span className={clsx(value === o.id ? 'text-primary' : 'text-ink-subtle')}>{o.icon}</span>
            <span className="text-sm font-semibold">{o.title}</span>
            <span className="text-xs text-ink-muted">{o.text}</span>
          </button>
        ))}
      </div>
      {error && <span className="mt-1 block text-xs text-accent-ink">{error}</span>}
    </div>
  );
}
