'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { Clock, Droplets, Hand, Sparkles, Timer, User } from 'lucide-react';
import { count, minutes, num, timeOnly, ugx } from '@/lib/format';
import { Button, Card, Chip, cx } from '@/components/ui';
import { ArtImage } from '@/features/client/art';
import { METHOD_LABEL, amountToCollect } from './common';

/** A number plate as it looks on the car — a quiet chip, not a loud outlined badge. */
export function Plate({ text, big }: { text: string; big?: boolean }) {
  return (
    <span
      className={cx(
        'tnum inline-flex max-w-full items-center whitespace-nowrap rounded-md border border-ink-200 bg-card font-bold tracking-wide text-ink-900 shadow-sm',
        big ? 'px-3 py-1 text-[17px]' : 'px-2 py-0.5 text-[13px]',
      )}
    >
      {text}
    </span>
  );
}

function payWord(w: any) {
  if (w.paid_online_at) return 'Paid online';
  if (w.is_redemption) return w.promo_key ? 'Free · 2-for-1' : 'Free wash';
  if (num(w.points_value_ugx) > 0 && amountToCollect(w) === 0) return 'Paid with points';
  return METHOD_LABEL[w.declared_payment_method] ? `Client chose ${METHOD_LABEL[w.declared_payment_method]}` : w.walk_in ? 'Walk-in' : 'Payment not chosen yet';
}

/**
 * A booking nobody has taken: the car, what it pays, and the accept window
 * running down. Accept is greyed with the reason when this worker can't take it.
 */
export function OfferCard({
  wash: w,
  left,
  total,
  canTake,
  why,
  taking,
  onTake,
}: {
  wash: any;
  left: number;
  total: number;
  canTake: boolean;
  why: string;
  taking: boolean;
  onTake: () => void;
}) {
  const pct = Math.max(0, Math.min(1, left / Math.max(1, total)));
  const urgent = left <= 10;
  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <ArtImage name={w.service_name} className="h-14 w-20 shrink-0 rounded-xl bg-ink-25 p-1" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-soft px-1.5 py-0.5 text-[11px] font-bold text-soft-text tnum">{w.job_no}</span>
            {w.plate && <Plate text={w.plate} />}
          </div>
          <div className="mt-1 truncate text-[15px] font-bold text-ink-900">
            {w.service_name} · {w.vehicle_class_name}
          </div>
          <div className="text-[12px] text-ink-500">
            {[w.vehicle_color, w.client_name, payWord(w)].filter(Boolean).join(' · ')}
          </div>
        </div>
        <div className="text-right">
          <div className="tnum text-[15px] font-bold text-ink-900">{w.is_redemption ? 'Free' : ugx(w.quoted_amount_ugx)}</div>
          {num(w.worker_points_to_award) > 0 && <div className="text-[12px] font-semibold text-soft-text">+{count(w.worker_points_to_award)} pts</div>}
        </div>
      </div>

      <div className="mt-3">
        <div className="mb-1 flex items-center justify-between text-[12px] font-semibold">
          <span className={cx('inline-flex items-center gap-1', urgent ? 'text-error-text' : 'text-ink-600')}>
            <Timer className="size-3.5" />
            {left > 0 ? `${left}s to take it` : 'Assigning…'}
          </span>
          {num(w.others_seeing) > 0 && <span className="text-ink-500">{w.others_seeing} others see it</span>}
        </div>
        <div className="h-1.5 rounded-full bg-soft-track">
          <div className={cx('h-1.5 rounded-full transition-all', urgent ? 'bg-error' : 'bg-grad-action')} style={{ width: `${pct * 100}%` }} />
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-[12px] text-ink-500">{canTake ? `Waiting ${minutes(w.elapsed_minutes)}` : why}</span>
        <Button size="sm" onClick={onTake} loading={taking} disabled={!canTake || left <= 0} icon={<Hand className="size-4" />}>
          Take this car
        </Button>
      </div>
    </Card>
  );
}

