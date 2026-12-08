import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { Suspense } from 'react';
import { ClientRoot } from '@/components/ClientRoot';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  variable: '--font-jakarta',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
});

export const metadata: Metadata = {
  title: 'Era92 Carwash',
  description: 'Run your car wash from your laptop: live jobs, cash, reports, staff, prices and bookings.',
  icons: { icon: '/brand/favicon.png' },
};

function Splash() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo.svg" alt="Era92 Carwash" className="h-8 w-auto animate-pulse" />
    </div>
  );
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full">
        {/* Everything below is browser-only: sign-in state lives in localStorage. */}
        <Suspense fallback={<Splash />}>
          <ClientRoot>{children}</ClientRoot>
        </Suspense>
      </body>
    </html>
  );
}
