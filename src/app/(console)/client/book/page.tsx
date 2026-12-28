'use client';

import { Suspense } from 'react';
import { Loading } from '@/components/ui';
import { BookFlow } from '@/features/client/BookFlow';

/** Book a wash — the phone app's scan → car details → confirm screens (features/client/BookFlow.tsx). */
export default function BookPage() {
  return (
    <Suspense fallback={<Loading />}>
      <BookFlow />
    </Suspense>
  );
}
