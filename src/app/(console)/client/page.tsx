'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction, useApi } from '@/lib/query';
import { num } from '@/lib/format';
import { Card, ConfirmDialog, EmptyState, ErrorState, Skeleton, toast } from '@/components/ui';
import { PayDialog, readyToPay } from '@/features/client/PayDialog';
import { ReceiptPanel } from '@/features/client/ReceiptPanel';
import { TopBarRight } from '@/components/shell/AppShell';
import {
  HomeTopBar, PointsPill, PromoCard, PromptRow, RecentRow, RewardsBanner, ScanBar, ServiceTile, WashTracker,
} from '@/features/client/HomeParts';

/**
 * The client's home — a copy of the phone app's
 * (mobile/src/screens/client/ClientHome.tsx): the points pill, the
 * "Points by wash" strip, one track per car on the go, the service tiles,
 * "Scan to wash", "Recent washes" with the points row, and the 2-for-1 offer.
 *
 * At phone width it is the app. Wider screens (lg and up) add, by CSS only:
 * two columns (booking on the left, washes and the offer on the right),
 * a white card round each car's track, and an "All washes" link.
 *
 * "Scan to wash" and the tiles open the booking page's scan screen (a tile
 * carries its service along); the branch line opens "Choose a branch" there.
 */

const BOOK = '/client/book/';
const POINTS = '/client/points/';

const compactUgx = (n: number) => {
  if (n >= 1_000_000) {
    const m = n / 1_000_000;
    return `${m % 1 === 0 ? m : m.toFixed(1)}M`;
  }
  if (n >= 1_000) {
    const k = n / 1_000;
    return `${k % 1 === 0 ? k : k.toFixed(1)}K`;
  }
  return String(n);
};

