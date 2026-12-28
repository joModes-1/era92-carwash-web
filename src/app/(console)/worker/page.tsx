'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { Suspense, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/query';
import { Skeleton, cx, toast } from '@/components/ui';
import { METHOD_LABEL, friendlyError, useNow } from '@/features/worker/common';
import { OtherCarRow } from '@/features/worker/QueueParts';
import { TakePaymentSheet } from '@/features/client/PayDialog';
import { BookFlow } from '@/features/client/BookFlow';
import {
  CarPage, DoneToday, MoneyBoxes, NewRequestBar, OfferClosed, OfferPage, OffDutyCard, SectionTitle, TodayHero, WalkInRow,
  WashingNow, WeekRow, carsText, methodGroup,
} from '@/features/worker/HomeParts';

/**
 * The worker's home — a copy of the phone app's
 * (mobile/src/screens/worker/WorkerHome.tsx): the TODAY card, the week, the
 * cash to hand in and the money earned, the walk-in button, "Washing now"
 * (a row opens that car's page, where the slide to finish or the payment
 * lives) and "Done today". When a booking comes in, a bar rises from the
 * bottom with the seconds left; it opens the request page.
 *
 * At phone width it is the app. Wider screens (lg and up) add, by CSS only:
 * two columns, and "Others at the bay" under the walk-in button.
 *
 * A shift opens by itself in the background, as in the app: wash-done and
 * settle both need one on the server.
 */

const ACCOUNT = '/worker/earnings/';
const LEADERBOARD = '/worker/leaderboard/';

const minutesSince = (iso: string | undefined, now: number) =>
  iso ? Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000)) : null;

/** UGX still to collect on a car (0 when paid online, free or paid with points). */
const amountDueOf = (car: any) =>
  car.is_redemption || car.paid_online_at ? 0 : Number(car.quoted_amount_ugx) - Number(car.points_value_ugx || 0);

/** How the client said they will pay, in a line. */
function payLineOf(car: any): string {
  const due = amountDueOf(car);
  if (car.paid_online_at) return `Paid online by the client${car.online_payment_ref ? ` · ref ${car.online_payment_ref}` : ''}`;
  if (due > 0) {
    return METHOD_LABEL[car.declared_payment_method]
      ? `Client chose ${METHOD_LABEL[car.declared_payment_method]}`
      : car.walk_in
        ? 'Walk-in · tap Take payment'
        : "Client hasn't chosen how to pay yet";
  }
  return car.is_redemption ? (car.promo_key ? 'Free · 2-for-1 offer' : 'Free wash') : 'Paid with points';
}

