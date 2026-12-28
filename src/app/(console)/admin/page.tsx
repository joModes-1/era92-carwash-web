'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- report rows come untyped from the API, as on the other console pages */

import { useState } from 'react';
import { Banknote, Car, Check, Coins, Gift, Store } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { daysAgoKampala, todayKampala, ugx } from '@/lib/format';
import { useBranches } from '@/components/filters';
import {
  BarChart, BranchChip, BrandButton, IconChip, Met, Pill, PillTone, Row, Section, SoftCard, SplitBar, Tile,
  buildAlerts, compact, hourLabel, topOfEachKind,
} from '@/features/admin/homeKit';

/** The opening hours the by-hour chart spans; a wash outside them widens it. */
const OPEN_FROM = 7;
const OPEN_TO = 18;
/** How many alerts Home shows before "See all". */
const HOME_ALERTS = 3;

/** Kampala's clock now, "HH:MM" — today so far is compared with last week up to the same time. */
const kampalaNow = () =>
  new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Africa/Kampala' });

/**
 * The owner's Home — the phone app's org admin Home
 * (mobile/src/screens/orgadmin/DashboardScreen.tsx), section for section:
 * branch chip, today's four tinted tiles, Needs attention, Payments today,
 * Washes by hour and Branches. On a laptop the sections sit in two columns;
 * nothing else differs.
 */