/** "May 14 at 10:20 AM", as on the app's rows. */
function dateLabel(iso?: string) {
  const d = iso ? new Date(iso) : new Date();
  const day = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${day} at ${time}`;
}

const TILE_ORDER = ['full', 'interior', 'heavy', 'bike'];

export default function ClientHome() {
  const { actor } = useAuth();
  const router = useRouter();
  const active = useApi(['client', 'active'], api.clientActiveList, { poll: 8000 });
  const history = useApi(['client', 'history'], api.clientHistory);
  const points = useApi(['client', 'points'], api.clientPoints);
  const promo = useApi(['client', 'promo'], api.clientPromo);
  const prices = useApi(['client', 'prices'], api.clientPrices);

  const activeList = useMemo(() => ((active.data || []) as any[]), [active.data]);
  const [payId, setPayId] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [receipt, setReceipt] = useState<any>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);

  // The payment prompt opens by itself once per car that is washed and owes
  // money with no method chosen — the way the phone app's sheet pops up.
  const autoPrompt = activeList.find((w) => readyToPay(w) && !w.declared_payment_method && !dismissed.includes(w.id));
  const payWash = (payId ? activeList.find((w) => w.id === payId) : null) || autoPrompt || null;
  const closePay = () => {
    if (payWash) setDismissed((d) => [...d, payWash.id]);
    setPayId(null);
  };

  const cancel = useAction((id: string) => api.cancelBookingRequest(id), {
    invalidate: [['client']],
    success: (r: any) =>
      num(r?.points_refunded) > 0
        ? `Booking cancelled. Your ${num(r.points_refunded).toLocaleString('en-US')} points are back in your account.`
        : 'Booking cancelled. You can book again any time.',
    onSuccess: () => setCancelId(null),
  });

  // A car that leaves the active list has been paid (or closed): say so and
  // refresh history and points. A car that turns ready with nothing to pay is
  // announced too (one that owes money opens the payment prompt instead).
  const prev = useRef<Map<string, any> | null>(null);
  const refetchHistory = history.refetch;
  const refetchPoints = points.refetch;
  useEffect(() => {
    if (!active.data) return;
    const now = new Map(activeList.map((w) => [w.id, w]));
    if (prev.current) {
      const gone = [...prev.current.values()].filter((w) => !now.has(w.id));
      if (gone.length) {
        toast(gone.length > 1 ? 'Your cars are paid and done. Thank you!' : `${gone[0].job_no} is paid and done. Thank you!`);
        refetchHistory();
        refetchPoints();
      }
      const nowReady = activeList.filter((w) => w.status === 'ready' && prev.current!.get(w.id)?.status === 'in_progress');
      if (nowReady.length && !nowReady.some(readyToPay)) {
        const allFree = nowReady.every((w) => w.is_redemption);
        toast(
          `${nowReady.length > 1 ? 'Your cars are ready' : 'Your car is ready'}. ${
            allFree ? 'Nothing to pay — just collect it.' : 'Head to the bay to collect it.'
          }`,
        );
      }
    }
    prev.current = now;
  }, [active.data, activeList, refetchHistory, refetchPoints]);

  const p = points.data as any;
  const worth = num(p?.worth_ugx);
  const balance = num(p?.balance);
  const firstName = (actor?.full_name || '').split(' ')[0] || 'Customer';

  // The four tiles, in the app's order; Engine wash takes the first place
  // only when the branch has no Full car wash.
  const firstClass = ((prices.data as any)?.vehicle_classes || [])[0];
  const tiles = useMemo(() => {
    const list = ((firstClass?.services || []) as any[]).filter((s) => s.has_price);
    const hasFull = list.some((s) => /full/i.test(s.name || ''));
    const rank = (name: string) => {
      const n = (name || '').toLowerCase();
      if (n.includes('engine') && !hasFull) return 0;
      const i = TILE_ORDER.findIndex((k) => n.includes(k));
      return i === -1 ? TILE_ORDER.length : i;
    };
    return [...list].sort((a, b) => rank(a.name) - rank(b.name)).slice(0, 4);
  }, [firstClass]);

  // Every car on the go leads the list, then the history.
  const recent = useMemo(() => {
    const ids = new Set(activeList.map((w) => w.id));
    const done = ((history.data || []) as any[]).filter((w) => !ids.has(w.id));
    return [...activeList, ...done].slice(0, Math.max(4, activeList.length));
  }, [history.data, activeList]);

  const offline = !!active.error && !!history.error;
  const promoUsed = !!(promo.data as any)?.used;
  const loading = active.isLoading || history.isLoading;

  return (
    <div className="mx-auto max-w-[480px] lg:max-w-[1100px] 2xl:max-w-[1300px]">
      <HomeTopBar branch={actor?.branch_name || `Good day, ${firstName}`} points={balance} onBranch={() => router.push(`${BOOK}?pick=1`)} />
      <TopBarRight>
        <PointsPill points={balance} />
      </TopBarRight>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[58px] rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
          <div className="space-y-4">
            {offline ? (
              <Card>
                <ErrorState error={active.error} onRetry={() => { active.refetch(); history.refetch(); }} />
              </Card>
            ) : null}

            {worth > 0 ? (
              <RewardsBanner headline={`You have ${compactUgx(worth)} in rewards`} amount={compactUgx(worth)} href={POINTS} />
            ) : (
              <RewardsBanner headline="Earn points on every wash" href={POINTS} />
            )}

            {/* One track per car; with more than one, each is named. */}
            {activeList.map((w) => (
              <div key={w.id} className="lg:rounded-2xl lg:bg-white lg:p-4 lg:shadow-[0_1px_2px_rgba(18,22,40,0.04)]">
                {activeList.length > 1 ? (
                  <div className="mb-0.5 flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-[12px] font-bold text-ink-900">
                      {w.service_name} · {w.vehicle_class_name}
                      {w.plate ? ` · ${w.plate}` : ''}
                    </span>
                    {w.is_redemption ? <span className="text-[11px] font-extrabold text-[#A84B0A]">Free</span> : null}
                  </div>
                ) : null}
                <WashTracker status={w.status} />
                {w.status === 'requested' && !w.started_by_worker_id ? (
                  <div className="mt-1 text-center">
                    <button
                      onClick={() => setCancelId(w.id)}
                      disabled={cancel.isPending}
                      className="cursor-pointer px-3 py-2 text-[12px] font-semibold text-ink-400 underline"
                    >
                      {cancel.isPending && cancelId === w.id ? 'Cancelling…' : 'Cancel booking'}
                    </button>
                  </div>
                ) : null}
              </div>
            ))}

            <div className="-mt-2 flex flex-wrap justify-between px-3">
              {tiles.map((t, i) => (
                <ServiceTile
                  key={t.id || i}
                  name={t.name}
                  pointsBadge={i === 0 && worth > 0 ? 'With points' : undefined}
                  onClick={() => router.push(`${BOOK}?service_name=${encodeURIComponent(t.name)}`)}
                />
              ))}
            </div>

            <ScanBar onClick={() => router.push(BOOK)} onManual={() => router.push(BOOK)} />
          </div>

          <div className="space-y-4">
            <div>
              <div className="mb-2.5 flex items-baseline justify-between">
                <h2 className="text-[16px] font-extrabold tracking-tight text-ink-900">Recent washes</h2>
                {/* Wide screens only. */}
                <Link href="/client/washes/" className="hidden text-[13px] font-semibold text-violet-600 hover:underline lg:inline">
                  All washes
                </Link>
              </div>
              <div className="space-y-2">
                {recent.length === 0 && offline ? null : recent.length === 0 ? (
                  <Card>
                    <EmptyState title="No washes yet" sub="Scan the QR code at a branch to book your first wash." />
                  </Card>
                ) : (
                  recent.map((w) => {
                    const pending = activeList.some((a) => a.id === w.id);
                    const stage = w.status === 'ready' ? 'Finished' : w.status === 'in_progress' ? 'In progress' : 'Booked';
                    const label = pending ? stage : w.status === 'cancelled' ? 'Cancelled' : 'Completed';
                    const amount = num(w.amount_ugx ?? w.quoted_amount_ugx);
                    return (
                      <RecentRow
                        key={w.id}
                        name={w.service_name || ''}
                        title={w.service_name || w.vehicle_class_name || 'Wash'}
                        subtitle={`${label} • ${dateLabel(w.settled_at || w.started_at || w.requested_at)}`}
                        amount={w.is_redemption ? 'Free' : `UGX ${compactUgx(amount).toLowerCase()}`}
                        tone={w.is_redemption || amount === 0 ? 'accent' : 'brand'}
                        onClick={pending ? (readyToPay(w) ? () => setPayId(w.id) : undefined) : () => setReceipt(w)}
                      />
                    );
                  })
                )}
                <PromptRow
                  title="Your points"
                  subtitle={
                    balance > 0
                      ? `${balance.toLocaleString('en-US')} points · worth UGX ${worth.toLocaleString('en-US')}`
                      : 'Earn points on every wash'
                  }
                  href={POINTS}
                />
              </div>
            </div>

            <PromoCard
              used={promoUsed}
              onClick={() =>
                promoUsed
                  ? toast('You have already used the "Wash 2 cars for the price of 1" offer on this account.')
                  : router.push(`${BOOK}?promo=1`)
              }
            />
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!cancelId}
        onClose={() => setCancelId(null)}
        onConfirm={() => {
          if (cancelId) cancel.mutate(cancelId);
        }}
        loading={cancel.isPending}
        title="Cancel this booking?"
        body="Any points you used come back to you."
        confirmLabel="Cancel booking"
        danger
      />
      <PayDialog wash={payWash} open={!!payWash} onClose={closePay} />
      <ReceiptPanel
        wash={receipt}
        onClose={() => setReceipt(null)}
        onPay={(w) => {
          setReceipt(null);
          setPayId(w.id);
        }}
      />
    </div>
  );
}
