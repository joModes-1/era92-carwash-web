'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- report rows come untyped from the API, as on the other console pages */

import { useState } from 'react';
import {
  AlertTriangle, ArrowRightLeft, Ban, Banknote, Check, ChevronLeft, ClipboardList, Gift, HelpCircle, Info,
  Moon, Scale, Store, Trophy, User,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { daysAgoKampala, todayKampala } from '@/lib/format';
import { Avatar, PageHeader } from '@/components/ui';
import { TableCard, numCol, textCol, HANDOVER_REASON, reasonText, type CsvColumn } from '@/features/ops/shared';
import {
  Banner, BarChart, IconChip, KeyFig, Note, Pill, PillTone, ProgressBar, Row, Section, Seg, SoftCard, Tile, TintTone,
  compact, weekday,
} from './homeKit';

/**
 * The owner's Reports — the phone app's org admin Reports
 * (mobile/src/screens/orgadmin/ReportsScreen.tsx) and the reports it opens
 * from "More reports" (Performance, Cash Variance, Cancellations, Unverified
 * payments, Handovers, Loyalty), each a copy of the app screen. Stale Alerts
 * and Exceptions open the web's Live jobs and Exceptions pages.
 *
 * At phone width it is the app. Wider screens (lg and up) add, by CSS only:
 * figures four to a row, sections side by side, and under each report its
 * full table with a CSV download.
 */

type Range = '1' | '7' | '30';
const RANGES: { value: Range; label: string }[] = [
  { value: '1', label: 'Today' },
  { value: '7', label: 'This week' },
  { value: '30', label: '30 days' },
];
const days = (r: Range) => Number(r);
const datesOf = (r: Range) => {
  const to = todayKampala();
  return { from: r === '1' ? to : daysAgoKampala(days(r) - 1), to };
};
const wordOf = (r: Range) => (r === '1' ? 'today' : r === '7' ? 'this week' : 'in the last 30 days');
/** Kampala's clock now, "HH:MM" — today is compared with yesterday up to the same time. */
const kampalaNow = () =>
  new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Africa/Kampala' });
const money = (n: any) => Math.round(Number(n || 0)).toLocaleString('en-US');
const fileOf = (name: string, r: Range) => {
  const { from, to } = datesOf(r);
  return `${name}-${from}-to-${to}`;
};

type View = 'main' | 'performance' | 'variance' | 'cancellations' | 'unverified' | 'handovers' | 'loyalty';

const MORE: { view?: View; href?: string; icon: React.ReactNode; tone: TintTone; title: string; sub: string }[] = [
  { view: 'performance', icon: <Trophy className="size-[18px]" />, tone: 'primary', title: 'Performance', sub: 'Who washed the most' },
  { view: 'variance', icon: <Scale className="size-[18px]" />, tone: 'info', title: 'Cash Variance', sub: 'Expected vs counted' },
  { href: '/admin/live/', icon: <AlertTriangle className="size-[18px]" />, tone: 'warning', title: 'Stale Alerts', sub: 'Cars stuck too long' },
  { href: '/admin/exceptions/', icon: <ClipboardList className="size-[18px]" />, tone: 'error', title: 'Exceptions', sub: 'Cancellations, disputes, handovers' },
  { view: 'cancellations', icon: <Ban className="size-[18px]" />, tone: 'error', title: 'Cancellations', sub: 'Who cancelled the most, and why' },
  { view: 'unverified', icon: <HelpCircle className="size-[18px]" />, tone: 'info', title: 'Unverified payments', sub: 'Paid without scanning, by worker' },
  { view: 'handovers', icon: <ArrowRightLeft className="size-[18px]" />, tone: 'primary', title: 'Handovers', sub: 'Cars started by one, finished by another' },
  { view: 'loyalty', icon: <Gift className="size-[18px]" />, tone: 'success', title: 'Loyalty', sub: 'Free washes earned, used and owed' },
];

export function OwnerReports() {
  const [view, setView] = useState<View>('main');
  // Kept here so coming back from a report keeps the period, as the app does.
  const [range, setRange] = useState<Range>('7');
  const open = (v: View) => {
    setView(v);
    window.scrollTo({ top: 0 });
  };
  const back = () => open('main');

  return (
    <div className="mx-auto max-w-[1100px] 2xl:max-w-[1400px]">
      {view === 'main' && <Main onOpen={open} range={range} setRange={setRange} />}
      {view === 'performance' && <Performance onBack={back} />}
      {view === 'variance' && <Variance onBack={back} />}
      {view === 'cancellations' && <Cancellations onBack={back} />}
      {view === 'unverified' && <Unverified onBack={back} />}
      {view === 'handovers' && <Handovers onBack={back} />}
      {view === 'loyalty' && <Loyalty onBack={back} />}
    </div>
  );
}

/* ─── Shared pieces ───────────────────────────────────────────────────── */

/** A report's top line: the round back button, the page name, what it shows. */
function DetailHeader({ title, sub, onBack }: { title: string; sub?: string; onBack: () => void }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to Reports"
        className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-900 transition hover:bg-soft"
      >
        <ChevronLeft className="size-5" />
      </button>
      <div className="min-w-0">
        <h1 className="truncate text-[22px] font-bold leading-7 text-ink-900">{title}</h1>
        {sub ? <p className="truncate text-[13px] font-medium text-ink-500">{sub}</p> : null}
      </div>
    </div>
  );
}

