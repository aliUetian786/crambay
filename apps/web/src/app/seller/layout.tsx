'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { RequireAuth } from '@/components/RequireAuth';

const tabs = [
  { href: '/seller', label: 'Dashboard' },
  { href: '/seller/notes', label: 'My notes' },
  { href: '/seller/upload', label: 'Upload' },
  { href: '/seller/history', label: 'History' },
];

export default function SellerLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <RequireAuth roles={['SELLER']}>
      <div className="no-scrollbar -mx-4 mb-5 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:mb-6 sm:px-0">
        {tabs.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            className={clsx(
              '-mb-px border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition',
              pathname === t.href ? 'border-primary text-primary' : 'border-transparent text-ink-muted hover:text-ink',
            )}
          >
            {t.label}
          </Link>
        ))}
      </div>
      {children}
    </RequireAuth>
  );
}
