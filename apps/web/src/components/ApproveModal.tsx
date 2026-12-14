'use client';

import { useMutation } from '@tanstack/react-query';
import type { AccessGrantInput, AdminPurchaseDto } from '@noteloop/shared';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { AccessDurationPicker } from './AccessDurationPicker';
import { Alert, Button, Modal } from './ui';

/** Approve a pending payment or extend an existing access, with a duration picker. */
export function ApproveModal({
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
    onSuccess: onDone,
  });
  return (
    <Modal
      open={!!purchase}
      onClose={onClose}
      title={mode === 'approve' ? 'Approve payment' : 'Extend access'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="success" loading={m.isPending} onClick={() => m.mutate()}>
            {mode === 'approve' ? 'Approve & grant access' : 'Extend access'}
          </Button>
        </>
      }
    >
      {purchase && (
        <p className="text-sm text-ink-muted">
          Order <strong className="font-mono">{purchase.orderCode}</strong>: {mode === 'approve' ? 'grant' : 'extend'} <strong>{purchase.buyer.name}</strong> access to{' '}
          <strong>{purchase.note.title}</strong> for:
        </p>
      )}
      <AccessDurationPicker value={grant} onChange={setGrant} />
      {mode === 'extend' && <p className="text-xs text-ink-muted">If access is still active, time is added to the current end date. Otherwise it starts now.</p>}
      {m.error && <Alert>{errorMessage(m.error)}</Alert>}
    </Modal>
  );
}
