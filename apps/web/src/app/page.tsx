'use client';

import { useQuery } from '@tanstack/react-query';
import type { NoteCardDto } from '@nootloop/shared';
import { ArrowRight, BadgeCheck, Eye, Search, ShieldCheck, Upload } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { NoteGrid } from '@/components/NoteCard';
import { NotForAdmins } from '@/components/RequireAuth';
import { Button, Card, EmptyState, Input, PageLoader } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useFeaturedSubjects } from '@/lib/queries';

interface HomeData {
  featured: NoteCardDto[];
  latest: NoteCardDto[];
  forYou: NoteCardDto[];
}

export default function HomePage() {
  return (
    <NotForAdmins>
      <Home />
    </NotForAdmins>
  );
}

function Home() {
  const { user } = useAuth();
  const router = useRouter();
  const [q, setQ] = useState('');
  const home = useQuery({ queryKey: ['home', user?.id], queryFn: () => api<HomeData>('/notes/home') });
  const subjects = useFeaturedSubjects();

  return (
    <div className="space-y-14">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-primary px-6 py-14 text-on-primary sm:px-12 sm:py-20">
        <div className="absolute -top-24 -right-24 size-72 rounded-full bg-on-primary/10 blur-2xl" />
        <div className="relative max-w-2xl">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-on-primary/15 px-3 py-1 text-xs font-semibold tracking-wide uppercase">
            <BadgeCheck className="size-4" /> Notes reviewed by our team
          </p>
          <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Ace your exams with notes from seniors who aced them.</h1>
          <p className="mt-4 text-lg text-on-primary/80">Browse by university, department and course. Preview the first pages free, then unlock the full notes.</p>
          <form
            className="mt-8 flex max-w-xl gap-2 rounded-2xl bg-surface p-1.5 shadow-lg"
            onSubmit={(e) => {
              e.preventDefault();
              router.push(`/browse${q ? `?q=${encodeURIComponent(q)}` : ''}`);
            }}
          >
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-ink-subtle" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title or subject…" className="border-0 pl-10 focus:ring-0" />
            </div>
            <Button type="submit">Search</Button>
          </form>
          {!user && (
            <div className="mt-6 flex flex-wrap gap-3 text-sm">
              <Link href="/signup" className="font-semibold underline underline-offset-4">
                Create a free account
              </Link>
              <span className="text-on-primary/80">·</span>
              <Link href="/signup?role=SELLER" className="font-semibold underline underline-offset-4">
                Sell your notes
              </Link>
            </div>
          )}
        </div>
      </section>

      {/* Featured subjects */}
      {!!subjects.data?.length && (
        <section>
          <h2 className="mb-4 text-xl font-bold">Popular subjects</h2>
          <div className="flex flex-wrap gap-2">
            {subjects.data.map((s) => (
              <Link
                key={s.id}
                href={`/browse?subjectId=${s.id}`}
                className="rounded-full border border-line bg-surface px-4 py-2 text-sm transition hover:border-primary hover:text-primary"
              >
                <span className="font-medium">{s.name}</span>
                <span className="ml-2 text-xs text-ink-subtle">
                  {s.noteCount} note{s.noteCount === 1 ? '' : 's'}
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {home.isLoading ? (
        <PageLoader />
      ) : (
        <>
          {!!home.data?.forYou.length && <Section title="For your subjects" notes={home.data.forYou} />}
          {!!home.data?.featured.length && <Section title="Featured notes" notes={home.data.featured} />}
          {home.data?.latest.length ? (
            <Section title="Recently added" notes={home.data.latest} />
          ) : (
            <EmptyState title="No notes yet" text="Be the first senior to upload notes for your juniors." action={<Button href="/signup?role=SELLER">Start selling</Button>} />
          )}
        </>
      )}

      {/* How it works */}
      <section className="grid gap-4 md:grid-cols-3">
        {[
          { icon: <Eye className="size-5" />, title: 'Preview first', text: 'See the first pages of any note before paying a single rupee.' },
          { icon: <ShieldCheck className="size-5" />, title: 'Verified payments', text: 'Pay via JazzCash, Easypaisa or bank. Our team verifies every payment.' },
          { icon: <Upload className="size-5" />, title: 'Seniors earn', text: 'Upload your notes once and help hundreds of juniors every semester.' },
        ].map((f) => (
          <Card key={f.title}>
            <div className="mb-3 inline-flex rounded-xl bg-primary-soft p-2.5 text-primary">{f.icon}</div>
            <h3 className="font-semibold">{f.title}</h3>
            <p className="mt-1 text-sm text-ink-muted">{f.text}</p>
          </Card>
        ))}
      </section>
    </div>
  );
}

function Section({ title, notes }: { title: string; notes: NoteCardDto[] }) {
  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-bold">{title}</h2>
        <Link href="/browse" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:text-primary">
          View all <ArrowRight className="size-4" />
        </Link>
      </div>
      <NoteGrid notes={notes} />
    </section>
  );
}
