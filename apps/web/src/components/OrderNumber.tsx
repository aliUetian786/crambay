'use client';

import { useQuery } from '@tanstack/react-query';
import type { PurchaseDto } from '@noteloop/shared';
import { Check, Copy, Hash } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';

/**
 * The buyer's order number for a note. The API creates it the first time the buyer opens the note
 * and returns the same one until it is approved/rejected.
 */
export function useOrder(noteId: string, enabled: boolean) {
  return useQuery({
    queryKey: ['order', noteId],
    queryFn: () => api<PurchaseDto>('/purchases/orders', { method: 'POST', body: { noteId } }),
    enabled,
    staleTime: 60_000,
    retry: false,
  });
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void navigator.clipboard?.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-primary hover:bg-primary-soft"
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? 'Copied' : label}
    </button>
  );
}

/** Big, copyable order number with a one-line explanation. */
export function OrderNumber({ code, compact }: { code: string; compact?: boolean }) {
  return (
    <div className="rounded-xl border border-primary/30 bg-primary-soft p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-medium text-ink-muted">
          <Hash className="size-3.5" /> Your order number
        </span>
        <CopyButton text={code} />
      </div>
      <p className="mt-1 font-mono text-2xl font-extrabold tracking-wider text-primary">{code}</p>
      {!compact && <p className="mt-1 text-xs text-ink-muted">Write this number in the payment note if you can, and quote it when you confirm your payment.</p>}
    </div>
  );
}
