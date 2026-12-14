import { formatPrice, type NoteCardDto } from '@nootloop/shared';
import { FileText, Sparkles } from 'lucide-react';
import Link from 'next/link';

export function NoteCard({ note }: { note: NoteCardDto }) {
  return (
    <Link
      href={`/notes/${note.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
    >
      {/* Header uses only the soft primary tint so it sits quietly in both themes. */}
      <div className="relative flex h-28 items-end bg-primary-soft p-4">
        <FileText className="absolute top-4 right-4 size-10 text-primary/25" />
        {note.isFeatured && (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-xs font-semibold text-primary-ink">
            <Sparkles className="size-3" /> Featured
          </span>
        )}
        <span className="rounded-lg bg-surface/70 px-2 py-0.5 text-xs font-medium text-primary-ink">{note.subject.name}</span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="line-clamp-2 font-semibold text-ink group-hover:text-primary">{note.title}</h3>
        <p className="mt-1 line-clamp-1 text-xs text-ink-muted">
          {note.university.name} · {note.department.name}
        </p>
        <div className="mt-3 flex items-center gap-3 text-xs text-ink-muted">
          <span>Sem {note.semester}</span>
          <span>·</span>
          <span>{note.pageCount} pages</span>
          <span>·</span>
          <span className="truncate">by {note.seller.name}</span>
        </div>
        <div className="mt-auto flex items-center justify-between pt-4">
          <span className="text-lg font-bold text-ink">{formatPrice(note.price)}</span>
          <span className="text-xs font-medium text-primary">Preview {note.previewPages} pages →</span>
        </div>
      </div>
    </Link>
  );
}

export function NoteGrid({ notes }: { notes: NoteCardDto[] }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {notes.map((n) => (
        <NoteCard key={n.id} note={n} />
      ))}
    </div>
  );
}
