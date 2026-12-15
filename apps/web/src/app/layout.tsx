import { palette } from '@noteloop/shared';
import type { Metadata, Viewport } from 'next';
import { MobileTabBar } from '@/components/MobileTabBar';
import { Navbar } from '@/components/Navbar';
import { VerifyBanner } from '@/components/VerifyBanner';
import { API_URL } from '@/lib/api';
import { sessionRestoreScript } from '@/lib/session-script';
import { themeInitScript } from '@/lib/theme';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: { default: 'NoteLoop — Notes from seniors, for juniors', template: '%s · NoteLoop' },
  description: 'Buy and sell quality study notes from senior students at your university. Preview before you buy.',
};

export const viewport: Viewport = {
  // Browser chrome follows the neutral canvas of each theme.
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: palette.light.canvas },
    { media: '(prefers-color-scheme: dark)', color: palette.dark.canvas },
  ],
  width: 'device-width',
  initialScale: 1,
  // Lets the page draw under the notch/home bar; header and tab bar pad themselves with safe-area insets.
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Sets the theme class before first paint so dark mode never flashes white. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
        {/* Starts restoring the login session while the app's JS is still downloading. */}
        <script dangerouslySetInnerHTML={{ __html: sessionRestoreScript(API_URL) }} />
      </head>
      <body className="min-h-screen">
        <Providers>
          <Navbar />
          <VerifyBanner />
          {/* Bottom padding on phones keeps content clear of the tab bar. */}
          <main className="mx-auto max-w-7xl px-4 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 md:py-8">{children}</main>
          <footer className="hidden border-t border-line py-8 text-center text-sm text-ink-muted md:block">
            © {new Date().getFullYear()} NoteLoop · Notes from seniors, for juniors
          </footer>
          <MobileTabBar />
        </Providers>
      </body>
    </html>
  );
}
