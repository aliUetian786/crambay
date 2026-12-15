'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { MAX_SEMESTER, type NoteCardDto, type Paginated } from '@noteloop/shared';
import { Search, SearchX, SlidersHorizontal } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { NoteGrid } from '@/components/NoteCard';
import { NotForAdmins } from '@/components/RequireAuth';
import { Button, EmptyState, Input, Modal, PageHeader, PageLoader, Pagination, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { useDepartments, useSubjects, useUniversities } from '@/lib/queries';

const KEYS = ['q', 'universityId', 'departmentId', 'subjectId', 'semester', 'sort', 'page'] as const;
type Filters = Partial<Record<(typeof KEYS)[number], string>>;

function Browse() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const filters: Filters = Object.fromEntries(KEYS.map((k) => [k, params.get(k) ?? undefined]));
  const [q, setQ] = useState(filters.q ?? '');
  const [showFilters, setShowFilters] = useState(false);

  const setFilters = (patch: Filters) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries({ ...patch, page: patch.page ?? undefined })) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  // Debounced search box.
  useEffect(() => {
    const t = setTimeout(() => q !== (filters.q ?? '') && setFilters({ q }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const unis = useUniversities();
  const depts = useDepartments(filters.universityId);
  const subjects = useSubjects(filters.departmentId);
  const page = Number(filters.page ?? 1);

  const notes = useQuery({
    queryKey: ['browse', filters],
    // Same results for everyone: sent without the token so the CDN can answer.
    queryFn: () => api<Paginated<NoteCardDto>>('/notes', { query: { ...filters, page, pageSize: 12 }, anonymous: true }),
    placeholderData: keepPreviousData,
  });

  // A subject link from the home page may arrive without uni/dept: show it as an active chip.
  const activeCount = ['universityId', 'departmentId', 'subjectId', 'semester'].filter((k) => filters[k as keyof Filters]).length;

  const filterFields = (
    <>
      <Select value={filters.universityId ?? ''} onChange={(e) => setFilters({ universityId: e.target.value, departmentId: '', subjectId: '' })}>
        <option value="">All universities</option>
        {unis.data?.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name}
          </option>
        ))}
      </Select>
      <Select value={filters.departmentId ?? ''} disabled={!filters.universityId} onChange={(e) => setFilters({ departmentId: e.target.value, subjectId: '' })}>
        <option value="">All departments</option>
        {depts.data?.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </Select>
      <Select value={filters.subjectId ?? ''} disabled={!filters.departmentId && !filters.subjectId} onChange={(e) => setFilters({ subjectId: e.target.value })}>
        <option value="">All courses</option>
        {filters.subjectId && !subjects.data?.some((s) => s.id === filters.subjectId) && <option value={filters.subjectId}>Selected course</option>}
        {subjects.data?.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </Select>
      <Select value={filters.semester ?? ''} onChange={(e) => setFilters({ semester: e.target.value })}>
        <option value="">Any semester</option>
        {Array.from({ length: MAX_SEMESTER }, (_, i) => (
          <option key={i + 1} value={i + 1}>
            Semester {i + 1}
          </option>
        ))}
      </Select>
      <Select value={filters.sort ?? ''} onChange={(e) => setFilters({ sort: e.target.value })}>
        <option value="">Featured & newest</option>
        <option value="popular">Most popular</option>
        <option value="price_asc">Price: low to high</option>
        <option value="price_desc">Price: high to low</option>
      </Select>
    </>
  );

  return (
    <div>
      <PageHeader title="Browse notes" subtitle="Filter by university, department and course, or search by title." />

      {/* On phones the search bar sticks under the header while scrolling results. */}
      <div className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 -mx-4 mb-4 space-y-3 bg-canvas/95 px-4 py-2 backdrop-blur-lg sm:static sm:mx-0 sm:mb-6 sm:bg-transparent sm:px-0 sm:py-0 sm:backdrop-blur-none">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-ink-subtle" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search notes or subjects…" enterKeyHint="search" className="pl-10" />
          </div>
          <Button variant="secondary" className="relative h-auto px-3 lg:hidden" onClick={() => setShowFilters(true)} aria-label="Filters">
            <SlidersHorizontal className="size-4" />
            <span className="hidden sm:inline">Filters</span>
            {activeCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-on-primary">{activeCount}</span>
            )}
          </Button>
        </div>

        <div className="hidden gap-2 lg:grid lg:grid-cols-5">
          {filterFields}
        </div>
        {activeCount > 0 && (
          <button className="hidden text-sm font-medium text-primary lg:block" onClick={() => router.replace(pathname)}>
            Clear all filters
          </button>
        )}
      </div>

      {/* Phones and tablets: filters in a bottom sheet. */}
      <Modal
        open={showFilters}
        onClose={() => setShowFilters(false)}
        title="Filters"
        footer={
          <>
            <Button variant="secondary" disabled={!activeCount} onClick={() => router.replace(pathname)}>
              Clear all
            </Button>
            <Button onClick={() => setShowFilters(false)}>{notes.data ? `Show ${notes.data.total} note${notes.data.total === 1 ? '' : 's'}` : 'Show notes'}</Button>
          </>
        }
      >
        <div className="grid gap-3">
          {filterFields}
        </div>
      </Modal>

      {notes.isLoading ? (
        <PageLoader />
      ) : notes.data?.items.length ? (
        <>
          <p className="mb-3 text-sm text-ink-muted">
            {notes.data.total} note{notes.data.total === 1 ? '' : 's'} found
          </p>
          <NoteGrid notes={notes.data.items} />
          <Pagination page={page} pageSize={12} total={notes.data.total} onChange={(p) => setFilters({ page: String(p) })} />
        </>
      ) : (
        <EmptyState icon={<SearchX className="size-10" />} title="No notes match your filters" text="Try a different search, or clear some filters." />
      )}
    </div>
  );
}

export default function BrowsePage() {
  return (
    <NotForAdmins>
      <Suspense fallback={<PageLoader />}>
        <Browse />
      </Suspense>
    </NotForAdmins>
  );
}
