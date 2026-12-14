'use client';

import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { Bell, BookOpen, LogOut } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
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
        Noot<span className="text-primary">Loop</span>
      </span>
    </Link>
  );
}

export function Navbar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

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
    <header className="sticky top-0 z-40 border-b border-line bg-surface/85 pt-[env(safe-area-inset-top)] backdrop-blur-lg">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-6 px-4 sm:px-6 md:h-16">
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

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <ThemeToggle />
          {user ? (
            <>
              <Link
                href="/notifications"
                className={clsx('relative rounded-lg p-2 text-ink-muted hover:bg-subtle', user.role === 'BUYER' && 'hidden md:block')}
                aria-label="Notifications"
              >
                <Bell className="size-5" />
                {!!unread.data?.unread && (
                  <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-on-accent">
                    {unread.data.unread > 9 ? '9+' : unread.data.unread}
                  </span>
                )}
              </Link>
              <Link href="/profile" className="hidden items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-subtle md:flex">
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
              <button onClick={onLogout} className="hidden rounded-lg p-2 text-ink-muted hover:bg-subtle md:block" aria-label="Log out" title="Log out">
                <LogOut className="size-5" />
              </button>
            </>
          ) : (
            <div className="flex gap-2">
              {/* Phones have "Log in" in the bottom tab bar. */}
              <span className="hidden md:block">
                <Button variant="ghost" href="/login">
                  Log in
                </Button>
              </span>
              <Button href="/signup" size="sm" className="md:h-10 md:px-4">
                Sign up
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
