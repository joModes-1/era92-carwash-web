'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import {
  Ban,
  Banknote,
  Car,
  Coins,
  Gift,
  Handshake,
  Percent,
  Smartphone,
  TrendingDown,
  TrendingUp,
  Undo2,
  Wallet,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { count, dateTime, minutes, num, pct, shortDate, todayKampala, ugx, ugxShort } from '@/lib/format';
import { BranchSelect, DatePicker, RangePicker, useRange, type Range } from '@/components/filters';
import { Bars, Donut } from '@/components/charts';
import { Card, CardHeader, ErrorState, Notice, PageHeader, RankedBars, Skeleton, StatCard, Tabs } from '@/components/ui';
import { VarianceChip } from './Cash';
import { HANDOVER_REASON, TableCard, numCol, reasonText, textCol, type CsvColumn, type Scope } from './shared';

type Tab =
  | 'daily'
  | 'staff'
  | 'variance'
  | 'mix'
  | 'durations'
  | 'handovers'
  | 'cancellations'
  | 'unverified'
  | 'branches'
  | 'loyalty';

const money = (v: unknown) => ugx(v);
const fileRange = (name: string, r: Range) => `${name}-${r.from}-to-${r.to}`;

/** Every report the phone app has, laid out wide, each table downloadable. */
export function Reports({ scope }: { scope: Scope }) {
  const [tab, setTab] = useState<Tab>('daily');
  const [range, setRange] = useRange('30');
  const [date, setDate] = useState(todayKampala());
  const [branch, setBranch] = useState('');

  const tabs: Array<{ value: Tab; label: string }> = [
    { value: 'daily', label: 'Daily' },
    { value: 'staff', label: 'Staff performance' },
    { value: 'variance', label: 'Cash variance' },
    { value: 'mix', label: 'Car-type mix' },
    { value: 'durations', label: 'Durations' },
    { value: 'handovers', label: 'Handovers' },
    { value: 'cancellations', label: 'Cancellations' },
    { value: 'unverified', label: 'Unverified payments' },
    ...(scope === 'org'
      ? [
          { value: 'branches' as Tab, label: 'Branches' },
          { value: 'loyalty' as Tab, label: 'Loyalty' },
        ]
      : []),
  ];

  return (
    <div>
      <PageHeader
        title="Reports"
        sub={tab === 'daily' ? 'One day at a time' : `${shortDate(range.from + 'T12:00:00Z')} – ${shortDate(range.to + 'T12:00:00Z')}`}
        actions={
          tab === 'daily' ? (
            <>
              <DatePicker value={date} onChange={setDate} />
              {scope === 'org' && <div className="w-48"><BranchSelect value={branch} onChange={setBranch} className="w-full" /></div>}
            </>
          ) : (
            <RangePicker value={range} onChange={setRange} />
          )
        }
      />
      <div className="scroll-thin overflow-x-auto">
        <Tabs value={tab} onChange={setTab} tabs={tabs} />
      </div>

      {tab === 'daily' && <DailyTab date={date} branch={scope === 'org' ? branch || undefined : undefined} />}
      {tab === 'staff' && <StaffTab range={range} />}
      {tab === 'variance' && <VarianceTab range={range} scope={scope} />}
      {tab === 'mix' && <MixTab range={range} />}
      {tab === 'durations' && <DurationsTab range={range} />}
      {tab === 'handovers' && <HandoversTab range={range} />}
      {tab === 'cancellations' && <CancellationsTab range={range} />}
      {tab === 'unverified' && <UnverifiedTab range={range} />}
      {tab === 'branches' && scope === 'org' && <BranchesTab range={range} />}
      {tab === 'loyalty' && scope === 'org' && <LoyaltyTab range={range} />}
    </div>
  );
}

function TileSkeletons({ n = 4 }: { n?: number }) {
  return (
    <>
      {Array.from({ length: n }).map((_, i) => (
        <Skeleton key={i} className="h-[132px] rounded-[18px]" />
      ))}
    </>
  );
}

/* ─── Daily ───────────────────────────────────────────────────────────── */

