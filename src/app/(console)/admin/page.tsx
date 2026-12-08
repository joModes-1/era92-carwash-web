'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Banknote, Car, Clock, Coins, TrendingUp, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/query';
import { count, daysAgoKampala, minutes, num, todayKampala, ugx, ugxShort, shortDate } from '@/lib/format';
import { BranchSelect } from '@/components/filters';
import { Bars, Donut, TrendArea } from '@/components/charts';
import { Avatar, Card, CardHeader, Chip, DataTable, ErrorState, PageHeader, Skeleton, StatCard } from '@/components/ui';

function greeting() {
  const h = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Kampala' }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** The owner's overview: today's takings, trend, cash held, branches, alerts. */
export default function AdminOverview() {
  const { actor } = useAuth();
  const router = useRouter();
  const [branch, setBranch] = useState('');
  const today = todayKampala();
  const weekAgo = daysAgoKampala(6);

  const daily = useApi(['daily', today, branch], () => api.daily(today, branch || undefined), { poll: 60_000 });
  const trend = useApi(['trend', 14, branch], () => api.trend(14, branch || undefined));
  const cash = useApi(['cash-position', branch], () => api.cashPosition(branch || undefined), { poll: 60_000 });
  const branches = useApi(['report-branches', weekAgo, today], () => api.branches(weekAgo, today));
  const stale = useApi(['stale'], api.stale, { poll: 60_000 });
  const exceptions = useApi(['exceptions', weekAgo, today], () => api.exceptions(weekAgo, today));

  const s = daily.data?.summary;
  const held = ((cash.data?.holding || []) as any[]).filter((h) => num(h.held_ugx) > 0);
  const heldTotal = held.reduce((t, h) => t + num(h.held_ugx), 0);
  const staleCount = (stale.data?.stale_ready?.length || 0) + (stale.data?.long_in_progress?.length || 0);
  const openExceptions = ((exceptions.data || []) as any[]).filter((e) => !e.review_outcome).length;
  const trendRows = ((trend.data || []) as any[]).map((d) => ({
    day: shortDate(d.day + 'T12:00:00Z'),
    gross: num(d.gross_ugx),
    washes: num(d.washes),
  }));

  return (
    <div>
      <PageHeader
        title={`${greeting()}, ${(actor?.full_name || '').split(' ')[0] || 'there'}`}
        sub={`Here's ${actor?.org_name || 'your business'} today, ${new Date().toLocaleDateString('en-GB', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          timeZone: 'Africa/Kampala',
        })}.`}
        actions={<BranchSelect value={branch} onChange={setBranch} />}
      />

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {daily.isLoading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[132px] rounded-[18px]" />)
        ) : (
          <>
            <StatCard
              label="Takings today"
              value={ugx(s?.gross_ugx)}
              hint={`${count(s?.settled_washes)} paid washes`}
              icon={<TrendingUp className="size-5" />}
              tone="primary"
            />
            <StatCard
              label="Cars today"
              value={count(s?.total_washes)}
              hint={`${count(s?.cancelled_washes)} cancelled · ${count(s?.walkin_count)} walk-ins`}
              icon={<Car className="size-5" />}
              tone="info"
            />
            <StatCard
              label="Cash vs mobile money"
              value={ugxShort(s?.cash_ugx)}
              hint={`${ugx(s?.mobile_money_ugx)} by mobile money`}
              icon={<Banknote className="size-5" />}
              tone="success"
            />
            <StatCard
              label="Cash held by staff"
              value={ugx(heldTotal)}
              hint={`${held.length} people holding cash`}
              icon={<Wallet className="size-5" />}
              tone="warning"
              onClick={() => router.push('/admin/cash/')}
            />
          </>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        {/* Trend */}
        <Card className="lg:col-span-2">
          <CardHeader title="Takings, last 14 days" sub="Paid washes per day across the selected branches" />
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

        {/* Needs attention */}
        <Card>
          <CardHeader title="Needs attention" sub="Things to check today" />
          <div className="space-y-2 px-5 pb-5">
            <AttentionRow
              icon={<Clock className="size-4" />}
              tone={staleCount ? 'warning' : 'success'}
              title={staleCount ? `${staleCount} cars waiting too long` : 'No cars waiting too long'}
              sub="Ready but not collected, or washing for hours"
              href="/admin/live/"
            />
            <AttentionRow
              icon={<AlertTriangle className="size-4" />}
              tone={openExceptions ? 'error' : 'success'}
              title={openExceptions ? `${openExceptions} exceptions to review` : 'No exceptions to review'}
              sub="Cancellations, refunds, disputes, unverified payments (7 days)"
              href="/admin/exceptions/"
            />
            <AttentionRow
              icon={<Coins className="size-4" />}
              tone={held.some((h) => h.hours_held > 24) ? 'warning' : 'success'}
              title={
                held.filter((h) => h.hours_held > 24).length
                  ? `${held.filter((h) => h.hours_held > 24).length} people holding cash over a day`
                  : 'Cash handed in on time'
              }
              sub="Collect it from the Cash page"
              href="/admin/cash/"
            />
          </div>
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        {/* Branches */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="Branches, last 7 days"
            sub="Click a branch to see its details"
            action={
              <Link href="/admin/reports/" className="text-[13px] font-semibold text-violet-600 hover:underline">
                All reports
              </Link>
            }
          />
          {branches.error ? (
            <ErrorState error={branches.error} onRetry={branches.refetch} />
          ) : (
            <DataTable
              rows={(branches.data || []) as any[]}
              rowKey={(r) => r.branch_id}
              onRowClick={(r) => router.push(`/admin/branches/?id=${r.branch_id}`)}
              columns={[
                {
                  key: 'name',
                  header: 'Branch',
                  render: (r) => (
                    <div className="flex items-center gap-3">
                      <span className="rounded-md bg-soft px-1.5 py-0.5 text-[11px] font-bold text-soft-text">{r.code}</span>
                      <span className="font-semibold">{r.branch_name}</span>
                    </div>
                  ),
                },
                { key: 'washes', header: 'Washes', align: 'right', render: (r) => count(r.washes), sort: (r) => num(r.washes) },
                { key: 'gross', header: 'Takings', align: 'right', render: (r) => ugx(r.gross_ugx), sort: (r) => num(r.gross_ugx) },
                { key: 'avg', header: 'Avg ticket', align: 'right', render: (r) => ugx(r.avg_ticket), sort: (r) => num(r.avg_ticket) },
                {
                  key: 'var',
                  header: 'Cash difference',
                  align: 'right',
                  render: (r) => (
                    <span className={num(r.total_variance) ? 'text-error-text font-semibold' : 'text-ink-500'}>
                      {num(r.total_variance) ? ugx(r.total_variance) : '—'}
                    </span>
                  ),
                  sort: (r) => num(r.total_variance),
                },
                { key: 'staff', header: 'Staff', align: 'right', render: (r) => count(r.staff_count) },
              ]}
            />
          )}
        </Card>

        {/* Payment mix + by hour */}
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
                height={180}
                data={((daily.data?.by_hour || []) as any[]).map((h) => ({ hour: `${h.hour}:00`, settled: num(h.settled) }))}
                x="hour"
                y="settled"
                name="Paid washes"
              />
            </div>
          </Card>
        </div>
      </div>

      {/* Who holds cash */}
      <Card className="mt-6">
        <CardHeader title="Who is holding cash" sub="Collected at the bay and not yet handed in" />
        <DataTable
          rows={held.slice(0, 8)}
          rowKey={(r) => r.id}
          empty={<div className="px-5 pb-6 text-sm text-ink-500">Nobody is holding cash right now.</div>}
          columns={[
            {
              key: 'who',
              header: 'Attendant',
              render: (r) => (
                <div className="flex items-center gap-3">
                  <Avatar name={r.worker_name} size={30} />
                  <span className="font-semibold">{r.worker_name}</span>
                </div>
              ),
            },
            { key: 'branch', header: 'Branch', render: (r) => r.branch_name },
            { key: 'cars', header: 'Cars', align: 'right', render: (r) => count(r.settled_count) },
            {
              key: 'held',
              header: 'Held for',
              align: 'right',
              render: (r) => (
                <Chip tone={r.hours_held > 24 ? 'warning' : 'neutral'}>{minutes(num(r.hours_held) * 60)}</Chip>
              ),
            },
            { key: 'amt', header: 'Amount', align: 'right', render: (r) => <b>{ugx(r.held_ugx)}</b> },
          ]}
        />
      </Card>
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
