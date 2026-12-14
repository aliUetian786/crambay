import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { AccessGrantInput, AdminPurchaseDto } from '@nootloop/shared';
import { useState } from 'react';
import { api, errorMessage } from '../lib/api';
import { DurationPicker, Sheet } from './admin';
import { Alert, Button, Field, Input, Muted } from './ui';

/** Approve a payment, or extend an existing access, for a chosen duration. Also used by the Access screen. */
export function GrantSheet({
  purchase,
  onClose,
  onDone,
  mode = 'approve',
}: {
  purchase: AdminPurchaseDto | null;
  onClose: () => void;
  onDone: () => void;
  mode?: 'approve' | 'extend';
}) {
  const [grant, setGrant] = useState<AccessGrantInput>({ duration: 'ONE_MONTH' });
  const m = useMutation({
    mutationFn: () => api(`/admin/purchases/${purchase!.id}/${mode}`, { method: 'POST', body: grant }),
    onSuccess: () => {
      m.reset();
      onDone();
    },
  });
  return (
    <Sheet
      open={!!purchase}
      onClose={onClose}
      title={mode === 'approve' ? 'Approve payment' : 'Extend access'}
      footer={
        <>
          <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={onClose} />
          <Button title={mode === 'approve' ? 'Approve' : 'Extend'} variant="success" style={{ flex: 1 }} loading={m.isPending} onPress={() => m.mutate()} />
        </>
      }
    >
      {purchase && (
        <Muted>
          Order {purchase.orderCode}: {mode === 'approve' ? 'grant' : 'extend'} {purchase.buyer.name} access to &quot;{purchase.note.title}&quot; for:
        </Muted>
      )}
      <DurationPicker value={grant} onChange={setGrant} />
      {mode === 'extend' && <Muted style={{ fontSize: 12 }}>If access is still active, time is added to the current end date. Otherwise it starts now.</Muted>}
      {m.error && <Alert>{errorMessage(m.error)}</Alert>}
    </Sheet>
  );
}

/** Reject a note with a reason that is sent to the seller. */
export function RejectNoteSheet({ note, onClose, onDone }: { note: { id: string; title: string } | null; onClose: () => void; onDone?: () => void }) {
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const m = useMutation({
    mutationFn: () => api(`/admin/notes/${note!.id}/reject`, { method: 'POST', body: { reason } }),
    onSuccess: () => {
      setReason('');
      m.reset();
      void qc.invalidateQueries({ queryKey: ['admin'] });
      onClose();
      onDone?.();
    },
  });
  return (
    <Sheet
      open={!!note}
      onClose={onClose}
      title="Reject note"
      footer={
        <>
          <Button title="Cancel" variant="secondary" style={{ flex: 1 }} onPress={onClose} />
          <Button title="Reject" variant="danger" style={{ flex: 1 }} disabled={reason.trim().length < 3} loading={m.isPending} onPress={() => m.mutate()} />
        </>
      }
    >
      <Muted>&quot;{note?.title}&quot;</Muted>
      <Field label="Reason (sent to the seller)">
        <Input multiline value={reason} onChangeText={setReason} placeholder="e.g. Pages are blurry / content is copied / wrong subject" />
      </Field>
      {m.error && <Alert>{errorMessage(m.error)}</Alert>}
    </Sheet>
  );
}