function DailyTab({ date, branch }: { date: string; branch?: string }) {
  const daily = useApi(['daily', date, branch], () => api.daily(date, branch));
  const d = daily.data as any;
  const s = d?.summary;

  if (daily.error) return <ErrorState error={daily.error} onRetry={daily.refetch} />;

  const hours = ((d?.by_hour || []) as any[]).map((h) => ({ hour: num(h.hour), settled: num(h.settled) }));
  const lo = Math.min(6, ...hours.map((h) => h.hour));
  const hi = Math.max(21, ...hours.map((h) => h.hour));
  const byHour = Array.from({ length: hi - lo + 1 }, (_, i) => {
    const h = lo + i;
    return { hour: `${String(h).padStart(2, '0')}:00`, settled: hours.find((x) => x.hour === h)?.settled || 0 };
  });

  const carCols: CsvColumn<any>[] = [
    textCol('name', 'Car type', (r) => r.vehicle_class_name, true),
    numCol('settled', 'Paid washes', (r) => r.settled),
    numCol('gross', 'Takings', (r) => r.gross_ugx, money),
  ];
  const svcCols: CsvColumn<any>[] = [
    textCol('name', 'Service', (r) => r.service_name, true),
    numCol('settled', 'Paid washes', (r) => r.settled),
    numCol('gross', 'Takings', (r) => r.gross_ugx, money),
  ];
  const workerCols: CsvColumn<any>[] = [
    textCol('name', 'Worker', (r) => r.worker_name, true),
    numCol('started', 'Started', (r) => r.started),
    numCol('settled', 'Paid', (r) => r.settled),
    numCol('cash', 'Cash taken', (r) => r.cash_taken_ugx, money),
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {daily.isLoading ? (
          <TileSkeletons n={8} />
        ) : (
          <>
            <StatCard label="Takings" value={ugx(s?.gross_ugx)} hint={`Net ${ugx(s?.net_ugx)} after commission`} icon={<TrendingUp className="size-5" />} />
            <StatCard
              label="Paid washes"
              value={count(s?.settled_washes)}
              hint={`${count(s?.total_washes)} cars in total`}
              icon={<Car className="size-5" />}
              tone="info"
            />
            <StatCard label="Cash" value={ugx(s?.cash_ugx)} icon={<Banknote className="size-5" />} tone="success" />
            <StatCard label="Mobile money" value={ugx(s?.mobile_money_ugx)} icon={<Smartphone className="size-5" />} tone="info" />
            <StatCard label="Worker commission" value={ugx(s?.worker_commission_ugx)} icon={<Wallet className="size-5" />} tone="warning" />
            <StatCard
              label="Cancelled / reversed"
              value={`${count(s?.cancelled_washes)} / ${count(s?.reversed_washes)}`}
              icon={<Ban className="size-5" />}
              tone="error"
            />
            <StatCard
              label="Free washes"
              value={count(s?.redemption_count)}
              hint={`${ugx(s?.redemption_value_ugx)} given away`}
              icon={<Gift className="size-5" />}
              tone="primary"
            />
            <StatCard
              label="Walk-ins / handovers"
              value={`${count(s?.walkin_count)} / ${count(s?.handover_count)}`}
              icon={<Handshake className="size-5" />}
              tone="neutral"
            />
          </>
        )}
      </div>

      <Card>
        <CardHeader title="Paid washes by hour" sub={shortDate(date + 'T12:00:00Z')} />
        <div className="px-3 pb-4">
          {daily.isLoading ? <Skeleton className="mx-2 h-[240px]" /> : <Bars data={byHour} x="hour" y="settled" name="Paid washes" />}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <TableCard
          title="By car type"
          filename={`daily-car-types-${date}`}
          rows={(d?.by_car_type || []) as any[]}
          columns={carCols}
          rowKey={(r) => r.vehicle_class_name}
          loading={daily.isLoading}
        />
        <TableCard
          title="By service"
          filename={`daily-services-${date}`}
          rows={(d?.by_service || []) as any[]}
          columns={svcCols}
          rowKey={(r) => r.service_name}
          loading={daily.isLoading}
        />
      </div>
      <TableCard
        title="By worker"
        filename={`daily-workers-${date}`}
        rows={(d?.by_worker || []) as any[]}
        columns={workerCols}
        rowKey={(r, i) => `${r.worker_name}-${i}`}
        loading={daily.isLoading}
      />
    </div>
  );
}

/* ─── Staff performance ───────────────────────────────────────────────── */

