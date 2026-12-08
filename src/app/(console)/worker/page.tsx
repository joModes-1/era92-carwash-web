'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Plus, Power } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/query';
import { dateTime, num, timeOnly, ugx } from '@/lib/format';
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, PageHeader, Skeleton, Toggle, cx, toast } from '@/components/ui';
import { ArtImage } from '@/features/client/art';
import { cars, friendlyError, useNow } from '@/features/worker/common';
import { DoneRow, MyCarCard, OfferCard, OtherCarRow } from '@/features/worker/QueueParts';
import { SettleDialog } from '@/features/worker/SettleDialog';
import { WalkInDialog } from '@/features/worker/WalkInDialog';

/**
 * The worker's desk view of the bay (WorkerHome on the phone): today's work
 * first, then the board — cars waiting to be taken, the worker's own cars
 * with their one action each, everyone else's cars — and what was done today.
 */
export default function WorkerHome() {
  const { actor } = useAuth();
  const qc = useQueryClient();
  const now = useNow(1000);

  const queue = useApi(['worker', 'queue'], api.getQueue, { poll: 8000 });
  const shift = useApi(['worker', 'shift'], api.getCurrentShift, { poll: 60_000 });
  const earnings = useApi(['worker', 'earnings'], api.myEarnings);
  const wallet = useApi(['worker', 'wallet'], api.myWallet);

  const q = queue.data || {};
  const dispatch = q.dispatch || {};
  const onDuty = dispatch.on_duty !== false;
  const canAccept = dispatch.can_accept !== false;
  const myId = actor?.id;
  // The queue sends washing and ready cars in separate lists and its rows carry no status of their own, so mark each
  // car with the list it came from: the cards use it to show Washing or Ready and to offer Wash done or Settle.
  const onTheBay = [
    ...((q.washing || []) as any[]).map((w) => ({ ...w, status: 'in_progress' })),
    ...((q.ready || []) as any[]).map((w) => ({ ...w, status: 'ready' })),
  ];
  const mine = onTheBay.filter((w) => w.started_by_worker_id === myId);
  const others = onTheBay.filter((w) => w.started_by_worker_id !== myId);
  const doneToday = (q.done_today || []) as any[];
  const total = num(dispatch.accept_window_seconds) || 60;
  const offers = ((q.requested || []) as any[]).map((w) => ({
    ...w,
    _endsAt: queue.dataUpdatedAt + num(w.seconds_left) * 1000,
  }));

  // Refresh as soon as a countdown runs out, rather than leaving "Assigning…"
  // up until the next poll.
  const expired = offers.filter((w) => w._endsAt <= now).length;
  const refetchQueue = queue.refetch;
  useEffect(() => {
    if (expired > 0) refetchQueue();
  }, [expired, refetchQueue]);

  // Today's totals move only when a car is settled.
  const refetchEarnings = earnings.refetch;
  const refetchWallet = wallet.refetch;
  useEffect(() => {
    refetchEarnings();
    refetchWallet();
  }, [doneToday.length, refetchEarnings, refetchWallet]);

  const sh = shift.data;
  const shiftOpen = sh?.status === 'open';

  const [taking, setTaking] = useState<string | null>(null);
  const [doneBusy, setDoneBusy] = useState<string | null>(null);
  const [settling, setSettling] = useState<any>(null);
  const [walkIn, setWalkIn] = useState(false);
  const [dutyBusy, setDutyBusy] = useState(false);

  const refresh = () => qc.invalidateQueries({ queryKey: ['worker'] });

  const take = async (id: string) => {
    setTaking(id);
    try {
      await api.acceptWash(id);
      toast('Car is yours — start washing');
    } catch (e: any) {
      toast(friendlyError(e), 'error');
    }
    await queue.refetch();
    setTaking(null);
  };

  const washDone = async (id: string) => {
    setDoneBusy(id);
    try {
      await api.washDone(id);
      toast('Marked ready — the client has been told');
    } catch (e: any) {
      toast(friendlyError(e), 'error');
    }
    await queue.refetch();
    setDoneBusy(null);
  };

  const toggleDuty = async (on: boolean) => {
    setDutyBusy(true);
    try {
      await api.setDuty(on);
      toast(on ? "You're on duty — cars will be offered to you" : "You're off duty");
      refresh();
    } catch (e: any) {
      toast(friendlyError(e), 'error');
    }
    setDutyBusy(false);
  };

  const why = !onDuty
    ? "You're off duty — switch duty on to take cars"
    : !shiftOpen
      ? 'Open your shift to take cars'
      : mine.length
        ? 'Finish your current car first'
        : 'A worker with fewer cars gets it first';

  return (
    <div>
      <PageHeader
        title="Car queue"
        sub={`${actor?.branch_name || 'Your branch'} · ${num(dispatch.workers_online) || 0} on duty`}
        actions={
          <>
            <label className="flex h-10 items-center gap-2.5 rounded-xl bg-card px-3.5 text-[14px] font-semibold text-ink-800 shadow-card">
              <span className={cx('size-2 rounded-full', onDuty ? 'bg-success' : 'bg-ink-300')} />
              {onDuty ? 'On duty' : 'Off duty'}
              <Toggle checked={onDuty} onChange={toggleDuty} disabled={dutyBusy || queue.isLoading} label="On duty" />
            </label>
            <Button icon={<Plus className="size-4" />} onClick={() => setWalkIn(true)}>
              Walk-in
            </Button>
          </>
        }
      />

      <TodayStrip earnings={earnings.data} doneCount={doneToday.length} owes={num(wallet.data?.owes_ugx)} shift={sh} shiftLoading={shift.isLoading} />

      {queue.error ? (
        <Card className="mt-6">
          <ErrorState error={queue.error} onRetry={queue.refetch} />
        </Card>
      ) : (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Waiting for a worker */}
            <section>
              <ColumnTitle title="Waiting for a worker" meta={offers.length ? cars(offers.length) : undefined} />
              <div className="space-y-3">
                {queue.isLoading ? (
                  <Skeleton className="h-44 rounded-[18px]" />
                ) : offers.length ? (
                  offers.map((w) => (
                    <OfferCard
                      key={w.id}
                      wash={w}
                      left={Math.max(0, Math.ceil((w._endsAt - now) / 1000))}
                      total={total}
                      canTake={canAccept && onDuty && shiftOpen}
                      why={why}
                      taking={taking === w.id}
                      onTake={() => take(w.id)}
                    />
                  ))
                ) : (
                  <Card>
                    <EmptyState title="No bookings waiting" sub={onDuty ? 'New app bookings show up here with a timer to take them.' : "You're off duty."} />
                  </Card>
                )}
              </div>
            </section>

            {/* Everyone else + done today */}
            <section className="space-y-6">
              <div>
                <ColumnTitle title="Others at the bay" meta={others.length ? cars(others.length) : undefined} />
                <Card className="px-5 py-2">
                  {queue.isLoading ? (
                    <Skeleton className="my-3 h-24" />
                  ) : others.length ? (
                    <div className="divide-y divide-line-soft">
                      {others.map((w) => (
                        <OtherCarRow key={w.id} wash={w} />
                      ))}
                    </div>
                  ) : (
                    <p className="py-4 text-[13px] text-ink-600">No other cars being washed right now.</p>
                  )}
                </Card>
              </div>
              <div>
                <ColumnTitle
                  title="Done today"
                  meta={
                    doneToday.length
                      ? `${cars(doneToday.length)} · ${(() => {
                          const earned = doneToday.reduce((t, r) => t + num(r.worker_commission_ugx), 0);
                          return earned > 0 ? `you earned ${ugx(earned)}` : ugx(doneToday.reduce((t, r) => t + num(r.amount_ugx), 0));
                        })()}`
                      : undefined
                  }
                />
                <Card className="px-5 py-2">
                  {doneToday.length ? (
                    <div className="divide-y divide-line-soft">
                      {[...doneToday].reverse().map((w) => (
                        <DoneRow key={w.id} wash={w} />
                      ))}
                    </div>
                  ) : (
                    <p className="py-4 text-[13px] text-ink-600">Cars you settle today show up here.</p>
                  )}
                </Card>
              </div>
            </section>
          </div>

          {/* Your cars: its own full-width row, cards side by side instead of stacked */}
          <section>
            <ColumnTitle title="Your cars" meta={mine.length ? cars(mine.length) : undefined} />
            {mine.length ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {mine.map((w) => (
                  <div key={w.id}>
                    <MyCarCard
                      wash={w}
                      stageMinutes={Math.max(0, Math.floor((now - new Date(w.status === 'ready' ? w.wash_done_at : w.started_at).getTime()) / 60000))}
                      busy={doneBusy === w.id}
                      onDone={() => washDone(w.id)}
                      onSettle={() => setSettling(w)}
                    />
                  </div>
                ))}
              </div>
            ) : queue.isLoading ? (
              <Skeleton className="h-72 rounded-[18px]" />
            ) : (
              <NextCarCard
                onDuty={onDuty}
                shiftOpen={shiftOpen}
                waiting={offers.length}
                canAccept={canAccept}
                online={num(dispatch.workers_online)}
                onDutyOn={() => toggleDuty(true)}
                onWalkIn={() => setWalkIn(true)}
              />
            )}
          </section>
        </div>
      )}

      <SettleDialog wash={settling} onClose={() => setSettling(null)} />
      <WalkInDialog open={walkIn} onClose={() => setWalkIn(false)} />
    </div>
  );
}