export default function AdminOverview() {
  const [branch, setBranch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const today = todayKampala();
  const weekAgo = daysAgoKampala(7);
  const b = branch || undefined;

  const day = useApi(['daily', today, branch], () => api.daily(today, b), { poll: 60_000 });
  const lastWeek = useApi(['daily-lastweek', weekAgo, branch], () => api.daily(weekAgo, b, kampalaNow()));
  const wallets = useApi(['wallets', branch], () => api.listWallets(b), { poll: 60_000 });
  const stale = useApi(['stale'], api.stale, { poll: 60_000 });
  const exceptions = useApi(['exceptions', weekAgo, today], () => api.exceptions(weekAgo, today));
  const variance = useApi(['cash-variance', weekAgo, today], () => api.cashVariance(weekAgo, today));
  const branchReport = useApi(['report-branches', today, today], () => api.branches(today, today), { poll: 60_000 });
  const branchList = useBranches();

  const branches = ((branchList.data || []) as any[])
    .filter((x) => x.status !== 'inactive')
    .map((x) => ({ id: x.id, name: x.name }));
  const branchName = branches.find((x) => x.id === branch)?.name || null;
  const inBranch = (name?: string) => !branchName || name === branchName;

  // ── Today's four figures ──
  const sum: any = day.data?.summary || {};
  const washes = Number(sum.settled_washes || 0);
  const before = Number(lastWeek.data?.summary?.settled_washes || 0);
  const delta = before > 0 ? Math.round(((washes - before) / before) * 100) : null;
  const lastWeekday = new Date(`${weekAgo}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'Africa/Kampala' });
  const deltaText =
    delta === null ? `Nothing last ${lastWeekday} by now`
      : delta === 0 ? `Same as last ${lastWeekday}`
      : `${Math.abs(delta)}% ${delta > 0 ? 'above' : 'below'} last ${lastWeekday}`;
  const gross = Number(sum.gross_ugx || 0);
  const holders = ((wallets.data?.staff || []) as any[]).filter((w) => Number(w.owes_ugx || 0) > 0);
  const held = holders.reduce((t, w) => t + Number(w.owes_ugx || 0), 0);

  // ── What needs a decision ──
  const alerts = buildAlerts(
    { stale: stale.data, wallets: wallets.data, variance: variance.data, exceptions: (exceptions.data || []) as any[] },
    inBranch,
  );
  const attention = showAll ? alerts : topOfEachKind(alerts).slice(0, HOME_ALERTS);
  const hiddenCount = alerts.length - topOfEachKind(alerts).slice(0, HOME_ALERTS).length;
  const stuck = alerts.filter((a) => a.kind === 'stuck');

  // ── How the money came in ──
  const cashIn = Number(sum.cash_ugx || 0);
  const mobileIn = Number(sum.mobile_money_ugx || 0);
  const otherIn = Math.max(0, gross - cashIn - mobileIn);

  // ── The day by hour ──
  const byHour = new Map<number, number>(((day.data?.by_hour || []) as any[]).map((h) => [Number(h.hour), Number(h.settled || 0)]));
  const hours = [...byHour.keys()];
  const from = Math.min(OPEN_FROM, ...hours);
  const to = Math.max(OPEN_TO, ...hours);
  const hourList = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const hourValues = hourList.map((h) => byHour.get(h) || 0);
  const peak = Math.max(...hourValues, 0);
  const peakHour = hourList[hourValues.indexOf(peak)];

  // ── Branches ──
  const branchRows = ((branchReport.data || []) as any[]).filter((r) => inBranch(r.branch_name)).map((r) => {
    const stuckHere = stuck.filter((a) => a.branch === r.branch_name).length;
    const n = Number(r.washes || 0);
    let pill: { tone: PillTone; label: string } = n > 0 ? { tone: 'ok', label: 'Clear' } : { tone: 'neutral', label: 'Quiet' };
    if (stuckHere) pill = { tone: 'bad', label: `${stuckHere} stuck` };
    else if (Number(r.total_variance || 0) < 0) pill = { tone: 'warn', label: 'Variance' };
    else if (Number(r.disputes || 0) > 0) pill = { tone: 'info', label: `${r.disputes} dispute${Number(r.disputes) > 1 ? 's' : ''}` };
    return { key: r.branch_id, id: r.branch_id, name: r.branch_name, sub: `${n} wash${n === 1 ? '' : 'es'} · ${compact(Number(r.gross_ugx || 0))}`, pill };
  });

  const todayLong = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Africa/Kampala' });

  return (
    <div className="mx-auto max-w-[1100px]">
      <p className="text-[13px] font-medium text-ink-500">{todayLong}</p>
      <div className="mt-3">
        <BranchChip value={branch} onChange={setBranch} branches={branches} />
      </div>

      {/* Today's four figures */}
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile
          icon={<Car className="size-4" />}
          tone="primary"
          label="Washes"
          value={String(washes)}
          sub={deltaText}
          subClass={delta ? (delta > 0 ? 'text-tint-success-text' : 'text-tint-error-text') : undefined}
        />
        <Tile icon={<Coins className="size-4" />} tone="info" label="Revenue" value={compact(gross)} sub="UGX today" />
        <Tile
          icon={<Banknote className="size-4" />}
          tone="warning"
          label="Cash out"
          value={compact(held)}
          sub={holders.length ? `${holders.length} staff holding` : 'All handed in'}
          href="/admin/cash/"
        />
        <Tile
          icon={<Gift className="size-4" />}
          tone="success"
          label="Free washes"
          value={String(Number(sum.redemption_count || 0))}
          sub={`UGX ${compact(Number(sum.redemption_value_ugx || 0))} in rewards`}
        />
      </div>

      {/* Phone order is the app's: Needs attention, Payments today, Washes by hour, Branches.
          On a laptop the first two sit side by side, and Branches sits under Needs attention. */}
      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <div className="lg:col-start-1 lg:row-start-1">
          <Section
            title="Needs attention"
            right={alerts.length ? <Pill tone="bad" label={`${alerts.length} alert${alerts.length === 1 ? '' : 's'}`} /> : <Pill tone="ok" label="Clear" />}
          />
          <SoftCard flush>
            {attention.length === 0 ? (
              <Row
                leading={<IconChip icon={<Check className="size-4" />} tone="success" />}
                title="Nothing needs you right now"
                sub="No stuck cars, cash held too long or payments to check"
                last
              />
            ) : (
              attention.map((a, i) => {
                const more = showAll ? 0 : alerts.filter((x) => x.kind === a.kind).length - 1;
                return (
                  <Row
                    key={a.key}
                    leading={<Pill tone={a.tone} label={a.pill} />}
                    title={a.title}
                    sub={more > 0 ? `${a.sub} · ${more} more` : a.sub}
                    href={a.href}
                    chevron
                    last={i === attention.length - 1}
                  />
                );
              })
            )}
          </SoftCard>
          {hiddenCount > 0 ? (
            <BrandButton onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Show fewer' : `See all ${alerts.length} alerts`}
            </BrandButton>
          ) : null}
        </div>

        <div className="lg:col-start-2 lg:row-start-1">
          <Section title="Payments today" />
          <SoftCard>
            <div className="flex items-baseline justify-between gap-2">
              <span className="mt-0.5 text-[30px] font-extrabold leading-9 tabular-nums text-ink-900">{ugx(gross).replace(/^UGX\s*/, '')}</span>
              <span className="text-[12px] font-medium text-ink-500">UGX total</span>
            </div>
            <SplitBar
              parts={[
                { value: cashIn, color: '#E8590C' },
                { value: mobileIn, color: '#3B5BDB' },
                { value: otherIn, color: '#AC00FF' },
              ]}
            />
            <div className="flex gap-2.5">
              <Met tone="warning" label="Cash" value={compact(cashIn)} />
              <Met tone="info" label="Mobile money" value={compact(mobileIn)} />
            </div>
            <p className="mt-3 text-[12px] font-medium text-ink-500">Mobile money is settled automatically.</p>
          </SoftCard>
        </div>

        <div className="lg:col-start-2 lg:row-start-2">
          <Section title="Washes by hour" />
          <SoftCard>
            <BarChart values={hourValues} labels={hourList.map(hourLabel)} height={96} />
            <p className="mt-3.5 text-center text-[13px] font-medium text-ink-500">
              {peak > 0 ? `Busiest at ${hourLabel(peakHour)} with ${peak} wash${peak === 1 ? '' : 'es'}` : 'No washes yet today'}
            </p>
          </SoftCard>
        </div>

        {branchRows.length > 0 ? (
          <div className="lg:col-start-1 lg:row-start-2">
            <Section title="Branches" />
            <SoftCard flush>
              {branchRows.map((r, i) => (
                <Row
                  key={r.key}
                  leading={<IconChip icon={<Store className="size-4" />} tone="primary" />}
                  title={r.name}
                  sub={r.sub}
                  trailing={<Pill tone={r.pill.tone} label={r.pill.label} />}
                  href={`/admin/branches/?id=${r.id}`}
                  last={i === branchRows.length - 1}
                />
              ))}
            </SoftCard>
          </div>
        ) : null}
      </div>
    </div>
  );
}
