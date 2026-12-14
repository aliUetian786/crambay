'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatPrice, type SellerNoteDto } from '@nootloop/shared';
import { FileText, Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Alert, Badge, Button, Card, EmptyState, formatDate, Modal, PageHeader, PageLoader } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';

export default function MyNotesPage() {
  const qc = useQueryClient();
  const notes = useQuery({ queryKey: ['seller', 'notes'], queryFn: () => api<SellerNoteDto[]>('/seller/notes') });
  const [toDelete, setToDelete] = useState<SellerNoteDto | null>(null);
  const del = useMutation({
    mutationFn: (id: string) => api(`/seller/notes/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setToDelete(null);
      void qc.invalidateQueries({ queryKey: ['seller'] });
    },
  });

  if (notes.isLoading) return <PageLoader />;
  const list = notes.data ?? [];

  return (
    <div>
      <PageHeader title="My notes" subtitle="Every note you've uploaded and its review status." actions={<Button href="/seller/upload">Upload notes</Button>} />
      {list.length ? (
        <div className="space-y-3">
          {list.map((n) => (
            <Card key={n.id} className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <FileText className="size-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/seller/notes/${n.id}`} className="font-semibold hover:text-primary">
                    {n.title}
                  </Link>
                  <Badge>{n.status}</Badge>
                  {n.isFeatured && <Badge tone="FEATURED">Featured</Badge>}
                </div>
                <p className="text-sm text-ink-muted">
                  {n.subject.name} · Sem {n.semester} · {n.pageCount} pages · uploaded {formatDate(n.createdAt)}
                </p>
                {n.status === 'REJECTED' && n.rejectionReason && <p className="mt-1 text-sm text-accent-ink">Reason: {n.rejectionReason}</p>}
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="font-bold">{formatPrice(n.price)}</p>
                  {n.adminPrice !== null && <p className="text-xs text-ink-muted">Your price {formatPrice(n.sellerPrice)} · set by admin</p>}
                </div>
                <Button variant="secondary" size="sm" href={`/seller/notes/${n.id}`} aria-label="Edit">
                  <Pencil className="size-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setToDelete(n)} aria-label="Delete">
                  <Trash2 className="size-4 text-accent-ink" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <EmptyState icon={<FileText className="size-10" />} title="No notes yet" text="Upload your first PDF and start earning." action={<Button href="/seller/upload">Upload notes</Button>} />
      )}

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Delete note?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setToDelete(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={del.isPending} onClick={() => toDelete && del.mutate(toDelete.id)}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-sm text-ink-muted">
          &quot;{toDelete?.title}&quot; will be removed from NootLoop. Buyers who already have access can keep reading until their access ends.
        </p>
        {del.error && <Alert>{errorMessage(del.error)}</Alert>}
      </Modal>
    </div>
  );
}
