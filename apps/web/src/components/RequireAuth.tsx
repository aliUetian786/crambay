'use client';

import type { Role } from '@nootloop/shared';
import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect } from 'react';
import { homeFor, useAuth } from '@/lib/auth';
import { PageLoader } from './ui';

/**
 * Client-side route guard for UX only. The API enforces every permission itself;
 * this just sends people to the right screen.
 */
export function RequireAuth({ roles, children, allowIncomplete }: { roles?: Role[]; children: ReactNode; allowIncomplete?: boolean }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const needsLogin = !loading && !user;
  const needsProfile = !loading && !!user && !user.profileCompleted && !allowIncomplete;
  const wrongRole = !loading && !!user && user.profileCompleted && !!roles && (!user.role || !roles.includes(user.role));

  useEffect(() => {
    if (needsLogin) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else if (needsProfile) router.replace('/complete-profile');
    else if (wrongRole && user) router.replace(homeFor(user));
  }, [needsLogin, needsProfile, wrongRole, user, router, pathname]);

  if (loading || needsLogin || needsProfile || wrongRole) return <PageLoader />;
  return <>{children}</>;
}

/** Customer pages (home, browse): admins only use the admin panel, so send them there. */
export function NotForAdmins({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const router = useRouter();
  const isAdmin = user?.role === 'ADMIN';
  useEffect(() => {
    if (isAdmin) router.replace('/admin');
  }, [isAdmin, router]);
  if (isAdmin) return <PageLoader />;
  return <>{children}</>;
}