function RangeChips({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  return <Seg options={RANGES} value={value} onChange={onChange} />;
}

function Failed({ what, error }: { what: string; error: unknown }) {
  return (
    <SoftCard flush>
      <Row
        leading={<IconChip icon={<AlertTriangle className="size-4" />} tone="error" />}
        title={`Couldn't load ${what}`}
        sub={(error as Error)?.message || 'Try again.'}
        last
      />
    </SoftCard>
  );
}

function AllClear({ title, sub }: { title: string; sub: string }) {
  return (
    <SoftCard flush>
      <Row leading={<IconChip icon={<Check className="size-4" />} tone="success" />} title={title} sub={sub} last />
    </SoftCard>
  );
}

/** Wide screens only: a long list keeps its own scroll instead of stretching the page. */
const LONG_LIST = 'lg:max-h-[560px] lg:overflow-y-auto';

/** Wide screens only: the report's full table, sortable, with a CSV download. */
function WideTable<T>(props: { title: string; filename: string; rows: T[]; columns: CsvColumn<T>[]; rowKey: (r: T, i: number) => string }) {
  return (
    <div className="mt-8 hidden lg:block">
      <TableCard {...props} sub="Full table — sort by any column, or download it" maxHeight={560} />
    </div>
  );
}

/* ─── Reports (the app's page) ────────────────────────────────────────── */

function Main({ onOpen, range, setRange }: { onOpen: (v: View) => void; range: Range; setRange: (r: Range) => void }) {
  const n = days(range);
  const { from, to } = datesOf(range);
  const yesterday = daysAgoKampala(1);

  const trendQ = useApi(['trend', n * 2], () => api.trend(n * 2));
  const todayQ = useApi(['daily', to, ''], () => api.daily(to));
  const yestQ = useApi(['daily-by-now', yesterday], () => api.daily(yesterday, undefined, kampalaNow()));
  const branchQ = useApi(['report-branches', from, to], () => api.branches(from, to));
  const durQ = useApi(['durations', from, to], () => api.durations(from, to));

  // ── Money and washes over the period, against the one before ──
  const trend: any[] = (trendQ.data as any[]) || [];
  const current = trend.slice(-n);
  const previous = trend.slice(0, Math.max(0, trend.length - n));
  const sumOf = (rows: any[], k: string) => rows.reduce((t, r) => t + Number(r[k] || 0), 0);

  let revenue = sumOf(current, 'gross_ugx');
  let before = sumOf(previous, 'gross_ugx');
  let washes = sumOf(current, 'washes');
  let free = sumOf(current, 'free_washes');
  let values = current.map((r) => Number(r.gross_ugx || 0));
  let labels = current.map((r, i) => {
    const d = new Date(String(r.day).slice(0, 10) + 'T12:00:00Z');
    if (range === '7') return d.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'Africa/Kampala' });
    return i % 5 === 0 || i === current.length - 1 ? String(d.getUTCDate()) : '';
  });
  if (range === '1') {
    // Today runs by the hour, against yesterday up to this time.
    const s: any = (todayQ.data as any)?.summary || {};
    revenue = Number(s.gross_ugx || 0);
    before = Number((yestQ.data as any)?.summary?.gross_ugx || 0);
    washes = Number(s.settled_washes || 0);
    free = Number(s.redemption_count || 0);
    const byHour = new Map<number, number>((((todayQ.data as any)?.by_hour || []) as any[]).map((h) => [Number(h.hour), Number(h.settled || 0)]));
    const hours = Array.from({ length: 12 }, (_, i) => 7 + i);
    values = hours.map((h) => byHour.get(h) || 0);
    labels = hours.map((h) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'a' : 'p'}`);
  }
  const change = before > 0 ? Math.round(((revenue - before) / before) * 100) : null;
  const periodWord = range === '1' ? 'yesterday by now' : `the ${n} days before`;
  const avgTicket = washes > 0 ? Math.round(revenue / washes) : 0;

  // ── Services sold, and how long a wash takes ──
  const dur: any[] = (durQ.data as any[]) || [];
  const durCount = dur.reduce((t, r) => t + Number(r.count || 0), 0);
  const avgWash = durCount > 0
    ? Math.round(dur.reduce((t, r) => t + Number(r.avg_wash_minutes || 0) * Number(r.count || 0), 0) / durCount)
    : null;
  const bySvc = new Map<string, number>();
  dur.forEach((r) => bySvc.set(r.service_name, (bySvc.get(r.service_name) || 0) + Number(r.count || 0)));
  const services = [...bySvc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);

  const branchRows = [...(((branchQ.data as any[]) || []) as any[])].sort((a, b) => Number(b.gross_ugx) - Number(a.gross_ugx));
  const rangeWord = range === '1' ? 'today' : range === '7' ? 'this week' : 'last 30 days';

  return (
    <>
      <PageHeader title="Reports" sub={range === '1' ? 'Today so far' : `Last ${n} days`} />
      <RangeChips value={range} onChange={setRange} />

      <SoftCard className="mt-4">
        <div className="text-[14px] font-medium text-ink-500">Revenue</div>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className="truncate text-[26px] font-extrabold leading-8 tabular-nums text-ink-900">UGX {money(revenue)}</span>
          {change !== null && change !== 0 ? <Pill tone={change > 0 ? 'ok' : 'bad'} label={`${change > 0 ? '↑' : '↓'} ${Math.abs(change)}%`} /> : null}
        </div>
        <div className="text-[12px] font-medium text-ink-500">
          {change === null ? `Nothing in ${periodWord}` : change === 0 ? `Same as ${periodWord}` : `${change > 0 ? 'Up' : 'Down'} on ${periodWord}`}
        </div>
        <BarChart values={values} labels={labels} height={150} />
      </SoftCard>

      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile small tone="primary" label="Washes" value={String(washes)} sub={rangeWord} />
        <Tile small tone="info" label="Average ticket" value={compact(avgTicket)} sub="UGX per wash" />
        <Tile small tone="success" label="Free washes" value={String(free)} sub="Points and offers" />
        <Tile small tone="warning" label="Avg wash time" value={avgWash === null ? '—' : `${avgWash}m`} sub="Start to done" />
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div>
          <Section title="Services" />
          <SoftCard>
            {services.length ? (
              <div className="space-y-3">
                {services.map(([name, count]) => {
                  const pct = durCount > 0 ? Math.round((count / durCount) * 100) : 0;
                  return (
                    <div key={name}>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="truncate text-[14px] font-semibold text-ink-900">{name}</span>
                        <span className="text-[14px] font-extrabold text-soft-text">{pct}%</span>
                      </div>
                      <ProgressBar fraction={pct / 100} />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-[12px] font-medium text-ink-500">No finished washes {rangeWord}.</div>
            )}
          </SoftCard>
        </div>

        <div>
          <Section title="Branch comparison" />
          <SoftCard flush>
            {branchRows.length ? (
              branchRows.map((b, i) => (
                <Row
                  key={b.branch_id}
                  leading={<IconChip icon={<Store className="size-4" />} tone="primary" />}
                  title={b.branch_name}
                  sub={`${Number(b.washes || 0)} washes · avg ${compact(Number(b.avg_ticket || 0))}`}
                  trailing={<span className="text-[15px] font-bold tabular-nums text-ink-900">{compact(Number(b.gross_ugx || 0))}</span>}
                  href={`/admin/branches/?id=${b.branch_id}`}
                  last={i === branchRows.length - 1}
                />
              ))
            ) : (
              <Row title="No branches yet" last />
            )}
          </SoftCard>
        </div>
      </div>

      <div className="mt-6">
        <Section title="More reports" />
        <SoftCard flush className="lg:grid lg:grid-cols-2 lg:gap-x-8">
          {MORE.map((m, i) => (
            <Row
              key={m.title}
              leading={<IconChip icon={m.icon} tone={m.tone} square />}
              title={m.title}
              sub={m.sub}
              chevron
              href={m.href}
              onClick={m.view ? () => onOpen(m.view!) : undefined}
              last={i === MORE.length - 1}
            />
          ))}
        </SoftCard>
      </div>

      <WideTable
        title="Branches"
        filename={fileOf('branches', range)}
        rows={branchRows}
        rowKey={(r: any) => r.branch_id}
        columns={[
          textCol('name', 'Branch', (r: any) => r.branch_name, true),
          numCol('washes', 'Washes', (r: any) => r.washes),
          numCol('gross', 'Takings', (r: any) => r.gross_ugx),
          numCol('avg', 'Avg ticket', (r: any) => r.avg_ticket),
          numCol('variance', 'Cash variance', (r: any) => r.total_variance),
          numCol('cancel', 'Cancelled', (r: any) => r.cancellations),
          numCol('disp', 'Disputes', (r: any) => r.disputes),
          numCol('rev', 'Reversals', (r: any) => r.reversals),
          numCol('staff', 'Staff', (r: any) => r.staff_count),
        ]}
      />
    </>
  );
}

/* ─── Performance ─────────────────────────────────────────────────────── */

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

function Performance({ onBack }: { onBack: () => void }) {
  const [range, setRange] = useState<Range>('7');
  const { from, to } = datesOf(range);
  const workersQ = useApi(['report-workers', from, to], () => api.workers(from, to));
  const staffQ = useApi(['staff'], api.listStaff);
  const durQ = useApi(['durations', from, to], () => api.durations(from, to));

  const workers: any[] = (workersQ.data as any[]) || [];
  const branchOf = (id: string) => (((staffQ.data as any[]) || []) as any[]).find((s) => s.id === id)?.branch_name || '';
  const ranked = workers.filter((w) => Number(w.washes_started || 0) > 0).sort((a, b) => Number(b.washes_started) - Number(a.washes_started));
  const idle = workers.filter((w) => Number(w.washes_started || 0) === 0);
  const top = ranked[0];
  const max = Math.max(1, Number(top?.washes_started || 0));
  const total = ranked.reduce((t, w) => t + Number(w.washes_started || 0), 0);
  const cash = ranked.reduce((t, w) => t + Number(w.cash_taken_ugx || 0), 0);
  const dur: any[] = (durQ.data as any[]) || [];
  const cnt = dur.reduce((t, r) => t + Number(r.count || 0), 0);
  const avgWash = cnt ? Math.round(dur.reduce((t, r) => t + Number(r.avg_wash_minutes || 0) * Number(r.count || 0), 0) / cnt) : null;
  const word = wordOf(range);

  return (
    <>
      <DetailHeader title="Performance" sub="Who washed the most" onBack={onBack} />
      <RangeChips value={range} onChange={setRange} />
      <div className="mt-4 space-y-4">
        {workersQ.error ? (
          <Failed what="performance" error={workersQ.error} />
        ) : (
          <>
            {top ? (
              <Banner icon={<Trophy className="size-[22px]" />}>
                <div className="text-[12px] font-bold tracking-[0.6px] text-white/90">TOP WASHER</div>
                <div className="my-0.5 truncate text-[22px] font-extrabold">{top.full_name}</div>
                <div className="truncate text-[13px] font-medium text-white/90">
                  {top.washes_started} washes{branchOf(top.id) ? ` · ${branchOf(top.id)}` : ''}
                </div>
              </Banner>
            ) : null}

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Tile small tone="primary" label="Total washes" value={String(total)} sub={word} />
              <Tile small tone="success" label="Avg wash time" value={avgWash === null ? '—' : `${avgWash}m`} sub="Start to done" />
              <Tile small tone="warning" label="Cash taken" value={compact(cash)} sub="UGX by the team" />
              <Tile small tone="info" label="Washing" value={String(ranked.length)} sub={`staff active ${word}`} />
            </div>

            <div>
              <Section title="Leaderboard" />
              <SoftCard flush className={LONG_LIST}>
                {ranked.length === 0 ? (
                  <Row leading={<IconChip icon={<Moon className="size-4" />} tone="neutral" />} title="No washes yet" sub={`Nobody started a wash ${word}`} last />
                ) : (
                  ranked.map((w, i) => {
                    const started = Number(w.washes_started || 0);
                    const unverified = Number(w.unverified_count || 0);
                    return (
                      <div key={w.id} className={`flex items-center gap-3 py-3 ${i === ranked.length - 1 ? '' : 'border-b border-line-soft'}`}>
                        <span className="w-[18px] text-center text-[14px] font-semibold text-ink-500">{i + 1}</span>
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-soft text-[14px] font-bold text-soft-text">
                          {initials(w.full_name || '?')}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-[15px] font-bold text-ink-900">{w.full_name}</span>
                            <span className="text-[15px] font-extrabold tabular-nums text-ink-900">{started}</span>
                          </div>
                          <ProgressBar fraction={started / max} className="my-2" />
                          <div className="flex flex-wrap items-center gap-2">
                            <Pill tone="warn" label={compact(Number(w.cash_taken_ugx || 0))} />
                            {branchOf(w.id) ? <span className="text-[12px] font-medium text-ink-500">{branchOf(w.id)}</span> : null}
                            {unverified ? <Pill tone="bad" label={`${unverified} unconfirmed`} /> : null}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </SoftCard>
            </div>

            {idle.length > 0 ? (
              <div>
                <Section title="No washes this period" right={<Pill tone="neutral" label={String(idle.length)} />} />
                <SoftCard flush className={LONG_LIST}>
                  {idle.map((w, i) => (
                    <Row
                      key={w.id}
                      leading={
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink-50 text-[14px] font-bold text-ink-500">
                          {initials(w.full_name || '?')}
                        </span>
                      }
                      title={w.full_name}
                      sub={branchOf(w.id) || undefined}
                      last={i === idle.length - 1}
                    />
                  ))}
                </SoftCard>
              </div>
            ) : null}
          </>
        )}
      </div>
      <WideTable
        title="Staff performance"
        filename={fileOf('staff-performance', range)}
        rows={workers}
        rowKey={(r: any) => r.id}
        columns={[
          textCol('name', 'Worker', (r: any) => r.full_name, true),
          textCol('branch', 'Branch', (r: any) => branchOf(r.id)),
          numCol('started', 'Washes', (r: any) => r.washes_started),
          numCol('cash', 'Cash taken', (r: any) => r.cash_taken_ugx),
          numCol('unverified', 'Unconfirmed', (r: any) => r.unverified_count),
        ]}
      />
    </>
  );
}

/* ─── Cash Variance ───────────────────────────────────────────────────── */

const ugxAbs = (n: number) => `UGX ${Math.abs(n).toLocaleString('en-US')}`;
const varTone = (v: number): { pill: PillTone; tint: TintTone } =>
  v < 0 ? { pill: 'bad', tint: 'error' } : v > 0 ? { pill: 'blue', tint: 'info' } : { pill: 'ok', tint: 'success' };

function Variance({ onBack }: { onBack: () => void }) {
  const [range, setRange] = useState<Range>('7');
  const { from, to } = datesOf(range);
  const q = useApi(['cash-variance', from, to], () => api.cashVariance(from, to));
  const d: any = q.data;
  const branches: any[] = d?.branches || [];
  const shifts: any[] = d?.shifts || [];
  const expected = branches.reduce((t, b) => t + Number(b.expected_ugx || 0), 0);
  const diff = branches.length
    ? branches.reduce((t, b) => t + Number(b.variance_ugx || 0), 0)
    : shifts.reduce((t, s) => t + Number(s.variance_ugx || 0), 0);
  const counted = branches.reduce((t, b) => t + Number(b.shifts || 0), 0);
  const word = wordOf(range);
  const off = shifts.filter((s) => Number(s.variance_ugx || 0) !== 0);

  return (
    <>
      <DetailHeader
        title="Cash Variance"
        sub={`${range === '1' ? 'Today' : range === '7' ? 'This week' : 'Last 30 days'} · counted vs expected`}
        onBack={onBack}
      />
      <RangeChips value={range} onChange={setRange} />
      <div className="mt-4 space-y-4">
        {q.error ? (
          <Failed what="cash variance" error={q.error} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Tile
                small
                icon={<Scale className="size-4" />}
                tone="primary"
                label="Expected"
                value={branches.length ? expected.toLocaleString('en-US') : '—'}
                sub={branches.length ? `UGX · ${counted} shift${counted === 1 ? '' : 's'} counted` : 'UGX'}
              />
              <Tile
                small
                icon={<AlertTriangle className="size-4" />}
                tone={varTone(diff).tint}
                label="Difference"
                value={diff === 0 ? '0' : `${diff < 0 ? '-' : '+'}${Math.abs(diff).toLocaleString('en-US')}`}
                sub={diff < 0 ? 'UGX short' : diff > 0 ? 'UGX over' : 'All balanced'}
              />
            </div>

            {branches.length > 0 ? (
              <div>
                <Section title="By branch" />
                <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                  {branches.map((b) => {
                    const v = Number(b.variance_ugx || 0);
                    const t = varTone(v);
                    const n = Number(b.mismatched || 0);
                    return (
                      <SoftCard key={b.branch_id}>
                        <div className="flex items-center gap-3">
                          <IconChip icon={<Store className="size-4" />} tone={t.tint} />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[16px] font-bold text-ink-900">{b.branch_name}</div>
                            <div className="text-[12px] font-medium text-ink-500">
                              {b.shifts} shift{Number(b.shifts) === 1 ? '' : 's'}{n ? ` · ${n} off` : ''}
                            </div>
                          </div>
                          <Pill tone={t.pill} label={v === 0 ? 'Balanced' : `${v < 0 ? '-' : '+'}${ugxAbs(v)}`} />
                        </div>
                        <div className="mt-3.5 flex gap-2.5">
                          <KeyFig label="Expected" value={ugxAbs(Number(b.expected_ugx || 0))} />
                          <KeyFig label="Counted" value={ugxAbs(Number(b.counted_ugx || 0))} />
                        </div>
                      </SoftCard>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div>
              <Section title="Shifts that didn't match" right={off.length ? <Pill tone="neutral" label={String(off.length)} /> : undefined} />
              <SoftCard flush className={LONG_LIST}>
                {off.length === 0 ? (
                  <Row leading={<IconChip icon={<Check className="size-4" />} tone="success" />} title="Every shift balanced" sub={`No cash differences ${word}`} last />
                ) : (
                  off.map((s, i) => {
                    const v = Number(s.variance_ugx || 0);
                    const t = varTone(v);
                    return (
                      <Row
                        key={s.id || i}
                        leading={<IconChip icon={<Banknote className="size-4" />} tone={t.tint} />}
                        title={s.worker_name}
                        sub={`${weekday(String(s.date).slice(0, 10))} · ${s.branch_name}`}
                        trailing={<Pill tone={t.pill} label={`${v < 0 ? 'Short' : 'Over'} ${compact(Math.abs(v))}`} />}
                        last={i === off.length - 1}
                      />
                    );
                  })
                )}
              </SoftCard>
            </div>
          </>
        )}
      </div>
      <WideTable
        title="Counted shifts"
        filename={fileOf('cash-variance', range)}
        rows={shifts}
        rowKey={(r: any, i) => r.id || String(i)}
        columns={[
          textCol('date', 'Date', (r: any) => String(r.date).slice(0, 10)),
          textCol('worker', 'Worker', (r: any) => r.worker_name, true),
          textCol('branch', 'Branch', (r: any) => r.branch_name),
          numCol('expected', 'Expected', (r: any) => r.expected_cash_ugx),
          numCol('counted', 'Counted', (r: any) => r.counted_cash_ugx),
          numCol('variance', 'Over / short', (r: any) => r.variance_ugx),
        ]}
      />
    </>
  );
}

/* ─── Cancellations ───────────────────────────────────────────────────── */

function Cancellations({ onBack }: { onBack: () => void }) {
  const [range, setRange] = useState<Range>('7');
  const { from, to } = datesOf(range);
  const q = useApi(['cancellations', from, to], () => api.cancellations(from, to));
  const rows: any[] = (q.data as any[]) || [];
  const total = rows.reduce((t, r) => t + Number(r.count || 0), 0);
  const byWorker = new Map<string, number>();
  const byReason = new Map<string, number>();
  rows.forEach((r) => {
    byWorker.set(r.full_name, (byWorker.get(r.full_name) || 0) + Number(r.count || 0));
    const why = reasonText(r.cancel_reason) || 'No reason given';
    byReason.set(why, (byReason.get(why) || 0) + Number(r.count || 0));
  });
  const workers = [...byWorker.entries()].sort((a, b) => b[1] - a[1]);
  const reasons = [...byReason.entries()].sort((a, b) => b[1] - a[1]);
  const top = workers[0]?.[1] || 1;
  const word = wordOf(range);

  return (
    <>
      <DetailHeader title="Cancellations" sub={q.data ? `${total} cancelled ${word}` : undefined} onBack={onBack} />
      <RangeChips value={range} onChange={setRange} />
      <div className="mt-4 space-y-4">
        {q.error ? (
          <Failed what="cancellations" error={q.error} />
        ) : q.data && total === 0 ? (
          <AllClear title="No cancellations" sub={`No wash was cancelled after it started ${word}`} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Tile small icon={<Ban className="size-4" />} tone="error" label="Cancelled" value={String(total)} sub={word} />
              <Tile small icon={<User className="size-4" />} tone="primary" label="Workers" value={String(workers.length)} sub="cancelled at least one" />
            </div>
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
              <div>
                <Section title="Most cancellations" />
                <SoftCard>
                  <div className="space-y-3">
                    {workers.slice(0, 8).map(([name, n]) => (
                      <div key={name}>
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="truncate text-[14px] font-semibold text-ink-900">{name}</span>
                          <span className="text-[14px] font-extrabold text-soft-text">{n}</span>
                        </div>
                        <ProgressBar fraction={n / top} />
                      </div>
                    ))}
                  </div>
                </SoftCard>
              </div>
              <div>
                <Section title="Why they were cancelled" />
                <SoftCard flush>
                  {reasons.map(([why, n], i) => (
                    <Row
                      key={why}
                      leading={<IconChip icon={<Ban className="size-4" />} tone="error" />}
                      title={why}
                      sub={`${Math.round((n / Math.max(1, total)) * 100)}% of cancellations`}
                      trailing={<Pill tone="bad" label={String(n)} />}
                      last={i === reasons.length - 1}
                    />
                  ))}
                </SoftCard>
              </div>
            </div>
          </>
        )}
      </div>
      <WideTable
        title="Cancellations by worker and reason"
        filename={fileOf('cancellations', range)}
        rows={rows}
        rowKey={(r: any, i) => `${r.full_name}-${r.cancel_reason}-${i}`}
        columns={[
          textCol('name', 'Worker', (r: any) => r.full_name, true),
          textCol('reason', 'Reason', (r: any) => reasonText(r.cancel_reason)),
          numCol('count', 'Cancelled', (r: any) => r.count),
        ]}
      />
    </>
  );
}

/* ─── Unverified payments ─────────────────────────────────────────────── */

/** At or above this share of a worker's paid washes, the rate shows red. */
const HIGH_RATE = 25;

function Unverified({ onBack }: { onBack: () => void }) {
  const [range, setRange] = useState<Range>('7');
  const { from, to } = datesOf(range);
  const q = useApi(['unverified', from, to], () => api.unverified(from, to));
  const all: any[] = (q.data as any[]) || [];
  // Most unverified first: a 1-of-1 worker is not the problem a 1,000-of-1,300 one is.
  const rows = all.filter((r) => Number(r.unverified_count || 0) > 0).sort((a, b) => Number(b.unverified_count || 0) - Number(a.unverified_count || 0));
  const unverified = rows.reduce((t, r) => t + Number(r.unverified_count || 0), 0);
  const paid = all.reduce((t, r) => t + Number(r.total_settled || 0), 0);
  const rate = paid ? Math.round((unverified / paid) * 100) : null;
  const word = wordOf(range);
  const why = (r: any) =>
    [
      Number(r.dead_phone) ? `dead phone ${r.dead_phone}` : '',
      Number(r.no_app) ? `no app ${r.no_app}` : '',
      Number(r.app_error) ? `error ${r.app_error}` : '',
    ].filter(Boolean).join(' · ');

  return (
    <>
      <DetailHeader title="Unverified payments" sub={q.data ? `${unverified} ${word}` : undefined} onBack={onBack} />
      <RangeChips value={range} onChange={setRange} />
      <div className="mt-4 space-y-4">
        <Note icon={<Info className="size-[15px]" />}>
          An unverified payment was taken without scanning the customer&apos;s app, so the customer never confirmed it. A high rate is worth a conversation.
        </Note>
        {q.error ? (
          <Failed what="this report" error={q.error} />
        ) : q.data && rows.length === 0 ? (
          <AllClear title="All payments confirmed" sub={`Every paid wash was scanned ${word}`} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Tile small icon={<HelpCircle className="size-4" />} tone="info" label="Unverified" value={String(unverified)} sub={`of ${paid} paid washes`} />
              <Tile small tone={rate !== null && rate >= HIGH_RATE ? 'error' : 'primary'} label="Rate" value={rate === null ? '—' : `${rate}%`} sub="of paid washes" />
            </div>
            <div>
              <Section title="By worker" />
              <SoftCard flush className="lg:grid lg:grid-cols-2 lg:gap-x-8">
                {rows.map((r, i) => {
                  const pct = Number(r.rate_pct || 0);
                  return (
                    <Row
                      key={`${r.full_name}-${i}`}
                      leading={<Avatar name={r.full_name} size={40} />}
                      title={r.full_name}
                      sub={`${r.unverified_count} of ${r.total_settled} paid washes${why(r) ? `\n${why(r)}` : ''}`}
                      trailing={<Pill tone={pct >= HIGH_RATE ? 'bad' : 'warn'} label={`${Math.round(pct)}%`} />}
                      last={i === rows.length - 1}
                    />
                  );
                })}
              </SoftCard>
            </div>
          </>
        )}
      </div>
      <WideTable
        title="Unverified payments by worker"
        filename={fileOf('unverified', range)}
        rows={all.filter((r) => Number(r.unverified_count) > 0 || Number(r.total_settled) > 0)}
        rowKey={(r: any, i) => `${r.full_name}-${i}`}
        columns={[
          textCol('name', 'Worker', (r: any) => r.full_name, true),
          numCol('unverified', 'Unverified', (r: any) => r.unverified_count),
          numCol('total', 'Paid washes', (r: any) => r.total_settled),
          numCol('rate', 'Rate %', (r: any) => r.rate_pct, (v) => `${Math.round(Number(v) || 0)}%`),
          numCol('dead', 'Phone dead', (r: any) => r.dead_phone),
          numCol('noapp', 'No app', (r: any) => r.no_app),
          numCol('err', 'App error', (r: any) => r.app_error),
        ]}
      />
    </>
  );
}

/* ─── Handovers ───────────────────────────────────────────────────────── */

/** The busiest workers and the newest handovers; the totals above count them all. */
const TOP_WORKERS = 8;
const LATEST = 30;

function Handovers({ onBack }: { onBack: () => void }) {
  const [range, setRange] = useState<Range>('7');
  const { from, to } = datesOf(range);
  const q = useApi(['handovers', from, to], () => api.handovers(from, to));
  const d: any = q.data;
  const list: any[] = [...(d?.handovers || [])].sort((a, b) => String(b.settled_at).localeCompare(String(a.settled_at)));
  const rates: any[] = [...(d?.rates || [])]
    .filter((r) => Number(r.given || 0) + Number(r.received || 0) > 0)
    .sort((a, b) => Number(b.given || 0) + Number(b.received || 0) - Number(a.given || 0) - Number(a.received || 0));
  const value = list.reduce((t, h) => t + Number(h.amount_ugx || 0), 0);
  const word = wordOf(range);
  const when = (iso: string) => {
    const dt = new Date(iso);
    return dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'Africa/Kampala' });
  };

  return (
    <>
      <DetailHeader title="Handovers" sub={d ? `${list.length} ${word}` : undefined} onBack={onBack} />
      <RangeChips value={range} onChange={setRange} />
      <div className="mt-4 space-y-4">
        {q.error ? (
          <Failed what="handovers" error={q.error} />
        ) : d && list.length === 0 ? (
          <AllClear title="No handovers" sub={`Every car was finished by the worker who started it ${word}`} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Tile small icon={<ArrowRightLeft className="size-4" />} tone="primary" label="Handovers" value={String(list.length)} sub={word} />
              <Tile small icon={<Banknote className="size-4" />} tone="info" label="Value" value={compact(value)} sub="UGX paid on them" />
            </div>
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
              <div>
                <Section title="By worker" right={rates.length > TOP_WORKERS ? <Pill tone="neutral" label={`Top ${TOP_WORKERS} of ${rates.length}`} /> : undefined} />
                <SoftCard flush>
                  {rates.slice(0, TOP_WORKERS).map((r, i, shown) => (
                    <Row
                      key={r.full_name}
                      leading={<Avatar name={r.full_name} size={40} />}
                      title={r.full_name}
                      sub={`Handed over ${Number(r.given || 0)} · took over ${Number(r.received || 0)}`}
                      last={i === shown.length - 1}
                    />
                  ))}
                </SoftCard>
              </div>
              <div>
                <Section title="Latest handovers" right={list.length > LATEST ? <Pill tone="neutral" label={`${LATEST} of ${list.length}`} /> : undefined} />
                <SoftCard flush className={LONG_LIST}>
                  {list.slice(0, LATEST).map((h, i, shown) => (
                    <Row
                      key={h.id || i}
                      leading={<IconChip icon={<ArrowRightLeft className="size-4" />} tone="primary" />}
                      title={`${h.starter_name} → ${h.settler_name}`}
                      sub={`${HANDOVER_REASON[h.handover_reason] || reasonText(h.handover_reason) || 'No reason given'}\n${h.job_no} · ${when(h.settled_at)}`}
                      trailing={<span className="text-[15px] font-bold tabular-nums text-ink-900">{compact(Number(h.amount_ugx || 0))}</span>}
                      last={i === shown.length - 1}
                    />
                  ))}
                </SoftCard>
              </div>
            </div>
            <p className="text-center text-[12px] font-medium text-ink-500">One worker started the car, another finished it and took the payment.</p>
          </>
        )}
      </div>
      <WideTable
        title="Every handover"
        filename={fileOf('handovers', range)}
        rows={list}
        rowKey={(r: any, i) => r.id || String(i)}
        columns={[
          textCol('job', 'Job', (r: any) => r.job_no, true),
          textCol('when', 'Paid', (r: any) => String(r.settled_at || '').slice(0, 16).replace('T', ' ')),
          textCol('starter', 'Started by', (r: any) => r.starter_name),
          textCol('settler', 'Finished by', (r: any) => r.settler_name),
          textCol('reason', 'Reason', (r: any) => HANDOVER_REASON[r.handover_reason] || reasonText(r.handover_reason)),
          numCol('amount', 'Amount', (r: any) => r.amount_ugx),
        ]}
      />
    </>
  );
}

/* ─── Loyalty ─────────────────────────────────────────────────────────── */

function Loyalty({ onBack }: { onBack: () => void }) {
  const [range, setRange] = useState<Range>('30');
  const { from, to } = datesOf(range);
  const q = useApi(['loyalty', from, to], () => api.loyalty(from, to));
  const d: any = q.data;
  const s: any = d?.stats || {};
  const near: any[] = [...(d?.near_reward || [])].sort(
    (a, b) => Number(a.washes_required || 0) - Number(a.wash_count || 0) - (Number(b.washes_required || 0) - Number(b.wash_count || 0)),
  );
  const holders = Number(s.clients_with_credits || 0);

  return (
    <>
      <DetailHeader title="Loyalty" sub={`Free washes ${wordOf(range)}`} onBack={onBack} />
      <RangeChips value={range} onChange={setRange} />
      <div className="mt-4 space-y-4">
        {q.error ? (
          <Failed what="loyalty" error={q.error} />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Tile small icon={<Gift className="size-4" />} tone="primary" label="Earned" value={String(Number(s.credits_granted || 0))} sub="free washes" />
              <Tile small icon={<Check className="size-4" />} tone="success" label="Used" value={String(Number(s.credits_redeemed || 0))} sub={`UGX ${compact(Number(s.redemption_value_ugx || 0))} in value`} />
              <Tile small icon={<User className="size-4" />} tone="info" label="Waiting" value={String(Number(s.outstanding_credits || 0))} sub={`${holders} customer${holders === 1 ? '' : 's'}`} />
              <Tile
                small
                icon={<Banknote className="size-4" />}
                tone="warning"
                label="Owed"
                value={compact(Number(d?.unredeemed_liability_ugx || 0))}
                sub={`UGX, at ${compact(Number(d?.avg_wash_price_ugx || 0))} a wash`}
              />
            </div>
            <div>
              <Section title="Close to a free wash" />
              <SoftCard flush>
                {near.length ? (
                  near.map((c, i) => {
                    const need = Number(c.washes_required || 0);
                    const have = Number(c.wash_count || 0);
                    const credits = Number(c.free_wash_credits || 0);
                    return (
                      <Row
                        key={c.id || i}
                        leading={<Avatar name={c.full_name} size={40} />}
                        title={c.full_name || 'Customer'}
                        sub={`${have} of ${need} washes · ${Math.max(0, need - have)} to go`}
                        trailing={credits ? <Pill tone="ok" label={`${credits} free`} /> : undefined}
                        last={i === near.length - 1}
                      >
                        <ProgressBar fraction={need ? have / need : 0} className="mt-2" />
                      </Row>
                    );
                  })
                ) : (
                  <Row title="No one close yet" sub="Customers a wash or two from a free one show here" last />
                )}
              </SoftCard>
            </div>
          </>
        )}
      </div>
      <WideTable
        title="Customers close to a free wash"
        filename={fileOf('loyalty-near-reward', range)}
        rows={near}
        rowKey={(r: any, i) => r.id || String(i)}
        columns={[
          textCol('name', 'Customer', (r: any) => r.full_name, true),
          numCol('washes', 'Washes so far', (r: any) => r.wash_count),
          numCol('req', 'Needed for a free wash', (r: any) => r.washes_required),
          numCol('left', 'To go', (r: any) => Math.max(0, Number(r.washes_required) - Number(r.wash_count))),
          numCol('credits', 'Free washes waiting', (r: any) => r.free_wash_credits),
        ]}
      />
    </>
  );
}
