'use client';

import { useQuery } from '@tanstack/react-query';
import type { NoteDetailDto } from '@noteloop/shared';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ProtectedViewer } from '@/components/ProtectedViewer';
import { RequireAuth } from '@/components/RequireAuth';
import { PageLoader } from '@/components/ui';
import { api } from '@/lib/api';

function View() {
  const { id } = useParams<{ id: string }>();
  const note = useQuery({ queryKey: ['note', id, 'view'], queryFn: () => api<NoteDetailDto>(`/notes/${id}`) });
  if (note.isLoading) return <PageLoader />;
  return (
    <div className="mx-auto max-w-4xl">
      <Link href={`/notes/${id}`} className="mb-4 inline-flex items-center gap-1 text-sm text-ink-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Back to note
      </Link>
      <h1 className="mb-4 text-xl font-bold">{note.data?.title}</h1>
      {/* The API decides between preview and full mode based on access, never the client. */}
      <ProtectedViewer noteId={id} />
    </div>
  );
}

export default function ViewPage() {
  return (
    <RequireAuth>
      <View />
    </RequireAuth>
  );
}
