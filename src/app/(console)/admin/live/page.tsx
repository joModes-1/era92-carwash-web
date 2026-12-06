'use client';

import { LiveJobs } from '@/features/ops/LiveJobs';

export default function AdminLivePage() {
  return <LiveJobs scope="org" />;
}
