'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useRouter } from 'next/navigation';
import { CalendarClock, CircleCheck, Coins, Hourglass, Star } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { count, dateTime, num, titleCase, ugx } from '@/lib/format';
import { Button, Card, CardHeader, Chip, DataTable, EmptyState, ErrorState, Notice, PageHeader, Skeleton } from '@/components/ui';
import { ArtImage } from '@/features/client/art';
import type { Tone } from '@/lib/format';

const ENTRY: Record<string, { label: string; tone: Tone }> = {
  earn: { label: 'Earned', tone: 'success' },
  redeem: { label: 'Used', tone: 'primary' },
  refund: { label: 'Refunded', tone: 'info' },
  reversal: { label: 'Taken back', tone: 'error' },
  adjust: { label: 'Adjusted', tone: 'neutral' },
};

/** The client's points: balance and what it's worth, the ledger, and how to earn more. */
export default function ClientPoints() {
  const router = useRouter();
  const points = useApi(['client', 'points'], api.clientPoints);
  const ledger = useApi(['client', 'points-ledger'], api.clientPointsLedger);
  const active = useApi(['client', 'active'], api.clientActiveList, { poll: 30_000 });
  const prices = useApi(['client', 'prices'], api.clientPrices);

  const p = points.data;
  const onTheWay = ((active.data || []) as any[])
    .filter((w) => p?.enabled !== false && !w.is_redemption && num(w.amount_due_ugx ?? w.quoted_amount_ugx) > 0)
    .reduce((t, w) => t + num(w.client_points_to_award), 0);

  // What each wash type earns, from the price list (the same on every car type).
  const earners = new Map<string, { name: string; points: number }>();
  for (const vc of (prices.data?.vehicle_classes || []) as any[]) {
    for (const s of (vc.services || []) as any[]) {
      if (s.has_price && num(s.client_points_awarded) > 0 && !earners.has(s.id)) earners.set(s.id, { name: s.name, points: num(s.client_points_awarded) });
    }
  }

  return (
    <div>
      <PageHeader
        title="Points"
        sub="Earn points on every paid wash and spend them on your next one."
        actions={
          <Button
            icon={<CalendarClock className="size-4" />}
            onClick={() => router.push(num(p?.balance) > 0 && p?.enabled !== false ? '/client/book/?points=1' : '/client/book/')}
          >
            {num(p?.balance) > 0 && p?.enabled !== false ? 'Book and use points' : 'Book a wash'}
          </Button>
        }
      />

      {p?.enabled === false && (
        <div className="mb-6">
          <Notice tone="warning">The car wash has paused points for now. Your balance is kept safe.</Notice>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-start">
        {/* Left: the balance (only as tall as it needs) and the history */}
        <div className="space-y-6 lg:col-span-2">
          <div className="bg-grad-points-wide relative overflow-hidden rounded-[22px] px-7 py-5 text-white shadow-card">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-white/85">
              <Star className="size-4 fill-current" /> You have
            </div>
            {points.isLoading ? (
              <Skeleton className="mt-2 h-10 w-40 bg-white/30" />
            ) : points.error ? (
              <div className="mt-3 text-[15px] font-semibold">{(points.error as any)?.message || 'Could not load your points.'}</div>
            ) : (
              <>
                <div className="tnum mt-1.5 text-[40px] font-bold leading-none">
                  {count(p?.balance)} <span className="text-[18px] font-semibold text-white/85">points</span>
                </div>
                <div className="mt-1.5 text-[15px] font-semibold">Worth {ugx(p?.worth_ugx)} off a wash</div>
                <div className="mt-3 flex flex-wrap gap-x-8 gap-y-1 text-[13px] text-white/85">
                  <span>
                    <b className="tnum text-white">{count(p?.lifetime_earned)}</b> earned in total
                  </span>
                  <span>
                    <b className="tnum text-white">{count(p?.lifetime_redeemed)}</b> used
                  </span>
                  <span>
                    <b className="tnum text-white">{ugx(p?.point_value_ugx)}</b> per point
                  </span>
                  {onTheWay > 0 && (
                    <span>
                      <b className="tnum text-white">+{count(onTheWay)}</b> on the way, added when paid
                    </span>
                  )}
                </div>
              </>
            )}
            <ArtImage name="Full car wash" className="absolute -right-4 -bottom-3 hidden h-28 w-56 opacity-90 lg:flex" />
          </div>
          <Card>
            <CardHeader title="Points history" sub="Every point earned, used, refunded or taken back" />
            {ledger.isLoading ? (
              <div className="space-y-2 px-5 pb-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-10" />
                ))}
              </div>
            ) : ledger.error ? (
              <ErrorState error={ledger.error} onRetry={ledger.refetch} />
            ) : (
              <DataTable
                rows={(ledger.data || []) as any[]}
                rowKey={(r, i) => `${r.created_at}-${i}`}
                empty={<EmptyState title="No points yet" sub="Your first paid wash starts the count." />}
                columns={[
                  { key: 'date', header: 'Date', render: (r) => <span className="tnum text-ink-600">{dateTime(r.created_at)}</span> },
                  {
                    key: 'what',
                    header: 'For',
                    render: (r) => (
                      <div>
                        <div className="font-semibold">{r.service_name || (r.entry_type === 'adjust' ? 'Points adjustment' : 'Wash')}</div>
                        <div className="text-[12px] text-ink-500">{[r.job_no, r.reason].filter(Boolean).join(' · ')}</div>
                      </div>
                    ),
                  },
                  {
                    key: 'type',
                    header: 'Type',
                    render: (r) => <Chip tone={ENTRY[r.entry_type]?.tone ?? 'neutral'}>{ENTRY[r.entry_type]?.label ?? titleCase(r.entry_type)}</Chip>,
                  },
                  {
                    key: 'delta',
                    header: 'Points',
                    align: 'right',
                    render: (r) => (
                      <b className={num(r.points_delta) >= 0 ? 'text-success-text' : 'text-error-text'}>
                        {num(r.points_delta) > 0 ? '+' : ''}
                        {count(r.points_delta)}
                      </b>
                    ),
                  },
                  { key: 'bal', header: 'Balance', align: 'right', render: (r) => count(r.balance_after) },
                ]}
              />
            )}
          </Card>
        </div>

        {/* Right: how it works and what each wash earns */}
        <div className="space-y-6">
          <Card>
            <CardHeader title="How points work" />
            <ol className="space-y-4 px-5 pb-5">
              <HowRow icon={<CalendarClock className="size-4" />} title="Book a wash" sub="In the app or on this site, at any branch." />
              <HowRow icon={<CircleCheck className="size-4" />} title="Pay for it" sub="Points land the moment the wash is paid." />
              <HowRow icon={<Coins className="size-4" />} title="Spend them" sub={`Each point is worth ${ugx(p?.point_value_ugx)}. Turn on "Use my points" when you book.`} />
              <HowRow icon={<Hourglass className="size-4" />} title="Free washes don't earn" sub="Nor does a wash paid fully with points, or the free car of a 2-for-1." />
            </ol>
          </Card>
          <Card>
            <CardHeader title="What each wash earns" sub="Points added once the wash is paid" />
            <div className="px-5 pb-5">
              {prices.isLoading ? (
                <Skeleton className="h-32" />
              ) : earners.size === 0 ? (
                <p className="text-[13px] text-ink-600">No wash earns points at the moment.</p>
              ) : (
                <ul className="divide-y divide-line-soft">
                  {[...earners.values()].map((e) => (
                    <li key={e.name} className="flex items-center gap-3 py-2.5">
                      <ArtImage name={e.name} className="h-8 w-11 shrink-0" />
                      <span className="flex-1 text-[14px] font-semibold text-ink-800">{e.name}</span>
                      <span className="tnum text-[14px] font-bold text-soft-text">+{count(e.points)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function HowRow({ icon, title, sub }: { icon: React.ReactNode; title: string; sub: string }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-soft text-soft-text">{icon}</span>
      <span>
        <span className="block text-[14px] font-semibold text-ink-900">{title}</span>
        <span className="block text-[13px] text-ink-600">{sub}</span>
      </span>
    </li>
  );
}
