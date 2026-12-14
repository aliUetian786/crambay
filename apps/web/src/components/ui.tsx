'use client';

import { toneOf, type Tone } from '@nootloop/shared';
import clsx from 'clsx';
import { ChevronDown, Loader2, X } from 'lucide-react';
import Link from 'next/link';
import {
  ButtonHTMLAttributes,
  forwardRef,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
  useEffect,
} from 'react';

// ---------------------------------------------------------------- Button

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
const variants: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary hover:bg-primary/90 shadow-sm shadow-primary/20',
  secondary: 'bg-surface text-ink ring-1 ring-line hover:bg-subtle',
  ghost: 'text-ink-muted hover:bg-subtle hover:text-ink',
  danger: 'bg-accent text-on-accent hover:bg-accent/90',
  // Success is not a separate hue: it uses primary (colour rule).
  success: 'bg-primary text-on-primary hover:bg-primary/90',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  href?: string;
}

export function Button({ variant = 'primary', size = 'md', loading, className, children, disabled, href, ...rest }: ButtonProps) {
  const cls = clsx(
    'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60',
    size === 'sm' && 'h-8 px-3 text-sm',
    size === 'md' && 'h-11 px-4 text-sm sm:h-10',
    size === 'lg' && 'h-12 px-6 text-base',
    variants[variant],
    className,
  );
  if (href) {
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <button className={cls} disabled={disabled || loading} {...rest}>
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

// ---------------------------------------------------------------- Form fields

export function Field({ label, error, hint, children, required }: { label: string; error?: string; hint?: string; children: ReactNode; required?: boolean }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink-muted">
        {label}
        {required && <span className="text-accent-ink"> *</span>}
      </span>
      {children}
      {error ? <span className="block text-xs text-accent-ink">{error}</span> : hint ? <span className="block text-xs text-ink-muted">{hint}</span> : null}
    </label>
  );
}

const inputCls =
  // text-base on phones: iOS Safari zooms into fields with text under 16px.
  'w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-base text-ink sm:text-sm placeholder:text-ink-subtle transition focus:border-primary focus:ring-4 focus:ring-primary/10 focus:outline-none disabled:bg-subtle';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={clsx(inputCls, className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={clsx(inputCls, 'min-h-28', className)} {...rest} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, children, ...rest }, ref) {
  return (
    <div className="relative">
      <select ref={ref} className={clsx(inputCls, 'appearance-none pr-9', className)} {...rest}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-subtle" />
    </div>
  );
});

export function Toggle({ checked, onChange, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={clsx('relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50', checked ? 'bg-primary' : 'bg-subtle ring-1 ring-line')}
    >
      <span className={clsx('inline-block size-5 rounded-full shadow-sm transition', checked ? 'translate-x-5.5 bg-on-primary' : 'translate-x-0.5 bg-ink-muted')} />
    </button>
  );
}

// ---------------------------------------------------------------- Layout bits

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx('rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-5', className)}>{children}</div>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:mb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-[1.6rem] leading-tight font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx('size-6 animate-spin text-primary', className)} />;
}

export function PageLoader() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <Spinner className="size-8" />
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-surface px-6 py-14 text-center">
      {icon && <div className="mb-3 text-ink-subtle">{icon}</div>}
      <p className="font-semibold text-ink">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-ink-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Alert({ tone = 'error', children }: { tone?: 'error' | 'info' | 'success' | 'warning'; children: ReactNode }) {
  const tones = {
    error: 'bg-accent-soft text-accent-ink ring-accent/30',
    info: 'bg-primary-soft text-primary-ink ring-primary/30',
    success: 'bg-primary-soft text-primary-ink ring-primary/30',
    warning: 'bg-accent-soft text-accent-ink ring-accent/30',
  };
  return <div className={clsx('rounded-xl px-4 py-3 text-sm ring-1', tones[tone])}>{children}</div>;
}

// Status -> one of the three colours (see packages/shared/src/theme.ts).
const toneClasses: Record<Tone, string> = {
  primary: 'bg-primary-soft text-primary-ink',
  accent: 'bg-accent-soft text-accent-ink',
  neutral: 'bg-subtle text-ink-muted ring-1 ring-line',
};

export function Badge({ children, tone }: { children: ReactNode; tone?: string }) {
  const key = tone ?? (typeof children === 'string' ? children : '');
  const t: Tone = key === 'primary' || key === 'accent' || key === 'neutral' ? key : toneOf(key);
  return (
    <span className={clsx('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold', toneClasses[t])}>
      {typeof children === 'string' ? children.charAt(0) + children.slice(1).toLowerCase() : children}
    </span>
  );
}

export function Modal({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-scrim p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="max-h-[88vh] w-full overflow-y-auto rounded-t-3xl bg-surface pb-[env(safe-area-inset-bottom)] shadow-xl sm:max-w-lg sm:rounded-2xl sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-line sm:hidden" aria-hidden />
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-1 text-ink-muted hover:bg-subtle" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <div className="space-y-4 px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-5 py-4 [&>*]:flex-1 sm:[&>*]:flex-none">{footer}</div>}
      </div>
    </div>
  );
}

export function Pagination({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  return (
    <div className="mt-6 flex items-center justify-center gap-2 text-sm">
      <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Previous
      </Button>
      <span className="px-2 text-ink-muted">
        Page {page} of {pages}
      </span>
      <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next
      </Button>
    </div>
  );
}

export function StatCard({ label, value, icon, tone = 'primary' }: { label: string; value: ReactNode; icon?: ReactNode; tone?: Tone }) {
  const tones = {
    primary: 'bg-primary-soft text-primary',
    accent: 'bg-accent-soft text-accent-ink',
    neutral: 'bg-subtle text-ink-muted',
  };
  return (
    <Card className="flex flex-col items-start gap-2.5 sm:flex-row sm:items-center sm:gap-4">
      {icon && <div className={clsx('shrink-0 rounded-xl p-2.5 sm:p-3', tones[tone])}>{icon}</div>}
      <div className="min-w-0">
        <p className="truncate text-xs text-ink-muted sm:text-sm">{label}</p>
        <p className="truncate text-xl font-bold tracking-tight sm:text-2xl">{value}</p>
      </div>
    </Card>
  );
}

export const formatDate = (d: string | Date | null | undefined, withTime = false) =>
  d
    ? new Date(d).toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
      })
    : '—';