function StaffTab({ range }: { range: Range }) {
  const q = useApi(['report-workers', range.from, range.to], () => api.workers(range.from, range.to));
  const rows = ((q.data || []) as any[]).filter((r) => num(r.washes_started) || num(r.washes_settled) || num(r.cash_taken_ugx));
  const cols: CsvColumn<any>[] = [
    textCol('name', 'Worker', (r) => r.full_name, true),
    numCol('started', 'Started', (r) => r.washes_started),
    numCol('settled', 'Paid', (r) => r.washes_settled),
    numCol('cash', 'Cash taken', (r) => r.cash_taken_ugx, money),
    numCol('given', 'Handovers given', (r) => r.handovers_given),
    numCol('received', 'Handovers received', (r) => r.handovers_received),
    numCol('unverified', 'Unverified', (r) => r.unverified_count),
    numCol('cancel', 'Cancelled', (r) => r.cancellations),
    numCol('corr', 'Corrections', (r) => r.corrections_made),
    numCol('rev', 'Reversals', (r) => r.reversals),
  ];
  const top = [...rows].sort((a, b) => num(b.washes_settled) - num(a.washes_settled)).slice(0, 8);
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
      <TableCard
        className="lg:col-span-2"
        title="Staff performance"
        sub="Staff with no washes in the period are hidden"
        filename={fileRange('staff-performance', range)}
        rows={rows}
        columns={cols}
        rowKey={(r) => r.id}
        loading={q.isLoading}
        error={q.error}
        onRetry={q.refetch}
        maxHeight={640}
      />
      <Card>
        <CardHeader title="Most cars paid" sub="Top 8 in the period" />
        <div className="px-5 pb-5">
          {q.isLoading ? (
            <Skeleton className="h-[240px]" />
          ) : (
            <RankedBars
              items={top.map((r) => ({ label: r.full_name, value: num(r.washes_settled), sub: ugx(r.cash_taken_ugx) }))}
              format={(v) => count(v)}
            />
          )}
        </div>
      </Card>
    </div>
  );
}

/* ─── Cash variance ───────────────────────────────────────────────────── */

function VarianceTab({ range, scope }: { range: Range; scope: Scope }) {
  const q = useApi(['cash-variance', range.from, range.to], () => api.cashVariance(range.from, range.to));
  const d = q.data as any;
  const s = d?.summary;
  if (q.error) return <ErrorState error={q.error} onRetry={q.refetch} />;

  const shiftCols: CsvColumn<any>[] = [
    textCol('date', 'Date', (r) => String(r.date).slice(0, 10)),
    textCol('worker', 'Worker', (r) => r.worker_name, true),
    ...(scope === 'org' ? [textCol('branch', 'Branch', (r: any) => r.branch_name)] : []),
    numCol('expected', 'Expected', (r) => r.expected_cash_ugx, money),
    numCol('counted', 'Counted', (r) => r.counted_cash_ugx, money),
    { ...numCol('variance', 'Over / short', (r: any) => r.variance_ugx), render: (r: any) => <VarianceChip value={num(r.variance_ugx)} /> },
  ];
  const branchCols: CsvColumn<any>[] = [
    textCol('branch', 'Branch', (r) => r.branch_name, true),
    numCol('shifts', 'Shifts', (r) => r.shifts),
    numCol('mismatched', 'Mismatched', (r) => r.mismatched),
    numCol('expected', 'Expected', (r) => r.expected_ugx, money),
    numCol('counted', 'Counted', (r) => r.counted_ugx, money),
    { ...numCol('variance', 'Over / short', (r: any) => r.variance_ugx), render: (r: any) => <VarianceChip value={num(r.variance_ugx)} /> },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {q.isLoading ? (
          <TileSkeletons />
        ) : (
          <>
            <StatCard label="Shifts short" value={count(s?.shortfall_count)} icon={<TrendingDown className="size-5" />} tone="error" />
            <StatCard label="Total short" value={ugx(Math.abs(num(s?.total_shortfall)))} icon={<Coins className="size-5" />} tone="error" />
            <StatCard label="Shifts over" value={count(s?.surplus_count)} icon={<TrendingUp className="size-5" />} tone="warning" />
            <StatCard label="Total over" value={ugx(s?.total_surplus)} icon={<Coins className="size-5" />} tone="warning" />
          </>
        )}
      </div>
      <TableCard
        title="Shifts that did not match"
        sub="Closed shifts where counted cash differs from what was expected"
        filename={fileRange('cash-variance-shifts', range)}
        rows={(d?.shifts || []) as any[]}
        columns={shiftCols}
        rowKey={(r) => r.id}
        loading={q.isLoading}
        maxHeight={560}
        empty={<div className="px-5 pb-6 text-sm text-ink-500">Every counted shift matched.</div>}
      />
      <TableCard
        title="By branch"
        filename={fileRange('cash-variance-branches', range)}
        rows={(d?.branches || []) as any[]}
        columns={branchCols}
        rowKey={(r) => r.branch_id}
        loading={q.isLoading}
      />
    </div>
  );
}