/** The car this worker is on: its stage, how long, and the one action for it. */
export function MyCarCard({
  wash: w,
  stageMinutes,
  busy,
  onDone,
  onSettle,
}: {
  wash: any;
  stageMinutes: number;
  busy: boolean;
  onDone: () => void;
  onSettle: () => void;
}) {
  const ready = w.status === 'ready';
  const due = amountToCollect(w);
  const stale = ready && !!w.stale;
  return (
    <Card className={cx('overflow-hidden', ready ? 'ring-2 ring-tint-success-fg/40' : 'ring-2 ring-tint-warning-fg/30')}>
      <div className="flex items-center justify-between gap-2 px-5 pt-5">
        <Chip tone={ready ? 'success' : 'warning'} dot>
          {ready ? 'Ready to settle' : 'Washing'}
        </Chip>
        <span className={cx('tnum inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-semibold', stale ? 'text-error-text' : 'text-ink-600')}>
          <Clock className="size-3.5" /> {minutes(stageMinutes)}
        </span>
      </div>
      {stale && <div className="px-5 pt-2 text-[12px] font-semibold text-error-text">Waiting too long. Collect payment and close this car.</div>}
      <div className="mx-5 mt-4 flex items-center gap-4 rounded-2xl bg-ink-25 p-4">
        <ArtImage name={w.service_name} className="h-16 w-24 shrink-0" />
        <div className="min-w-0">
          {w.plate ? <Plate text={w.plate} big /> : <span className="text-[15px] font-bold text-ink-700">No plate given</span>}
          <div className="mt-1.5 text-[14px] font-bold text-ink-900">
            {w.vehicle_class_name} · {w.service_name}
          </div>
          <div className="text-[12px] text-ink-500">
            {[w.job_no, w.vehicle_color, w.walk_in ? 'Walk-in' : w.client_name].filter(Boolean).join(' · ')}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 px-5 py-4">
        <div>
          <div className="text-[12px] font-semibold text-ink-500">{ready ? 'Collect' : 'You collect'}</div>
          <div className="tnum text-[20px] font-bold text-ink-900">{due > 0 ? ugx(due) : 'Nothing'}</div>
          <div className="text-[12px] text-ink-600">{payWord(w)}</div>
        </div>
        <div className="text-right">
          <div className="text-[12px] font-semibold text-ink-500">You earn</div>
          <div className="tnum text-[20px] font-bold text-soft-text">
            {num(w.worker_points_to_award) > 0 ? `+${count(w.worker_points_to_award)} pts` : '—'}
          </div>
        </div>
      </div>
      <div className="border-t border-line-soft px-5 py-4">
        {ready ? (
          <Button variant="success" className="w-full" onClick={onSettle}>
            {due > 0 ? `Settle · ${ugx(due)}` : 'Close this car'}
          </Button>
        ) : (
          <Button className="w-full" onClick={onDone} loading={busy} icon={<Sparkles className="size-4" />}>
            Wash done
          </Button>
        )}
      </div>
    </Card>
  );
}

/** Another worker's car at the bay, as one quiet row. */
export function OtherCarRow({ wash: w }: { wash: any }) {
  const ready = w.status === 'ready';
  return (
    <div className="flex items-center gap-3 py-2.5">
      <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-lg', ready ? 'bg-tint-success text-tint-success-fg' : 'bg-tint-warning text-tint-warning-fg')}>
        {ready ? <Clock className="size-4" /> : <Droplets className="size-4" />}
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px] font-semibold text-ink-900">
          {w.plate || w.job_no} <span className="font-normal text-ink-500">· {w.vehicle_class_name}</span>
        </div>
        <div className="flex items-center gap-1 truncate text-[12px] text-ink-500">
          <User className="size-3" /> {w.worker_name} · {ready ? `ready ${minutes(w.elapsed_minutes)}` : `washing ${minutes(w.elapsed_minutes)}`}
        </div>
      </div>
      <Chip tone={ready ? (w.stale ? 'error' : 'success') : 'warning'}>{ready ? (w.stale ? 'Waiting long' : 'Ready') : 'Washing'}</Chip>
    </div>
  );
}

/** One finished car in "Done today". */
export function DoneRow({ wash: w }: { wash: any }) {
  const mine = num(w.worker_commission_ugx);
  return (
    <div className="flex items-center gap-3 py-2.5">
      <ArtImage name={w.service_name} className="h-8 w-11 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px] font-semibold text-ink-900">{w.plate || w.job_no}</div>
        <div className="truncate text-[12px] text-ink-500">{[w.vehicle_class_name, w.service_name, timeOnly(w.settled_at)].filter(Boolean).join(' · ')}</div>
      </div>
      <div className="text-right">
        <div className={cx('tnum text-[14px] font-bold', mine > 0 ? 'text-success-text' : 'text-ink-900')}>
          {mine > 0 ? `+${ugx(mine)}` : ugx(w.amount_ugx)}
        </div>
        {w.walk_in ? (
          <span className="text-[11px] font-semibold text-ink-500">Walk-in</span>
        ) : num(w.worker_points_to_award) > 0 ? (
          <span className="text-[11px] font-semibold text-soft-text">+{count(w.worker_points_to_award)} pts</span>
        ) : null}
      </div>
    </div>
  );
}
