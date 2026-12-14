import { palette } from '@nootloop/shared';
import type { Metadata, Viewport } from 'next';
import { Navbar } from '@/components/Navbar';
import { VerifyBanner } from '@/components/VerifyBanner';
import { themeInitScript } from '@/lib/theme';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: { default: 'NootLoop — Notes from seniors, for juniors', template: '%s · NootLoop' },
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
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Sets the theme class before first paint so dark mode never flashes white. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen">
        <Providers>
          <Navbar />
          <VerifyBanner />
          <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
          <footer className="border-t border-line py-8 text-center text-sm text-ink-muted">
            © {new Date().getFullYear()} NootLoop · Notes from seniors, for juniors
          </footer>
        </Providers>
      </body>
    </html>
  );
}