function ColumnTitle({ title, meta }: { title: string; meta?: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between gap-3">
      <h2 className="text-[16px] font-bold text-ink-900">{title}</h2>
      {meta && <span className="tnum text-[13px] font-semibold text-ink-500">{meta}</span>}
    </div>
  );
}

/** "Your next car" with no car on: where the worker stands, and the walk-in button. */
function NextCarCard({
  onDuty,
  shiftOpen,
  waiting,
  canAccept,
  online,
  onDutyOn,
  onWalkIn,
}: {
  onDuty: boolean;
  shiftOpen: boolean;
  waiting: number;
  canAccept: boolean;
  online: number;
  onDutyOn: () => void;
  onWalkIn: () => void;
}) {
  const othersOn = Math.max(0, online - 1);
  const title = !onDuty
    ? "You're off duty"
    : !shiftOpen
      ? 'Open your shift to start'
      : waiting > 0 && canAccept
        ? 'A car is waiting for you'
        : waiting > 0
          ? 'Others go first'
          : "You're ready for the next car";
  const sub = !onDuty
    ? "You won't be offered cars until you're back on."
    : !shiftOpen
      ? 'Your shift opens from the strip above.'
      : waiting > 0 && canAccept
        ? 'Take it from the list before the timer runs out.'
        : waiting > 0
          ? 'A worker with fewer cars gets the waiting one. Add a walk-in meanwhile.'
          : othersOn === 0
            ? "App bookings come straight to you — you're the only one on site."
            : `App bookings come straight to you · you + ${othersOn} on site.`;
  return (
    <Card className="p-6 text-center">
      <ArtImage name="Full car wash" dim={!onDuty} className="mx-auto h-24 w-48" />
      <div className="mt-3 text-[16px] font-bold text-ink-900">{title}</div>
      <p className="mx-auto mt-1 max-w-xs text-[13px] text-ink-600">{sub}</p>
      {onDuty ? (
        <Button className="mt-4" icon={<Plus className="size-4" />} onClick={onWalkIn}>
          Add a walk-in car
        </Button>
      ) : (
        <Button className="mt-4" variant="success" icon={<Power className="size-4" />} onClick={onDutyOn}>
          Go on duty
        </Button>
      )}
    </Card>
  );
}

