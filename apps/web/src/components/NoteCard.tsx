import { formatPrice, type NoteCardDto } from '@noteloop/shared';
import clsx from 'clsx';
import { FileText, Sparkles } from 'lucide-react';
import Link from 'next/link';

export function NoteCard({ note, className }: { note: NoteCardDto; className?: string }) {
  return (
    <Link
      href={`/notes/${note.id}`}
      className={clsx(
        'group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-sm transition active:scale-[0.98] sm:hover:-translate-y-0.5 sm:hover:border-primary/40 sm:hover:shadow-md',
        className,
      )}
    >
      {/* Header uses only the soft primary tint so it sits quietly in both themes. */}
      <div className="relative flex h-20 items-end bg-primary-soft p-3 sm:h-28 sm:p-4">
        <FileText className="absolute top-3 right-3 size-8 text-primary/25 sm:top-4 sm:right-4 sm:size-10" />
        {note.isFeatured && (
          <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[11px] font-semibold text-primary-ink sm:top-3 sm:left-3 sm:text-xs">
            <Sparkles className="size-3" /> Featured
          </span>
        )}
        <span className="max-w-full truncate rounded-lg bg-surface/70 px-2 py-0.5 text-[11px] font-medium text-primary-ink sm:text-xs">{note.subject.name}</span>
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <h3 className="line-clamp-2 text-sm leading-snug font-semibold text-ink group-hover:text-primary sm:text-base">{note.title}</h3>
        <p className="mt-1 line-clamp-1 text-[11px] text-ink-muted sm:text-xs">
          {note.university.name} · {note.department.name}
        </p>
        <div className="mt-2 flex items-center gap-1.5 text-[11px] text-ink-muted sm:mt-3 sm:gap-3 sm:text-xs">
          <span className="whitespace-nowrap">Sem {note.semester}</span>
          <span>·</span>
          <span className="whitespace-nowrap">{note.pageCount} pages</span>
          <span className="hidden sm:inline">·</span>
          <span className="hidden truncate sm:inline">by {note.seller.name}</span>
        </div>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3 sm:pt-4">
          <span className="text-base font-bold text-ink sm:text-lg">{formatPrice(note.price)}</span>
          <span className="hidden text-xs font-medium text-primary sm:inline">Preview {note.previewPages} pages →</span>
          <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary-ink sm:hidden">{note.previewPages} free</span>
        </div>
      </div>
    </Link>
  );
}

/**
 * `grid`: 2 columns on phones, up to 4 on wide screens.
 * `row`: a swipeable horizontal row on phones (like store home pages), the same grid from `sm` up.
 */
export function NoteGrid({ notes, layout = 'grid' }: { notes: NoteCardDto[]; layout?: 'grid' | 'row' }) {
  if (layout === 'row') {
    return (
      <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 lg:grid-cols-3 xl:grid-cols-4">
        {notes.map((n) => (
          <NoteCard key={n.id} note={n} className="w-[46%] min-w-40 shrink-0 snap-start sm:w-auto sm:min-w-0" />
        ))}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
      {notes.map((n) => (
        <NoteCard key={n.id} note={n} />
      ))}
    </div>
  );
}
