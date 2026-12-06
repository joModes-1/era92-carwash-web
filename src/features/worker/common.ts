'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useEffect, useState } from 'react';
import { num } from '@/lib/format';

/** The current time, ticking every `ms` — drives countdowns and stage timers. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Server error codes in words a worker can act on (WorkerHome.friendlyError). */
export function friendlyError(e: any): string {
  switch (e?.code) {
    case 'BAD_STATE':
      return 'This car has moved on — the queue has been refreshed.';
    case 'NO_OPEN_SHIFT':
      return "Your shift isn't open yet. Open it at the top of the page and try again.";
    case 'WRONG_BRANCH':
      return 'This car belongs to another branch.';
    case 'HANDOVER_CONFIRM_REQUIRED':
      return 'Another worker washed this car. Ask your manager to confirm the payment.';
    case 'WORKER_BUSY':
      return 'Another worker has fewer cars right now — they get this one first.';
    case 'OFF_DUTY':
      return 'You are off duty. Switch duty back on to take cars.';
    case 'ALREADY_CLAIMED':
      return 'Someone else just took this car.';
    case 'IN_PROGRESS_WASHES':
      return 'Finish the cars you are washing before closing your shift.';
    default:
      return e?.message || 'Something went wrong. Try again.';
  }
}

export const METHOD_LABEL: Record<string, string> = {
  cash: 'Cash',
  mtn: 'MTN Mobile Money',
  airtel: 'Airtel Money',
  points: 'Points',
  free: 'Free',
};

/** What is left to collect on a car: nothing when free, paid online or covered by points. */
export function amountToCollect(w: any): number {
  if (!w || w.is_redemption || w.paid_online_at) return 0;
  return Math.max(0, num(w.quoted_amount_ugx) - num(w.points_value_ugx));
}

export const cars = (n: number) => `${n} ${n === 1 ? 'car' : 'cars'}`;