/* ─── Car-type mix ────────────────────────────────────────────────────── */

function MixTab({ range }: { range: Range }) {
  const q = useApi(['car-type-mix', range.from, range.to], () => api.carTypeMix(range.from, range.to));
  const d = q.data as any;
  if (q.error) return <ErrorState error={q.error} onRetry={q.refetch} />;

  const avg = ((d?.branch_average || []) as any[])
    .map((r) => ({ name: String(r.name), share: num(r.pct) }))
    .sort((a, b) => b.share - a.share);
  const avgOf = new Map(avg.map((a) => [a.name, a.share]));
  const types = avg.map((a) => a.name);

  // The API's per-worker mix values are not shares (they are each count
  // divided by the number of car types the worker washed), so normalise
  // them to shares here and recompute the difference from the average.
  const workers = ((d?.workers || []) as any[]).map((w) => {
    const raw = (w.mix || {}) as Record<string, number>;
    const total = Object.values(raw).reduce((t, v) => t + num(v), 0) || 1;
    const share: Record<string, number> = {};
    for (const [k, v] of Object.entries(raw)) share[k] = num(v) / total;
    const keys = new Set([...Object.keys(share), ...types]);
    let diff = 0;
    keys.forEach((k) => (diff += Math.abs((share[k] || 0) - (avgOf.get(k) || 0))));
    return { worker_name: w.worker_name, share, diff: Math.round((diff / 2) * 100) };
  });
  workers.sort((a, b) => b.diff - a.diff);

  const cols: CsvColumn<any>[] = [
    textCol('name', 'Worker', (r) => r.worker_name, true),
    {
      ...numCol('diff', 'Differs from average', (r: any) => r.diff),
      render: (r: any) => <span className={r.diff >= 30 ? 'font-semibold text-error-text' : ''}>{r.diff}%</span>,
    },
    ...types.map((t) => numCol(`t-${t}`, t, (r: any) => Math.round((r.share[t] || 0) * 100), (v) => `${num(v)}%`)),
  ];

  return (
    <div className="space-y-6">
      {d?.caveat && <Notice tone="info">{d.caveat}</Notice>}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Average mix" sub="Share of paid washes by car type" />
          <div className="px-5 pb-5">
            {q.isLoading ? (
              <Skeleton className="h-[200px]" />
            ) : (
              <Donut height={180} data={avg.map((a) => ({ name: a.name, value: Math.round(a.share * 1000) / 10 }))} format={(v) => `${v}%`} />
            )}
          </div>
        </Card>
        <TableCard
          className="lg:col-span-2"
          title="Each worker's mix"
          sub="“Differs from average” is how much of a worker's mix would have to change to match the average"
          filename={fileRange('car-type-mix', range)}
          rows={workers}
          columns={cols}
          rowKey={(r) => r.worker_name}
          loading={q.isLoading}
          maxHeight={560}
        />
      </div>
    </div>
  );
}

/* ─── Durations ───────────────────────────────────────────────────────── */

function DurationsTab({ range }: { range: Range }) {
  const q = useApi(['durations', range.from, range.to], () => api.durations(range.from, range.to));
  const rows = (q.data || []) as any[];
  const cols: CsvColumn<any>[] = [
    textCol('svc', 'Service', (r) => r.service_name, true),
    textCol('vc', 'Car type', (r) => r.vehicle_class_name),
    numCol('count', 'Washes', (r) => r.count),
    numCol('wash', 'Avg wash time', (r) => r.avg_wash_minutes, (v) => minutes(v)),
    numCol('collect', 'Avg wait to pay', (r) => r.avg_collection_minutes, (v) => minutes(v)),
  ];
  return (
    <TableCard
      title="How long washes take"
      sub="From start to washed, and from washed to paid"
      filename={fileRange('durations', range)}
      rows={rows}
      columns={cols}
      rowKey={(r) => `${r.service_name}-${r.vehicle_class_name}`}
      loading={q.isLoading}
      error={q.error}
      onRetry={q.refetch}
    />
  );
}

