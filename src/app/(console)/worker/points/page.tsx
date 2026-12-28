'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import Link from 'next/link';
import { Award, Car, CircleCheck, Trophy } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { count, dateTime, num, titleCase, ugx } from '@/lib/format';
import { Card, CardHeader, Chip, DataTable, EmptyState, ErrorState, Notice, PageHeader, Skeleton } from '@/components/ui';
import type { Tone } from '@/lib/format';

const ENTRY: Record<string, { label: string; tone: Tone }> = {
  earn: { label: 'Earned', tone: 'success' },
  bonus: { label: 'Bonus', tone: 'primary' },
  reversal: { label: 'Taken back', tone: 'error' },
  manual_adjust: { label: 'Adjusted', tone: 'neutral' },
  redeem: { label: 'Used', tone: 'info' },
};

/** The worker's points: balance, what it's worth, history and how to earn. */
export default function WorkerPoints() {
  const pts = useApi(['worker', 'points'], api.myPoints);
  const p = pts.data;
  const balance = num(p?.points_balance);

  return (
    <div>
      <PageHeader title="My points" sub="Every car you wash earns points. They add up to cash and experience." />

      {p && p.scheme_active === false && (
        <div className="mb-6">
          <Notice tone="warning">The points scheme is paused by your car wash. Your balance is kept.</Notice>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        {/* The app's points card and figures (mobile PointsScreen: PointsBalanceCard + MetricStrip). */}
        <div className="space-y-4 lg:col-span-2">
          <div
            className="flex items-center gap-3 rounded-2xl p-3 lg:gap-5 lg:rounded-[22px] lg:p-6"
            style={{ backgroundImage: 'linear-gradient(90deg, #FCE4F4 0%, #FFF1E8 100%)' }}
          >
            <span
              className="flex size-16 shrink-0 items-center justify-center rounded-xl text-white lg:size-24 lg:rounded-[20px]"
              style={{ backgroundImage: 'linear-gradient(135deg, #FF8A00 0%, #FF2D6F 50%, #B000FF 100%)' }}
            >
              <Award className="size-6 lg:size-10" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[11px] text-ink-500 lg:text-[14px]">You have</div>
              {pts.isLoading ? (
                <Skeleton className="my-1 h-6 w-40 lg:h-10" />
              ) : pts.error ? (
                <div className="text-[14px] font-semibold text-error-text">{(pts.error as any)?.message}</div>
              ) : (
                <div className="tnum my-px text-[18px] font-black text-brand-navy lg:text-[34px] lg:leading-tight">{count(balance)} points</div>
              )}
              <div className="text-[11px] text-ink-500 lg:text-[14px]">{p?.value_ugx != null ? `Worth UGX ${count(p.value_ugx)}` : 'era92 loyalty'}</div>
            </div>
          </div>

          <div className="flex rounded-[18px] bg-card p-4 shadow-card lg:p-5">
            <div className="flex-1 px-1">
              <div className="tnum text-[18px] font-extrabold tracking-tight text-violet-600 lg:text-[26px]">{count(p?.lifetime_earned)}</div>
              <div className="mt-0.5 text-[12px] text-ink-500 lg:text-[13px]">Earned all time</div>
            </div>
            <div className="my-0.5 w-px bg-line" />
            <div className="flex-1 px-3">
              <div className="tnum text-[18px] font-extrabold tracking-tight text-[#A84B0A] lg:text-[26px]">{count(p?.washes_credited)}</div>
              <div className="mt-0.5 text-[12px] text-ink-500 lg:text-[13px]">Cars counted</div>
            </div>
          </div>
        </div>

        <Card>
          <CardHeader title="How to earn" />
          <ol className="space-y-4 px-5 pb-5">
            <How icon={<Car className="size-4" />} title={num(p?.points_per_wash) > 0 ? `${count(p?.points_per_wash)} points per car` : 'Points per car'} sub="Credited when a car you washed is paid. Some washes earn more." />
            <How icon={<CircleCheck className="size-4" />} title="Settle it yourself" sub="Points go to the worker who washed the car." />
            <How icon={<Award className="size-4" />} title="Bonuses" sub="Your manager can add points for great work." />
            <How
              icon={<Trophy className="size-4" />}
              title="Climb the board"
              sub={
                <>
                  See where you stand on the{' '}
                  <Link href="/worker/leaderboard/" className="font-semibold text-violet-600 hover:underline">
                    leaderboard
                  </Link>
                  .
                </>
              }
            />
          </ol>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Points history" sub="Your latest 50 entries" />
        {pts.isLoading ? (
          <Skeleton className="mx-5 mb-5 h-48" />
        ) : pts.error ? (
          <ErrorState error={pts.error} onRetry={pts.refetch} />
        ) : (
          <DataTable
            rows={(p?.history || []) as any[]}
            rowKey={(r) => r.id}
            empty={<EmptyState title="No points yet" sub="Wash and settle a car to earn your first points." />}
            columns={[
              { key: 'date', header: 'Date', render: (r) => <span className="tnum whitespace-nowrap text-ink-600">{dateTime(r.created_at)}</span> },
              {
                key: 'what',
                header: 'For',
                render: (r) => (
                  <div>
                    <div className="font-semibold">{r.service_name || (r.entry_type === 'earn' ? 'Car washed' : 'Points')}</div>
                    <div className="text-[12px] text-ink-500">{[r.job_no, r.reason].filter(Boolean).join(' · ')}</div>
                  </div>
                ),
              },
              {
                key: 'type',
                header: 'Type',
                render: (r) => <Chip tone={ENTRY[r.entry_type]?.tone ?? 'neutral'}>{ENTRY[r.entry_type]?.label ?? titleCase(r.entry_type)}</Chip>,
              },
              { key: 'car', header: 'Car paid', align: 'right', render: (r) => (r.job_no ? ugx(r.amount_ugx) : '—') },
              {
                key: 'pts',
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
  );
}

function How({ icon, title, sub }: { icon: React.ReactNode; title: string; sub: React.ReactNode }) {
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
