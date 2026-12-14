'use client';

import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import {
  Bell,
  CreditCard,
  FileText,
  Home,
  LayoutDashboard,
  LogIn,
  type LucideIcon,
  Plus,
  Search,
  ShoppingBag,
  User,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

interface Tab {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Only this exact path counts as active (for section roots like /seller). */
  exact?: boolean;
  /** The raised round button in the middle (seller upload). */
  primary?: boolean;
  badge?: number;
}

/**
 * App-style bottom navigation for phones (hidden from md up, where the top bar has the links).
 * Tabs depend on the role, like the mobile app.
 */
export function MobileTabBar() {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const unread = useQuery({
    queryKey: ['notifications', 'unread'],
    queryFn: () => api<{ unread: number }>('/notifications/unread-count'),
    enabled: !!user,
    refetchInterval: 60_000,
  });

  // The protected viewer uses the whole screen.
  if (loading || /^\/notes\/[^/]+\/view/.test(pathname)) return null;

  const alerts = unread.data?.unread ?? 0;
  const tabs: Tab[] =
    user?.role === 'ADMIN'
      ? [
          { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, exact: true },
          { href: '/admin/payments', label: 'Payments', icon: CreditCard },
          { href: '/admin/notes', label: 'Notes', icon: FileText },
          { href: '/admin/users', label: 'Users', icon: Users },
          { href: '/profile', label: 'Profile', icon: User },
        ]
      : user?.role === 'SELLER'
        ? [
            { href: '/', label: 'Home', icon: Home, exact: true },
            { href: '/seller/notes', label: 'My notes', icon: FileText },
            { href: '/seller/upload', label: 'Upload', icon: Plus, primary: true },
            { href: '/seller', label: 'Sales', icon: LayoutDashboard, exact: true },
            { href: '/profile', label: 'Profile', icon: User },
          ]
        : user
          ? [
              { href: '/', label: 'Home', icon: Home, exact: true },
              { href: '/browse', label: 'Browse', icon: Search },
              { href: '/purchases', label: 'My notes', icon: ShoppingBag },
              { href: '/notifications', label: 'Alerts', icon: Bell, badge: alerts },
              { href: '/profile', label: 'Profile', icon: User },
            ]
          : [
              { href: '/', label: 'Home', icon: Home, exact: true },
              { href: '/browse', label: 'Browse', icon: Search },
              { href: '/login', label: 'Log in', icon: LogIn },
            ];

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden"
    >
      <ul className="mx-auto flex h-16 max-w-md items-stretch justify-around px-1">
        {tabs.map((t) => {
          const active = t.exact ? pathname === t.href : pathname === t.href || pathname.startsWith(t.href + '/');
          const Icon = t.icon;
          return (
            <li key={t.href} className="flex flex-1">
              <Link
                href={t.href}
                aria-current={active ? 'page' : undefined}
                className={clsx(
                  'relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors active:scale-95',
                  active ? 'text-primary' : 'text-ink-subtle',
                )}
              >
                {t.primary ? (
                  <span className="-mt-5 mb-0.5 flex size-12 items-center justify-center rounded-full bg-primary text-on-primary shadow-lg shadow-primary/30 ring-4 ring-surface">
                    <Icon className="size-6" strokeWidth={2.5} />
                  </span>
                ) : (
                  <span className={clsx('relative flex h-7 w-12 items-center justify-center rounded-full transition-colors', active && 'bg-primary-soft')}>
                    <Icon className="size-5" strokeWidth={active ? 2.4 : 2} />
                    {!!t.badge && (
                      <span className="absolute -top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] leading-4 font-bold text-on-accent">
                        {t.badge > 9 ? '9+' : t.badge}
                      </span>
                    )}
                  </span>
                )}
                <span className={clsx(active && 'font-semibold')}>{t.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
