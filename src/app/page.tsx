'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth, ROLE_HOME } from '@/lib/auth';
import { Loading } from '@/components/ui';

/** "/" sends each person to their own home, or to sign-in. */
export default function Home() {
  const { actor, ready } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!ready) return;
    router.replace(actor ? ROLE_HOME[actor.role] : '/sign-in/');
  }, [ready, actor, router]);
  return <Loading />;
}