/* ─── Handovers ───────────────────────────────────────────────────────── */

function HandoversTab({ range }: { range: Range }) {
  const q = useApi(['handovers', range.from, range.to], () => api.handovers(range.from, range.to));
  const d = q.data as any;
  const cols: CsvColumn<any>[] = [
    textCol('job', 'Job', (r) => r.job_no, true),
    { ...textCol('when', 'Paid', (r: any) => r.settled_at), render: (r: any) => dateTime(r.settled_at) },
    textCol('starter', 'Started by', (r) => r.starter_name),
    textCol('settler', 'Finished by', (r) => r.settler_name),
    textCol('reason', 'Reason', (r) => HANDOVER_REASON[r.handover_reason] || reasonText(r.handover_reason)),
    numCol('amount', 'Amount', (r) => r.amount_ugx, money),
  ];
  const rateCols: CsvColumn<any>[] = [
    textCol('name', 'Worker', (r) => r.full_name, true),
    numCol('given', 'Handed over', (r) => r.given),
    numCol('received', 'Took over', (r) => r.received),
  ];
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
      <TableCard
        className="lg:col-span-2"
        title="Handovers"
        sub="One worker started the car, another took the payment"
        filename={fileRange('handovers', range)}
        rows={(d?.handovers || []) as any[]}
        columns={cols}
        rowKey={(r) => r.id}
        loading={q.isLoading}
        error={q.error}
        onRetry={q.refetch}
        maxHeight={560}
      />
      <TableCard
        title="By worker"
        filename={fileRange('handover-rates', range)}
        rows={(d?.rates || []) as any[]}
        columns={rateCols}
        rowKey={(r) => r.full_name}
        loading={q.isLoading}
      />
    </div>
  );
}

/* ─── Cancellations ───────────────────────────────────────────────────── */

function CancellationsTab({ range }: { range: Range }) {
  const q = useApi(['cancellations', range.from, range.to], () => api.cancellations(range.from, range.to));
  const rows = (q.data || []) as any[];
  const cols: CsvColumn<any>[] = [
    textCol('name', 'Worker', (r) => r.full_name, true),
    textCol('reason', 'Reason', (r) => reasonText(r.cancel_reason)),
    numCol('count', 'Cancelled', (r) => r.count),
    numCol('rate', 'Share of their cancellations', (r) => r.rate_pct, (v) => pct(v, 1)),
  ];
  const byWorker = new Map<string, number>();
  rows.forEach((r) => byWorker.set(r.full_name, (byWorker.get(r.full_name) || 0) + num(r.count)));
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
      <TableCard
        className="lg:col-span-2"
        title="Cancellations"
        filename={fileRange('cancellations', range)}
        rows={rows}
        columns={cols}
        rowKey={(r, i) => `${r.full_name}-${r.cancel_reason}-${i}`}
        loading={q.isLoading}
        error={q.error}
        onRetry={q.refetch}
        maxHeight={560}
      />
      <Card>
        <CardHeader title="Most cancellations" />
        <div className="px-5 pb-5">
          <RankedBars
            tone="error"
            items={[...byWorker.entries()]
              .sort((a, b) => b[1] - a[1])
              .slice(0, 8)
              .map(([label, value]) => ({ label, value }))}
          />
        </div>
      </Card>
    </div>
  );
}

/* ─── Unverified payments ─────────────────────────────────────────────── */

function UnverifiedTab({ range }: { range: Range }) {
  const q = useApi(['unverified', range.from, range.to], () => api.unverified(range.from, range.to));
  const rows = ((q.data || []) as any[]).filter((r) => num(r.unverified_count) > 0 || num(r.total_settled) > 0);
  const cols: CsvColumn<any>[] = [
    textCol('name', 'Worker', (r) => r.full_name, true),
    numCol('unverified', 'Unverified', (r) => r.unverified_count),
    numCol('total', 'Paid washes', (r) => r.total_settled),
    {
      ...numCol('rate', 'Unverified rate', (r: any) => r.rate_pct),
      render: (r: any) => <span className={num(r.rate_pct) >= 25 ? 'font-semibold text-error-text' : ''}>{pct(r.rate_pct, 1)}</span>,
    },
    numCol('dead', 'Phone dead', (r) => r.dead_phone),
    numCol('noapp', 'No app', (r) => r.no_app),
    numCol('err', 'App error', (r) => r.app_error),
  ];
  return (
    <div className="space-y-4">
      <Notice tone="info">
        An unverified payment is one taken without scanning the customer&apos;s app, so the customer never confirmed it. A high rate is
        worth a conversation.
      </Notice>
      <TableCard
        title="Unverified payments"
        filename={fileRange('unverified', range)}
        rows={rows}
        columns={cols}
        rowKey={(r, i) => `${r.full_name}-${i}`}
        loading={q.isLoading}
        error={q.error}
        onRetry={q.refetch}
      />
    </div>
  );
}