export default function WorkerHome() {
  const { actor } = useAuth();
  const qc = useQueryClient();
  const now = useNow(1000);

  const queue = useApi(['worker', 'queue'], api.getQueue, { poll: 8000 });
  const earnings = useApi(['worker', 'earnings'], api.myEarnings);
  const wallet = useApi(['worker', 'wallet'], api.myWallet);

  // The shift opens by itself (and a close asked for is taken back), as in the app.
  const shiftChecked = useRef(false);
  useEffect(() => {
    if (shiftChecked.current) return;
    shiftChecked.current = true;
    (async () => {
      const shift: any = await api.getCurrentShift().catch(() => null);
      try {
        if (!shift) await api.openShift();
        else if (shift.status === 'pending_close') await api.reopenShift(shift.id);
      } catch {
        /* already open, no branch, or offline */
      }
    })();
  }, []);

  const q: any = queue.data || {};
  const dispatch = q.dispatch || {};
  const dutyOn = dispatch.on_duty !== false;
  const canAccept = dispatch.can_accept !== false;
  const myId = actor?.id;
  const mine = (list: any[]) => (list || []).filter((x) => x.started_by_worker_id === myId);
  const myCars = [...mine(q.washing).map((x) => ({ ...x, stage: 'washing' })), ...mine(q.ready).map((x) => ({ ...x, stage: 'ready' }))];
  const others = [
    ...((q.washing || []) as any[]).map((w) => ({ ...w, status: 'in_progress' })),
    ...((q.ready || []) as any[]).map((w) => ({ ...w, status: 'ready' })),
  ].filter((w) => w.started_by_worker_id !== myId);
  const doneToday: any[] = Array.isArray(q.done_today) ? q.done_today : [];
  // Count down on the server's clock: seconds_left was worked out when the queue loaded.
  const waiting = ((q.requested || []) as any[]).map((x) => {
    const total =
      x.requested_at && x.auto_assign_at
        ? Math.max(1, (new Date(x.auto_assign_at).getTime() - new Date(x.requested_at).getTime()) / 1000)
        : 45;
    const endsAt = x.seconds_left != null ? queue.dataUpdatedAt + Number(x.seconds_left) * 1000 : new Date(x.auto_assign_at).getTime();
    return { ...x, _endsAt: endsAt, _total: total };
  });

  const [carId, setCarId] = useState<string | null>(null);
  const [fullId, setFullId] = useState<string | null>(null);
  const [closed, setClosed] = useState<{ wash: any; taken: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [taking, setTaking] = useState<string | null>(null);
  const [paying, setPaying] = useState<any>(null);
  const [walkIn, setWalkIn] = useState(false);
  const [dutyBusy, setDutyBusy] = useState(false);

  const openPage = (fn: () => void) => {
    fn();
    window.scrollTo({ top: 0 });
  };

  // A request this worker had open has gone: if it is not now their own car,
  // say what happened to it. Checked once per queue load.
  const [seenAt, setSeenAt] = useState(0);
  const [lastSeen, setLastSeen] = useState<Map<string, any>>(() => new Map());
  if (queue.data && queue.dataUpdatedAt !== seenAt) {
    setSeenAt(queue.dataUpdatedAt);
    const ids = new Set(waiting.map((w) => w.id));
    if (fullId && !ids.has(fullId)) {
      const o = lastSeen.get(fullId);
      setFullId(null);
      if (o && !myCars.some((c) => c.id === fullId)) setClosed({ wash: o, taken: o._endsAt - queue.dataUpdatedAt > 3000 });
    }
    setLastSeen(new Map(waiting.filter(() => dutyOn).map((w) => [w.id, w])));
  }

  // Refresh as soon as a countdown reaches zero, rather than waiting for the next poll.
  const expired = waiting.filter((w) => w._endsAt <= now).length;
  const refetchQueue = queue.refetch;
  useEffect(() => {
    if (expired > 0) refetchQueue();
  }, [expired, refetchQueue]);

  // This week's cars and the cash owed only move when a car is settled.
  const refetchEarnings = earnings.refetch;
  const refetchWallet = wallet.refetch;
  useEffect(() => {
    refetchEarnings();
    refetchWallet();
  }, [doneToday.length, refetchEarnings, refetchWallet]);

  const reload = () => qc.invalidateQueries({ queryKey: ['worker'] });

  const finishWashing = async (car: any) => {
    setBusy(true);
    try {
      const r: any = await api.washDone(car.id);
      if (r?.auto_settled) toast('Already paid — the client paid in the app. The car is closed.');
    } catch (e: any) {
      toast(friendlyError(e), 'error');
    }
    await queue.refetch();
    setBusy(false);
  };

  const confirmPayment = async (car: any) => {
    setBusy(true);
    try {
      await api.settle(car.id, { unverified_reason: 'no_app', payment_method: car.declared_payment_method || 'cash' });
      toast('Payment confirmed — the car is settled.');
    } catch (e: any) {
      toast(friendlyError(e), 'error');
    }
    reload();
    setBusy(false);
  };

  const takeCar = async (id: string) => {
    setTaking(id);
    try {
      await api.acceptWash(id);
    } catch (e: any) {
      toast(friendlyError(e), 'error');
    }
    setFullId(null);
    await queue.refetch();
    setTaking(null);
  };

  const goOnDuty = async () => {
    setDutyBusy(true);
    try {
      await api.setDuty(true);
      reload();
    } catch (e: any) {
      toast(friendlyError(e), 'error');
    }
    setDutyBusy(false);
  };

  // What was taken today, from the cars finished today, and the commission they earned.
  const taken = { cash: 0, mobile: 0, commission: 0 };
  for (const r of doneToday) {
    const g = methodGroup(r.payment_method);
    if (g === 'cash') taken.cash += Number(r.amount_ugx || 0);
    else if (g === 'mobile') taken.mobile += Number(r.amount_ugx || 0);
    taken.commission += Number(r.worker_commission_ugx || 0);
  }
  const owes = Number((wallet.data as any)?.owes_ugx || 0);
  const commissionPct = Number((earnings.data as any)?.commission_pct || 0);
  const stageMinutes = (car: any) => minutesSince(car.stage === 'ready' ? car.wash_done_at : car.started_at, now);

  const whyNot = !dutyOn
    ? "You're off duty — switch duty on to take cars"
    : myCars[0]?.plate
      ? `Finish ${myCars[0].plate} first`
      : myCars[0]
        ? 'Finish your current car first'
        : 'A worker with fewer cars gets it first';

  const leftOf = (w: any) => Math.max(0, Math.ceil((w._endsAt - now) / 1000));
  const openCar = myCars.find((c) => c.id === carId) || null;
  const full = dutyOn ? waiting.find((w) => w.id === fullId) || null : null;
  const popup = dutyOn && !fullId && !carId && !closed ? waiting[0] || null : null;

  const dialogs = (
    <>
      {/* Take payment: the clients' own payment sheet, in the worker's hands (as in the app). */}
      <TakePaymentSheet
        wash={paying ? { ...paying, amount_due_ugx: amountDueOf(paying), branch_name: actor?.branch_name } : null}
        onClose={() => setPaying(null)}
        onDone={(method) => {
          const plate = paying?.plate;
          const due = amountDueOf(paying);
          setPaying(null);
          reload();
          toast(
            `${method === 'cash' ? 'Cash received' : 'Payment received'}. ${plate ? `${plate}: ` : ''}UGX ${due.toLocaleString('en-US')} by ${
              method === 'cash' ? 'cash' : method === 'airtel' ? 'Airtel Money' : 'MTN Mobile Money'
            }. The car is closed.`,
          );
        }}
      />
    </>
  );

  // ── The pages that open over the home, as on the phone ──
  // Walk-in: the clients' booking form, as the app's worker walk-in opens it.
  if (walkIn) {
    return (
      <Suspense fallback={null}>
        <BookFlow
          walkIn
          onExit={() => {
            setWalkIn(false);
            reload();
          }}
        />
      </Suspense>
    );
  }
  if (closed) {
    return <OfferClosed branch={actor?.branch_name || undefined}wash={closed.wash} taken={closed.taken} stats={dispatch.stats || null} onBack={() => setClosed(null)} />;
  }
  if (full) {
    return (
      <OfferPage
        wash={full}
        left={leftOf(full)}
        canTake={canAccept && dutyOn}
        why={whyNot}
        commissionPct={commissionPct}
        taking={taking === full.id}
        onTake={() => takeCar(full.id)}
        onPass={() => setFullId(null)}
      />
    );
  }
  if (openCar) {
    const due = amountDueOf(openCar);
    return (
      <>
        <CarPage
          car={openCar}
          minutes={stageMinutes(openCar)}
          stale={openCar.stage === 'ready' && !!openCar.stale}
          amountDue={due}
          paidOnline={!!openCar.paid_online_at}
          payLine={payLineOf(openCar)}
          commissionPct={commissionPct}
          busy={busy}
          onBack={() => setCarId(null)}
          onFinish={() => finishWashing(openCar)}
          onTakePayment={() => setPaying({ ...openCar, status: 'ready' })}
          onClose={() => confirmPayment(openCar)}
        />
        {dialogs}
      </>
    );
  }

  return (
    <div className={cx('mx-auto max-w-[480px] lg:max-w-[1100px] 2xl:max-w-[1300px]', popup && 'pb-28')}>
      {queue.isLoading ? (
        <div className="space-y-3.5">
          <Skeleton className="h-[170px] rounded-[24px]" />
          <Skeleton className="h-[58px] rounded-[24px]" />
          <Skeleton className="h-[88px] rounded-[22px]" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2 lg:items-start lg:gap-6">
          <div className="space-y-3.5">
            {!dutyOn ? <OffDutyCard onGoOnDuty={goOnDuty} busy={dutyBusy} /> : null}
            <TodayHero total={taken.cash + taken.mobile} cash={taken.cash} mobile={taken.mobile} />
            <WeekRow washes={Number((earnings.data as any)?.week?.washes || 0)} href={LEADERBOARD} />
            <MoneyBoxes owes={owes} earned={taken.commission} href={ACCOUNT} />
            <WalkInRow onClick={() => openPage(() => setWalkIn(true))} />

            {/* Wide screens only: who else is on the bay right now. */}
            <div className="hidden space-y-2.5 lg:block">
              <SectionTitle title="Others at the bay" meta={others.length ? carsText(others.length) : '0 cars'} />
              <div className="rounded-[24px] border border-line-soft bg-card px-4 py-1 shadow-[0_1px_2px_rgba(27,18,51,0.05)]">
                {others.length ? (
                  <div className="divide-y divide-line-soft">
                    {others.map((w) => (
                      <OtherCarRow key={w.id} wash={w} />
                    ))}
                  </div>
                ) : (
                  <p className="py-4 text-[13px] font-medium text-ink-500">No other cars being washed right now.</p>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-3.5">
            <WashingNow list={myCars} minutesOf={stageMinutes} onOpen={(car) => openPage(() => setCarId(car.id))} />
            <DoneToday rows={doneToday} seeAllHref={ACCOUNT} />
          </div>
        </div>
      )}

      {/* ── A booking has come in: tap for its page ── */}
      {popup ? (
        <div className="fixed inset-x-5 bottom-5 z-20 lg:left-auto lg:right-8 lg:w-[420px]">
          <NewRequestBar wash={popup} count={waiting.length} left={leftOf(popup)} total={popup._total} onOpen={() => openPage(() => setFullId(popup.id))} />
        </div>
      ) : null}

      {dialogs}
    </div>
  );
}
