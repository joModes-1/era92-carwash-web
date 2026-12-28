'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Zap } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { Card, CardHeader, Toggle, cx, toast } from '@/components/ui';

/**
 * A worker's duty switch, on their Profile — a copy of the app's
 * (mobile/src/screens/worker/DutyCard.tsx). Workers have no Settings page.
 * On duty: cars from the app come to them. Off: none until they are back on;
 * a car they are already washing stays theirs.
 */
export function DutyCard() {
  const qc = useQueryClient();
  // The queue says whether this worker is on duty (as the worker home reads it).
  const queue = useApi(['worker', 'queue'], api.getQueue);
  const server = (queue.data as any)?.dispatch?.on_duty;
  const [pending, setPending] = useState<boolean | null>(null);
  const known = typeof server === 'boolean' || queue.isSuccess;
  const onDuty = pending ?? server !== false;

  const change = async (next: boolean) => {
    setPending(next);
    try {
      await api.setDuty(next);
      await qc.invalidateQueries({ queryKey: ['worker'] });
    } catch (e: any) {
      toast(e?.message || 'Could not change duty. Try again.', 'error');
    }
    setPending(null);
  };

  return (
    <Card>
      <CardHeader title="Duty" />
      <div className="px-5 pb-5">
        <div className="flex items-center gap-3 rounded-xl border border-line-soft px-4 py-3">
          <span className={cx('flex size-10 shrink-0 items-center justify-center rounded-xl', onDuty ? 'bg-success-soft text-success' : 'bg-ink-50 text-ink-500')}>
            <Zap className="size-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-semibold text-ink-900">{onDuty ? 'On duty' : 'Off duty'}</div>
            <div className="text-[12px] text-ink-500">{onDuty ? 'Cars from the app come to you' : "No new cars until you're back on"}</div>
          </div>
          <Toggle checked={onDuty} onChange={change} disabled={!known || pending !== null} label="On duty" />
        </div>
        <p className="mt-2 text-[13px] leading-[18px] text-ink-500">
          Switch off when you&apos;re on a break or finished for the day. A car you&apos;re already washing stays with you.
        </p>
      </div>
    </Card>
  );
}
