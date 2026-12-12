'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { Alert, Button, Field, Modal, Textarea } from './ui';

export function RejectNoteModal({ note, onClose }: { note: { id: string; title: string } | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [reason, setReason] = useState('');
  const m = useMutation({
    mutationFn: () => api(`/admin/notes/${note!.id}/reject`, { method: 'POST', body: { reason } }),
    onSuccess: () => {
      setReason('');
      onClose();
      void qc.invalidateQueries({ queryKey: ['admin'] });
    },
  });
  return (
    <Modal
      open={!!note}
      onClose={onClose}
      title="Reject note"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" disabled={reason.trim().length < 3} loading={m.isPending} onClick={() => m.mutate()}>
            Reject
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink-muted">&quot;{note?.title}&quot;</p>
      <Field label="Reason (sent to the seller)" required>
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Pages are blurry / content is copied / wrong subject" />
      </Field>
      {m.error && <Alert>{errorMessage(m.error)}</Alert>}
    </Modal>
  );
}