/** "Earnings first": today's cars and money, the week, cash held, and the shift. */
function TodayStrip({
  earnings,
  doneCount,
  owes,
  shift,
  shiftLoading,
}: {
  earnings: any;
  doneCount: number;
  owes: number;
  shift: any;
  shiftLoading: boolean;
}) {
  const qc = useQueryClient();
  const [confirmClose, setConfirmClose] = useState(false);
  const [busy, setBusy] = useState(false);
  const washes = earnings ? num(earnings.today?.washes) : doneCount;
  const earned = num(earnings?.today?.earned_ugx);
  const paysCommission = num(earnings?.commission_pct) > 0;

  // The bar aims at the worker's usual day first, then their best (TodayCard).
  const rows = ((earnings?.daily || []) as any[]).map((d) => num(d.washes));
  const past = washes > 0 ? rows.slice(0, -1) : rows;
  const usual = past.length ? Math.max(1, Math.round(past.reduce((a, b) => a + b, 0) / past.length)) : 0;
  const best = Math.max(0, ...past);
  const goal =
    washes === 0
      ? { fill: 0, text: usual > 0 ? `Your first car starts the count. A usual day is ${cars(usual)}.` : 'Your first car starts the count.' }
      : usual === 0 || washes > best
        ? { fill: 1, text: usual === 0 ? 'Good start — keep going.' : 'Your best day in two weeks — keep going.' }
        : washes < usual
          ? { fill: washes / usual, text: `${cars(usual - washes)} more to reach your usual day (${usual}).` }
          : { fill: washes / (best + 1), text: `Past your usual day. ${cars(best - washes + 1)} more beats your best (${best}).` };

  const act = async (fn: () => Promise<any>, msg: string) => {
    setBusy(true);
    try {
      await fn();
      toast(msg);
      qc.invalidateQueries({ queryKey: ['worker'] });
    } catch (e: any) {
      toast(friendlyError(e), 'error');
    }
    setBusy(false);
    setConfirmClose(false);
  };

  return (
    <div className="bg-grad-strip grid grid-cols-1 gap-6 rounded-[22px] p-6 text-white shadow-card md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
      <Link href="/worker/earnings/" className="group block">
        <div className="flex items-center gap-1 text-[13px] font-semibold text-white/75">
          Today <ChevronRight className="size-3.5 transition group-hover:translate-x-0.5" />
        </div>
        <div className="tnum mt-1 text-[34px] font-bold leading-none">{paysCommission ? ugx(earned) : cars(washes)}</div>
        <div className="mt-1 text-[13px] text-white/80">{paysCommission ? `earned · ${cars(washes)} washed` : 'washed today'}</div>
        <div className="mt-3 h-1.5 rounded-full bg-white/20">
          <div className="h-1.5 rounded-full bg-card" style={{ width: `${Math.round(goal.fill * 100)}%` }} />
        </div>
        <div className="mt-1.5 text-[12px] text-white/80">{goal.text}</div>
      </Link>

      <div>
        <div className="text-[13px] font-semibold text-white/75">This week</div>
        <div className="tnum mt-1 text-[24px] font-bold">{cars(num(earnings?.week?.washes))}</div>
        <div className="tnum text-[13px] text-white/80">
          {paysCommission ? `${ugx(earnings?.week?.earned_ugx)} earned` : `${cars(num(earnings?.month?.washes))} this month`}
        </div>
      </div>

      <Link href="/worker/earnings/" className="block">
        <div className="text-[13px] font-semibold text-white/75">Cash to hand in</div>
        <div className="tnum mt-1 text-[24px] font-bold">{owes > 0 ? ugx(owes) : 'All handed in'}</div>
        <div className="text-[13px] text-white/80">{owes > 0 ? 'Give it to your manager' : 'Nothing owed'}</div>
      </Link>

      <div>
        <div className="text-[13px] font-semibold text-white/75">Shift</div>
        {shiftLoading ? (
          <Skeleton className="mt-2 h-8 w-32 bg-white/20" />
        ) : !shift ? (
          <>
            <div className="mt-1 text-[16px] font-bold">Not started</div>
            <button
              disabled={busy}
              onClick={() => act(api.openShift, 'Shift opened')}
              className="mt-2 inline-flex h-9 cursor-pointer items-center rounded-lg bg-card px-4 text-[13px] font-bold text-violet-700 transition hover:brightness-95 disabled:opacity-60"
            >
              Open shift
            </button>
          </>
        ) : shift.status === 'pending_close' ? (
          <>
            <div className="mt-1 text-[16px] font-bold">Waiting for your manager</div>
            <div className="text-[12px] text-white/80">They count the cash and close it.</div>
            <button
              disabled={busy}
              onClick={() => act(() => api.reopenShift(shift.id), 'Shift reopened')}
              className="mt-2 inline-flex h-9 cursor-pointer items-center rounded-lg bg-white/15 px-4 text-[13px] font-bold text-white transition hover:bg-white/25 disabled:opacity-60"
            >
              Reopen shift
            </button>
          </>
        ) : (
          <>
            <div className="mt-1 text-[16px] font-bold">Open since {timeOnly(shift.opened_at)}</div>
            <div className="tnum text-[12px] text-white/80">
              {num(shift.expected_cash_ugx) > 0 ? `${ugx(shift.expected_cash_ugx)} cash expected` : `Opened ${dateTime(shift.opened_at)}`}
            </div>
            <button
              disabled={busy}
              onClick={() => setConfirmClose(true)}
              className="mt-2 inline-flex h-9 cursor-pointer items-center rounded-lg bg-white/15 px-4 text-[13px] font-bold text-white transition hover:bg-white/25 disabled:opacity-60"
            >
              Request close
            </button>
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirmClose}
        onClose={() => setConfirmClose(false)}
        onConfirm={() => act(() => api.requestCloseShift(shift.id), 'Close requested — hand your cash to your manager')}
        loading={busy}
        title="End your shift?"
        body="Your manager counts the cash you hold and closes the shift. You can reopen it until they do."
        confirmLabel="Request close"
      />
    </div>
  );
}
