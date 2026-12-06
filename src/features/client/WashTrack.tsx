'use client';

import { Check } from 'lucide-react';
import { cx } from '@/components/ui';

const STEPS = [
  { key: 'requested', label: 'Booked' },
  { key: 'in_progress', label: 'Washing' },
  { key: 'ready', label: 'Ready' },
  { key: 'settled', label: 'Paid' },
];

/** Where a car is: Booked → Washing → Ready → Paid, the current step lit. */
export function WashTrack({ status }: { status?: string | null }) {
  const at = Math.max(0, STEPS.findIndex((s) => s.key === status));
  return (
    <ol className="flex items-center" aria-label={`Progress: ${STEPS[at].label}`}>
      {STEPS.map((s, i) => {
        const done = i < at || status === 'settled';
        const current = i === at && status !== 'settled';
        return (
          <li key={s.key} className={cx('flex items-center', i < STEPS.length - 1 && 'flex-1')}>
            <div className="flex flex-col items-center gap-1.5">
              <span
                className={cx(
                  'flex size-8 items-center justify-center rounded-full text-[12px] font-bold tnum transition',
                  done && 'bg-grad-action text-white',
                  current && 'bg-soft text-soft-text ring-4 ring-violet-100',
                  !done && !current && 'bg-ink-50 text-ink-500',
                )}
              >
                {done ? <Check className="size-4" strokeWidth={3} /> : i + 1}
              </span>
              <span
                className={cx(
                  'text-[12px] font-semibold whitespace-nowrap',
                  current ? 'text-soft-text' : done ? 'text-ink-800' : 'text-ink-500',
                )}
              >
                {s.label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <span className={cx('mx-2 mb-6 h-1 flex-1 rounded-full', i < at ? 'bg-grad-action' : 'bg-soft-track')} />
            )}
          </li>
        );
      })}
    </ol>
  );
}
