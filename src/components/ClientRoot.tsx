'use client';

import { use } from 'react';
import { browser } from 'react-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/lib/auth';
import { queryClient } from '@/lib/query';
import { Toaster } from './ui';

/**
 * Renders the app only in the browser (the static export prerenders the
 * splash), then provides sign-in state and the data cache to every page.
 */
export function ClientRoot({ children }: { children: React.ReactNode }) {
  use(browser('Sign-in state and API calls live in the browser.'));
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        {children}
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  );
}