/* ─── Branches (org admin) ────────────────────────────────────────────── */

function BranchesTab({ range }: { range: Range }) {
  const q = useApi(['report-branches', range.from, range.to], () => api.branches(range.from, range.to));
  const rows = (q.data || []) as any[];
  const cols: CsvColumn<any>[] = [
    textCol('name', 'Branch', (r) => r.branch_name, true),
    textCol('code', 'Code', (r) => r.code),
    numCol('washes', 'Washes', (r) => r.washes),
    numCol('gross', 'Takings', (r) => r.gross_ugx, money),
    numCol('avg', 'Avg ticket', (r) => r.avg_ticket, money),
    numCol('variance', 'Cash variance', (r) => r.total_variance, money),
    numCol('cancel', 'Cancelled', (r) => r.cancellations),
    numCol('corr', 'Corrections', (r) => r.corrections),
    numCol('disp', 'Disputes', (r) => r.disputes),
    numCol('rev', 'Reversals', (r) => r.reversals),
    numCol('staff', 'Staff', (r) => r.staff_count),
  ];
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Takings by branch" />
        <div className="px-3 pb-4">
          {q.isLoading ? (
            <Skeleton className="mx-2 h-[240px]" />
          ) : (
            <Bars
              data={rows.map((r) => ({ name: r.code || r.branch_name, gross: num(r.gross_ugx) }))}
              x="name"
              y="gross"
              name="Takings"
              format={(v) => ugx(v)}
              yFormat={(v) => ugxShort(v).replace('UGX ', '')}
            />
          )}
        </div>
      </Card>
      <TableCard
        title="Branches"
        filename={fileRange('branches', range)}
        rows={rows}
        columns={cols}
        rowKey={(r) => r.branch_id}
        loading={q.isLoading}
        error={q.error}
        onRetry={q.refetch}
      />
    </div>
  );
}

/* ─── Loyalty (org admin) ─────────────────────────────────────────────── */

function LoyaltyTab({ range }: { range: Range }) {
  const q = useApi(['loyalty', range.from, range.to], () => api.loyalty(range.from, range.to));
  const d = q.data as any;
  const s = d?.stats;
  if (q.error) return <ErrorState error={q.error} onRetry={q.refetch} />;
  const cols: CsvColumn<any>[] = [
    textCol('name', 'Customer', (r) => r.full_name, true),
    numCol('washes', 'Washes so far', (r) => r.wash_count),
    numCol('req', 'Needed for a free wash', (r) => r.washes_required),
    numCol('left', 'To go', (r) => Math.max(0, num(r.washes_required) - num(r.wash_count))),
    numCol('credits', 'Free washes waiting', (r) => r.free_wash_credits),
  ];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {q.isLoading ? (
          <TileSkeletons />
        ) : (
          <>
            <StatCard label="Free washes earned" value={count(s?.credits_granted)} icon={<Gift className="size-5" />} />
            <StatCard
              label="Free washes used"
              value={count(s?.credits_redeemed)}
              hint={`${ugx(s?.redemption_value_ugx)} in value`}
              icon={<Undo2 className="size-5" />}
              tone="success"
            />
            <StatCard
              label="Free washes outstanding"
              value={count(s?.outstanding_credits)}
              hint={`${count(s?.clients_with_credits)} customers holding them`}
              icon={<Percent className="size-5" />}
              tone="info"
            />
            <StatCard
              label="Owed in free washes"
              value={ugx(d?.unredeemed_liability_ugx)}
              hint={`At an average wash of ${ugx(d?.avg_wash_price_ugx)}`}
              icon={<Wallet className="size-5" />}
              tone="warning"
            />
          </>
        )}
      </div>
      <TableCard
        title="Close to a free wash"
        filename={fileRange('loyalty-near-reward', range)}
        rows={(d?.near_reward || []) as any[]}
        columns={cols}
        rowKey={(r) => r.id}
        loading={q.isLoading}
      />
    </div>
  );
}
