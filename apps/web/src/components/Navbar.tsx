'use client';

import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Bell, BookOpen, LogOut, Menu, User, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { ThemeToggle } from './ThemeToggle';
import { Button } from './ui';

export function Logo({ className, href = '/' }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={clsx('flex items-center gap-2 font-extrabold tracking-tight', className)}>
      <span className="flex size-8 items-center justify-center rounded-xl bg-primary text-on-primary">
        <BookOpen className="size-4.5" />
      </span>
      <span className="text-lg">
        Cram<span className="text-primary">Bay</span>
      </span>
    </Link>
  );
}

export function Navbar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const unread = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => api<{ unread: number }>('/notifications/unread-count'),
    enabled: !!user,
    refetchInterval: 60_000,
  });

  const isAdmin = user?.role === 'ADMIN';
  // Admins only get the admin panel: no customer home or "Browse notes".
  const links: { href: string; label: string }[] = isAdmin ? [{ href: '/admin', label: 'Admin panel' }] : [{ href: '/browse', label: 'Browse notes' }];
  if (user?.role === 'BUYER') links.push({ href: '/purchases', label: 'My purchases' });
  if (user?.role === 'SELLER') links.push({ href: '/seller', label: 'Dashboard' }, { href: '/seller/notes', label: 'My notes' }, { href: '/seller/upload', label: 'Upload' });

  const onLogout = async () => {
    await logout();
    router.push('/');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
        <Logo href={isAdmin ? '/admin' : '/'} />
        <nav className="hidden flex-1 items-center gap-1 md:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={clsx(
                'rounded-lg px-3 py-2 text-sm font-medium transition',
                pathname === l.href || pathname.startsWith(l.href + '/')
                  ? 'bg-primary-soft text-primary'
                  : 'text-ink-muted hover:bg-subtle hover:text-ink',
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          {user ? (
            <>
              <Link href="/notifications" className="relative rounded-lg p-2 text-ink-muted hover:bg-subtle" aria-label="Notifications">
                <Bell className="size-5" />
                {!!unread.data?.unread && (
                  <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-on-accent">
                    {unread.data.unread > 9 ? '9+' : unread.data.unread}
                  </span>
                )}
              </Link>
              <Link href="/profile" className="hidden items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-subtle sm:flex">
                {user.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.avatarUrl} alt="" className="size-7 rounded-full object-cover" />
                ) : (
                  <span className="flex size-7 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">
                    {user.name.charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="max-w-32 truncate text-sm font-medium">{user.name.split(' ')[0]}</span>
              </Link>
              <button onClick={onLogout} className="hidden rounded-lg p-2 text-ink-muted hover:bg-subtle sm:block" aria-label="Log out" title="Log out">
                <LogOut className="size-5" />
              </button>
            </>
          ) : (
            <div className="hidden gap-2 sm:flex">
              <Button variant="ghost" href="/login">
                Log in
              </Button>
              <Button href="/signup">Sign up</Button>
            </div>
          )}
          <button className="rounded-lg p-2 md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu">
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-line bg-surface px-4 py-3 md:hidden" onClick={() => setOpen(false)}>
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-subtle">
              {l.label}
            </Link>
          ))}
          {user ? (
            <>
              <Link href="/profile" className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-ink-muted hover:bg-subtle">
                <User className="size-4" /> Profile
              </Link>
              <button onClick={onLogout} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-accent-ink hover:bg-accent-soft">
                <LogOut className="size-4" /> Log out
              </button>
            </>
          ) : (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Button variant="secondary" href="/login">
                Log in
              </Button>
              <Button href="/signup">Sign up</Button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
