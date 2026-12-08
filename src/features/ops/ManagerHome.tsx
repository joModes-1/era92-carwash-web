'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Car, Clock, Coins, Droplets, TrendingUp, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/query';
import { count, daysAgoKampala, minutes, num, shortDate, todayKampala, ugx, ugxShort } from '@/lib/format';
import { Bars, Donut, TrendArea } from '@/components/charts';
import { Avatar, Card, CardHeader, Chip, DataTable, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from '@/components/ui';

function greeting() {
  const h = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Kampala' }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function kampalaHHMM() {
  return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Africa/Kampala' });
}

/** The manager's home: one branch today — takings, the queue, who's on, cash held, alerts, trend. */
export function ManagerHome() {
  const { actor } = useAuth();
  const router = useRouter();
  const today = todayKampala();
  const lastWeek = daysAgoKampala(7);
  const weekAgo = daysAgoKampala(6);

  const daily = useApi(['daily', today, undefined], () => api.daily(today), { poll: 60_000 });
  const compare = useApi(['daily-compare', lastWeek], () => api.daily(lastWeek, undefined, kampalaHHMM()));
  const queue = useApi(['queue'], api.getQueue, { poll: 15_000 });
  const shifts = useApi(['shifts', today, undefined], () => api.listShifts({ from: today, to: today }), { poll: 60_000 });
  const wallets = useApi(['wallets', undefined], () => api.listWallets(), { poll: 60_000 });
  const stale = useApi(['stale'], api.stale, { poll: 60_000 });
  const exceptions = useApi(['exceptions', weekAgo, today], () => api.exceptions(weekAgo, today));
  const trend = useApi(['trend', 14, undefined], () => api.trend(14));

  const s = daily.data?.summary;
  const gross = num(s?.gross_ugx);
  const cars = num(s?.settled_washes);
  const before = num(compare.data?.summary?.gross_ugx);
  const change = before > 0 ? Math.round(((gross - before) / before) * 100) : null;
  const wk = new Date(lastWeek + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short' });
  const compareText =
    change == null
      ? `Nothing last ${wk} by this time`
      : `${change === 0 ? 'Same as' : `${Math.abs(change)}% ${change > 0 ? 'up on' : 'down on'}`} last ${wk}, same time`;

  const qd = queue.data as any;
  const washing = (qd?.washing || []) as any[];
  const ready = (qd?.ready || []) as any[];
  const booked = (qd?.requested || []) as any[];
  const doneToday = (qd?.done_today || []) as any[];

  const people = (wallets.data?.staff || []) as any[];
  const owing = people.filter((w) => num(w.owes_ugx) > 0);
  const heldBy = new Map<string, number>(people.map((w) => [w.staff_id, num(w.owes_ugx)]));
  const shiftRows = ((shifts.data || []) as any[]).filter((x) => x.status !== 'closed');
  const onCar = new Map<string, any>();
  washing.forEach((w) => onCar.set(w.started_by_worker_id, w));

  const staleReady = (stale.data?.stale_ready || []) as any[];
  const staleWashing = (stale.data?.long_in_progress || []) as any[];
  const staleCount = staleReady.length + staleWashing.length;
  const openExceptions = ((exceptions.data || []) as any[]).filter((e) => e.exception_type && !e.review_outcome);
  const disputes = openExceptions.filter((e) => e.exception_type === 'dispute').length;

  const trendRows = ((trend.data || []) as any[]).map((d) => ({
    day: shortDate(d.day + 'T12:00:00Z'),
    gross: num(d.gross_ugx),
    washes: num(d.washes),
  }));

  return (
    <div>
      <PageHeader
        title={`${greeting()}, ${(actor?.full_name || '').split(' ')[0] || 'there'}`}
        sub={`Here's ${actor?.branch_name || 'your branch'} today, ${new Date().toLocaleDateString('en-GB', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          timeZone: 'Africa/Kampala',
        })}.`}
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {daily.isLoading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[132px] rounded-[18px]" />)
        ) : (
          <>
            <StatCard label="Takings today" value={ugx(gross)} hint={compareText} icon={<TrendingUp className="size-5" />} tone="primary" />
            <StatCard
              label="Cars washed"
              value={count(cars)}
              hint={`${count(s?.cancelled_washes)} cancelled · ${count(s?.walkin_count)} walk-ins`}
              icon={<Car className="size-5" />}
              tone="info"
              onClick={() => router.push('/manager/reports/')}
            />
            <StatCard
              label="Average per car"
              value={ugx(cars ? Math.round(gross / cars) : 0)}
              hint={`${ugx(s?.cash_ugx)} cash · ${ugxShort(s?.mobile_money_ugx)} mobile`}
              icon={<Coins className="size-5" />}
              tone="success"
            />
            <StatCard
              label="Cash to collect"
              value={ugx(wallets.data?.total_owed_ugx)}
              hint={`${owing.length} ${owing.length === 1 ? 'person is' : 'people are'} holding cash`}
              icon={<Wallet className="size-5" />}
              tone="warning"
              onClick={() => router.push('/manager/cash/')}
            />
          </>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        {/* Live queue */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="The queue right now"
            sub="Refreshes every 15 seconds"
            action={
              <Link href="/manager/live/" className="text-[13px] font-semibold text-violet-600 hover:underline">
                Open live jobs
              </Link>
            }
          />
          <div className="grid grid-cols-2 gap-3 px-5 sm:grid-cols-4">
            <QueueCount label="Booked" n={booked.length} tone="info" loading={queue.isLoading} />
            <QueueCount label="Washing" n={washing.length} tone="warning" loading={queue.isLoading} />
            <QueueCount label="Ready to pay" n={ready.length} tone="primary" loading={queue.isLoading} />
            <QueueCount label="Done today" n={doneToday.length} tone="success" loading={queue.isLoading} />
          </div>
          <div className="px-5 pb-5 pt-4">
            {queue.error ? (
              <ErrorState error={queue.error} onRetry={queue.refetch} />
            ) : [...washing, ...ready].length === 0 && !queue.isLoading ? (
              <EmptyState title="No cars in the bay" sub="Cars being washed or waiting to pay show here." icon={<Droplets className="size-6" />} />
            ) : (
              <div className="divide-y divide-line-soft">
                {[...washing.map((w) => ({ ...w, _s: 'washing' })), ...ready.map((w) => ({ ...w, _s: 'ready' }))].slice(0, 6).map((w) => {
                  const long = w._s === 'washing' && num(w.elapsed_minutes) > 30;
                  return (
                    <div key={w.id} className="flex items-center gap-4 py-2.5 text-sm">
                      <div className="w-28 shrink-0">
                        <div className="truncate font-bold text-ink-900">{w.plate || 'No plate'}</div>
                        <div className="text-[11px] font-semibold text-ink-500">{w.job_no}</div>
                      </div>
                      <div className="min-w-0 flex-1 truncate text-ink-700">
                        {[w.vehicle_class_name, w.service_name].filter(Boolean).join(' · ')}
                      </div>
                      <div className="hidden w-32 truncate text-ink-600 md:block">{w.worker_name || '—'}</div>
                      {w._s === 'washing' ? (
                        <Chip tone={long ? 'error' : 'warning'}>Washing {minutes(w.elapsed_minutes)}</Chip>
                      ) : (
                        <Chip tone="primary">Ready</Chip>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>

        {/* Needs attention */}
        <Card>
          <CardHeader title="Needs attention" sub="Things to check today" />
          <div className="space-y-2 px-5 pb-5">
            <AttentionRow
              icon={<Clock className="size-4" />}
              tone={staleCount ? 'error' : 'success'}
              title={staleCount ? `${staleCount} ${staleCount === 1 ? 'car' : 'cars'} waiting too long` : 'No cars waiting too long'}
              sub={
                staleCount
                  ? [staleReady.length && `${staleReady.length} ready, not collected`, staleWashing.length && `${staleWashing.length} still washing`]
                      .filter(Boolean)
                      .join(' · ')
                  : 'Every car is moving'
              }
              href="/manager/live/"
            />
            <AttentionRow
              icon={<AlertTriangle className="size-4" />}
              tone={openExceptions.length ? 'warning' : 'success'}
              title={openExceptions.length ? `${count(openExceptions.length)} exceptions to review` : 'No exceptions to review'}
              sub={disputes ? `${disputes} disputed ${disputes === 1 ? 'payment' : 'payments'} · last 7 days` : 'Last 7 days'}
              href="/manager/exceptions/"
            />
            <AttentionRow
              icon={<Coins className="size-4" />}
              tone={owing.length ? 'warning' : 'success'}
              title={owing.length ? `${ugx(wallets.data?.total_owed_ugx)} to collect` : 'All cash handed in'}
              sub={owing.length ? `${owing.length} ${owing.length === 1 ? 'worker is' : 'workers are'} holding cash` : 'Nobody owes anything'}
              href="/manager/cash/"
            />
          </div>
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        {/* Trend */}
        <Card className="lg:col-span-2">
          <CardHeader title="Takings, last 14 days" sub="Paid washes per day at your branch" />
          <div className="px-3 pb-4">
            {trend.isLoading ? (
              <Skeleton className="mx-2 h-[260px]" />
            ) : trend.error ? (
              <ErrorState error={trend.error} onRetry={trend.refetch} />
            ) : (
              <TrendArea
                data={trendRows}
                x="day"
                series={[{ key: 'gross', name: 'Takings' }]}
                format={(v) => ugx(v)}
                yFormat={(v) => ugxShort(v).replace('UGX ', '')}
              />
            )}
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="How customers paid today" />
            <div className="px-5 pb-5">
              <Donut
                height={140}
                format={(v) => ugx(v)}
                data={[
                  { name: 'Cash', value: num(s?.cash_ugx) },
                  { name: 'Mobile money', value: num(s?.mobile_money_ugx) },
                ]}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title="Paid washes by hour" sub="Today" />
            <div className="px-3 pb-4">
              <Bars
                height={160}
                data={((daily.data?.by_hour || []) as any[]).map((h) => ({ hour: `${h.hour}:00`, settled: num(h.settled) }))}
                x="hour"
                y="settled"
                name="Paid washes"
              />
            </div>
          </Card>
        </div>
      </div>

      {/* Who's on shift */}
      <Card className="mt-6">
        <CardHeader
          title="Who's on shift"
          sub="Open shifts, what each person is doing and the cash they hold"
          action={
            <Link href="/manager/cash/" className="text-[13px] font-semibold text-violet-600 hover:underline">
              Cash handover
            </Link>
          }
        />
        {shifts.error ? (
          <ErrorState error={shifts.error} onRetry={shifts.refetch} />
        ) : shifts.isLoading ? (
          <div className="space-y-2 px-5 pb-5">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : (
          <DataTable
            rows={shiftRows}
            rowKey={(r) => r.id}
            empty={<div className="px-5 pb-6 text-sm text-ink-500">Nobody has opened a shift today.</div>}
            columns={[
              {
                key: 'who',
                header: 'Person',
                render: (r) => (
                  <div className="flex items-center gap-3">
                    <Avatar name={r.worker_name} size={30} />
                    <span className="font-semibold">{r.worker_name}</span>
                  </div>
                ),
              },
              {
                key: 'doing',
                header: 'Now',
                render: (r) => {
                  const car = onCar.get(r.worker_id);
                  if (r.status === 'pending_close') return <Chip tone="warning">Asking to close</Chip>;
                  return car ? <Chip tone="info">Washing {car.plate || car.job_no}</Chip> : <Chip tone="success">Free</Chip>;
                },
              },
              { key: 'cars', header: 'Paid cars', align: 'right', render: (r) => count(r.settled_count) },
              { key: 'comm', header: 'Commission', align: 'right', render: (r) => ugx(r.worker_commission_ugx) },
              {
                key: 'held',
                header: 'Holds',
                align: 'right',
                render: (r) => {
                  const h = heldBy.get(r.worker_id) || 0;
                  return h > 0 ? <b>{ugx(h)}</b> : <span className="text-ink-500">Nothing</span>;
                },
              },
            ]}
          />
        )}
      </Card>
    </div>
  );
}

function QueueCount({
  label,
  n,
  tone,
  loading,
}: {
  label: string;
  n: number;
  tone: 'info' | 'warning' | 'primary' | 'success';
  loading?: boolean;
}) {
  const cls = {
    info: 'bg-tint-info text-tint-info-text',
    warning: 'bg-tint-warning text-tint-warning-text',
    primary: 'bg-tint-primary text-tint-primary-text',
    success: 'bg-tint-success text-tint-success-text',
  }[tone];
  return (
    <div className={`rounded-2xl px-4 py-3 ${cls}`}>
      <div className="text-[12px] font-semibold">{label}</div>
      <div className="tnum mt-1 text-[24px] font-bold leading-none">{loading ? '…' : n}</div>
    </div>
  );
}

function AttentionRow({
  icon,
  tone,
  title,
  sub,
  href,
}: {
  icon: React.ReactNode;
  tone: 'warning' | 'error' | 'success';
  title: string;
  sub: string;
  href: string;
}) {
  const cls =
    tone === 'success'
      ? 'bg-tint-success text-tint-success-fg'
      : tone === 'error'
        ? 'bg-tint-error text-tint-error-fg'
        : 'bg-tint-warning text-tint-warning-fg';
  return (
    <Link href={href} className="flex items-start gap-3 rounded-xl p-3 transition hover:bg-ink-25">
      <span className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${cls}`}>{icon}</span>
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold text-ink-900">{title}</span>
        <span className="block text-[12px] text-ink-500">{sub}</span>
      </span>
    </Link>
  );
}
