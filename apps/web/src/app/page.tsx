'use client';

import { useQuery } from '@tanstack/react-query';
import type { NoteCardDto } from '@noteloop/shared';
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
  // The shared feeds are the same for everyone, so they come from the CDN (no token) and show at once,
  // even while the session is still being restored. Only "for you" waits for the login.
  const home = useQuery({ queryKey: ['home'], queryFn: () => api<HomeData>('/notes/home', { anonymous: true }) });
  const forYou = useQuery({
    queryKey: ['for-you', user?.id],
    queryFn: () => api<NoteCardDto[]>('/notes/for-you'),
    enabled: !!user?.profileCompleted && user.role !== 'ADMIN',
  });
  const subjects = useFeaturedSubjects();

  return (
    <div className="space-y-9 sm:space-y-14">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-linear-to-br from-primary via-primary to-primary-ink px-5 py-8 text-on-primary shadow-lg sm:px-12 sm:py-20 dark:to-primary">
        {/* Soft glows from the theme's own colours: a light one top-right, a warm accent one bottom-left. */}
        <div className="absolute -top-24 -right-24 size-80 rounded-full bg-on-primary/15 blur-3xl" />
        <div className="absolute -bottom-32 -left-20 size-72 rounded-full bg-accent/30 blur-3xl dark:bg-accent/20" />
        <div className="relative max-w-2xl">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-on-primary/15 px-3 py-1 text-[11px] font-semibold tracking-wide uppercase sm:text-xs">
            <BadgeCheck className="size-4" /> Notes reviewed by our team
          </p>
          <h1 className="text-[1.7rem] leading-[1.15] font-extrabold tracking-tight sm:text-5xl sm:leading-tight">Ace your exams with notes from seniors who aced them.</h1>
          <p className="mt-3 text-sm text-on-primary/80 sm:mt-4 sm:text-lg">Browse by university, department and course. Preview the first pages free, then unlock the full notes.</p>
          <form
            className="mt-6 flex max-w-xl gap-2 rounded-2xl bg-surface p-1.5 shadow-lg sm:mt-8"
            onSubmit={(e) => {
              e.preventDefault();
              router.push(`/browse${q ? `?q=${encodeURIComponent(q)}` : ''}`);
            }}
          >
            <div className="relative flex-1">
              <Search className="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-ink-subtle" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search notes or subjects…" enterKeyHint="search" className="border-0 pl-10 focus:ring-0" />
            </div>
            <Button type="submit" aria-label="Search">
              <Search className="size-4 sm:hidden" />
              <span className="hidden sm:inline">Search</span>
            </Button>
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
          <h2 className="mb-3 text-lg font-bold sm:mb-4 sm:text-xl">Popular subjects</h2>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
            {subjects.data.map((s) => (
              <Link
                key={s.id}
                href={`/browse?subjectId=${s.id}`}
                className="shrink-0 rounded-full border border-line bg-surface px-4 py-2 text-sm whitespace-nowrap transition hover:border-primary hover:text-primary active:scale-95"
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
          {!!forYou.data?.length && <Section title="For your subjects" notes={forYou.data} />}
          {!!home.data?.featured.length && <Section title="Featured notes" notes={home.data.featured} />}
          {home.data?.latest.length ? (
            <Section title="Recently added" notes={home.data.latest} />
          ) : (
            <EmptyState title="No notes yet" text="Be the first senior to upload notes for your juniors." action={<Button href="/signup?role=SELLER">Start selling</Button>} />
          )}
        </>
      )}

      {/* How it works */}
      <section className="grid gap-3 sm:gap-4 md:grid-cols-3">
        {[
          { icon: <Eye className="size-5" />, title: 'Preview first', text: 'See the first pages of any note before paying a single rupee.' },
          { icon: <ShieldCheck className="size-5" />, title: 'Verified payments', text: 'Pay via JazzCash, Easypaisa or bank. Our team verifies every payment.' },
          { icon: <Upload className="size-5" />, title: 'Seniors earn', text: 'Upload your notes once and help hundreds of juniors every semester.' },
        ].map((f) => (
          <Card key={f.title} className="flex items-start gap-3 md:block">
            <div className="inline-flex shrink-0 rounded-xl bg-primary-soft p-2.5 text-primary md:mb-3">{f.icon}</div>
            <div>
              <h3 className="font-semibold">{f.title}</h3>
              <p className="mt-0.5 text-sm text-ink-muted md:mt-1">{f.text}</p>
            </div>
          </Card>
        ))}
      </section>
    </div>
  );
}

function Section({ title, notes }: { title: string; notes: NoteCardDto[] }) {
  return (
    <section>
      <div className="mb-3 flex items-center justify-between sm:mb-4">
        <h2 className="text-lg font-bold sm:text-xl">{title}</h2>
        <Link href="/browse" className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:text-primary">
          View all <ArrowRight className="size-4" />
        </Link>
      </div>
      <NoteGrid notes={notes} layout="row" />
    </section>
  );
}
