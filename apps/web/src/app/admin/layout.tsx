'use client';

import clsx from 'clsx';
import { CreditCard, FileText, KeyRound, LayoutDashboard, Library, Settings, Users } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { RequireAuth } from '@/components/RequireAuth';

const nav = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/payments', label: 'Payments', icon: CreditCard },
  { href: '/admin/notes', label: 'Notes', icon: FileText },
  { href: '/admin/access', label: 'Access', icon: KeyRound },
  { href: '/admin/users', label: 'Users', icon: Users },
  { href: '/admin/catalog', label: 'Catalog', icon: Library },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <RequireAuth roles={['ADMIN']}>
      <div className="flex flex-col gap-6 lg:flex-row">
        <aside className="-mt-5 sm:mt-0 lg:w-56 lg:shrink-0">
          <nav className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto border-b border-line bg-surface p-2 sm:mx-0 sm:rounded-2xl sm:border lg:sticky lg:top-24 lg:flex-col">
            {nav.map(({ href, label, icon: Icon }) => {
              const active = href === '/admin' ? pathname === href : pathname.startsWith(href);
              return (
                <Link
                  key={href}
                  href={href}
                  className={clsx(
                    'flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition',
                    active ? 'bg-primary text-on-primary' : 'text-ink-muted hover:bg-subtle',
                  )}
                >
                  <Icon className="size-4" /> {label}
                </Link>
              );
            })}
          </nav>
        </aside>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </RequireAuth>
  );
}
