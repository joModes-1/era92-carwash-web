'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- report rows come untyped from the API, as on the other console pages */

import { useState } from 'react';
import { Banknote, Clock, History, Phone, Store } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { daysAgoKampala, todayKampala } from '@/lib/format';
import { useBranches } from '@/components/filters';
import { Avatar, PageHeader } from '@/components/ui';
import { CloseShiftDialog, LedgerPanel, ReceiveDialog } from '@/features/ops/Cash';
import {
  BRAND, BranchChip, IconChip, Met, Pill, ProgressBar, Row, Section, Seg, SmallButton, SoftCard,
  clock, compact, minutesSince, sinceText, weekday,
} from './homeKit';

type Tab = 'unhanded' | 'handed' | 'variances';

/** 70000 → "70,000": the app's plain money figure, with "UGX" written beside it where needed. */
const money = (n: any) => Math.round(Number(n || 0)).toLocaleString('en-US');

/**
 * The owner's Cash page — the phone app's org admin Cash
 * (mobile/src/screens/orgadmin/CashScreen.tsx): branch chip, the cash held
 * card, then Unhanded / Handed in / Variances. At phone width that is all
 * there is, exactly as in the app.
 *
 * Wider screens (lg and up) add, by CSS only: the branch chip beside the
 * title, a right-hand column with cash held per branch and today's shifts
 * (with Close shift), the summary card laid out across, and holder cards two
 * to a row. Clicking a person's name opens their wallet history.
 */
export function OwnerCash() {
  const [tab, setTab] = useState<Tab>('unhanded');
  const [branch, setBranch] = useState('');
  const [collect, setCollect] = useState<any>(null);
  const [historyOf, setHistoryOf] = useState<any>(null);
  const [closing, setClosing] = useState<any>(null);
  const today = todayKampala();
  const weekAgo = daysAgoKampala(7);
  const b = branch || undefined;

  const wallets = useApi(['wallets', branch], () => api.listWallets(b), { poll: 60_000 });
  const variance = useApi(['cash-variance', weekAgo, today], () => api.cashVariance(weekAgo, today));
  const shifts = useApi(['shifts', today, branch], () => api.listShifts({ from: today, to: today, branch_id: b }), { poll: 60_000 });
  const staff = useApi(['staff'], api.listStaff);
  const branchList = useBranches();

  const branches = ((branchList.data || []) as any[])
    .filter((x) => x.status !== 'inactive')
    .map((x) => ({ id: x.id, name: x.name }));
  const branchName = branches.find((x) => x.id === branch)?.name || null;

  const people: any[] = (wallets.data as any)?.staff || [];
  const owing = people.filter((w) => Number(w.owes_ugx || 0) > 0).sort((a, b) => Number(b.owes_ugx) - Number(a.owes_ugx));
  const held = owing.reduce((t, w) => t + Number(w.owes_ugx || 0), 0);
  const heldBranches = new Set(owing.map((w) => w.branch_id)).size;
  const handedToday = people.reduce((t, w) => t + Number(w.handed_in_today_ugx || 0), 0);
  const handed = people
    .filter((w) => Number(w.handed_in_today_ugx || 0) > 0)
    .sort((a, b) => String(b.last_handover_at).localeCompare(String(a.last_handover_at)));
  const variances: any[] = (((variance.data as any)?.shifts || []) as any[])
    .filter((s) => s.variance_ugx !== null && (!branchName || s.branch_name === branchName))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const phoneOf = (id: string) => ((staff.data || []) as any[]).find((s) => s.id === id)?.phone || null;
  const total = handedToday + held;

  // Wide screens: cash held per branch, largest first.
  const perBranch = [...owing.reduce((m, w) => {
    const k = w.branch_name || 'No branch';
    const e = m.get(k) || { name: k, amount: 0, people: 0 };
    e.amount += Number(w.owes_ugx || 0);
    e.people += 1;
    return m.set(k, e);
  }, new Map<string, { name: string; amount: number; people: number }>()).values()].sort((a, b) => b.amount - a.amount);
  const topBranch = perBranch[0]?.amount || 1;

  // Wide screens: today's shifts that still need something — asking to close first, then open.
  const liveShifts = ((shifts.data || []) as any[])
    .filter((s) => s.status === 'open' || s.status === 'pending_close')
    .sort((a, b) => (a.status === 'pending_close' ? 0 : 1) - (b.status === 'pending_close' ? 0 : 1));
  const asking = liveShifts.filter((s) => s.status === 'pending_close').length;

  const chip = <BranchChip value={branch} onChange={setBranch} branches={branches} />;

  return (
    <div className="mx-auto max-w-[1100px] 2xl:max-w-[1400px]">
      <PageHeader
        title="Cash"
        sub={branchName ? `${branchName} · cash payments only` : 'Cash payments only'}
        actions={<div className="hidden lg:block">{chip}</div>}
      />
      {/* Phone: the chip under the title, as in the app. */}
      <div className="lg:hidden">{chip}</div>

      <div className="mt-4 grid grid-cols-1 items-start gap-6 lg:mt-0 lg:grid-cols-[minmax(0,1fr)_320px] 2xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* ── The app's page ── */}
        <div className="min-w-0">
          {/* Today's cash at a glance: what staff still hold, and how much has come in. */}
          <SoftCard>
            <div className="xl:flex xl:items-stretch xl:gap-6">
              <div className="min-w-0 xl:flex-1">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-[13px] bg-tint-warning text-tint-warning-fg">
                    <Banknote className="size-[17px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[16px] font-bold text-ink-900">Cash held by staff</div>
                    <div className="truncate text-[12px] font-medium leading-4 text-ink-500">
                      {owing.length
                        ? `${owing.length} ${owing.length === 1 ? 'person' : 'people'} across ${heldBranches} branch${heldBranches === 1 ? '' : 'es'}`
                        : 'Everyone has handed in'}
                    </div>
                  </div>
                  <Pill tone={held > 0 ? 'warn' : 'ok'} label={held > 0 ? 'To collect' : 'All in'} />
                </div>
                <div className="mt-3.5 truncate text-[30px] font-extrabold leading-9 tabular-nums text-ink-900">UGX {money(held)}</div>
                <ProgressBar fraction={total > 0 ? handedToday / total : 1} className="mt-3" />
                <div className="mt-1.5 text-[12px] font-medium text-ink-500">
                  {total > 0 ? `${Math.round((handedToday / total) * 100)}% of today's cash handed in` : 'No cash taken yet today'}
                </div>
              </div>
              <div className="mt-3 flex gap-2.5 xl:mt-0 xl:w-[220px] xl:flex-col">
                <Met tone="warning" label="Still held" value={compact(held)} />
                <Met tone="success" label="Handed in today" value={compact(handedToday)} />
              </div>
            </div>
          </SoftCard>

          <div className="mt-5">
            <Seg
              value={tab}
              onChange={setTab}
              options={[
                { value: 'unhanded', label: 'Unhanded' },
                { value: 'handed', label: 'Handed in' },
                { value: 'variances', label: 'Variances' },
              ]}
            />
          </div>

          <div className="mt-4">
            {tab === 'unhanded' ? (
              owing.length ? (
                <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                  {owing.map((w) => {
                    const phone = phoneOf(w.staff_id);
                    const days = w.last_handover_at ? Math.floor(minutesSince(w.last_handover_at) / 1440) : null;
                    return (
                      <SoftCard key={w.staff_id}>
                        <div className="flex items-center gap-3">
                          <Avatar name={w.full_name} size={40} />
                          <button
                            type="button"
                            onClick={() => setHistoryOf(w)}
                            title="See wallet history"
                            className="min-w-0 flex-1 text-left"
                          >
                            <span className="block truncate text-[16px] font-bold text-ink-900 lg:hover:text-soft-text">{w.full_name}</span>
                            <span className="block truncate text-[12px] font-medium leading-4 text-ink-500">
                              {w.branch_name} · {sinceText(w.last_handover_at)}
                            </span>
                          </button>
                          <span className="text-[15px] font-bold tabular-nums text-ink-900">{money(w.owes_ugx)}</span>
                        </div>
                        <div className="my-3 h-px bg-line-soft" />
                        <div className="mb-2.5 flex items-center justify-between gap-2 text-[12px] font-medium leading-4 text-ink-500">
                          <span>
                            {days === null
                              ? 'Has never handed in cash'
                              : days === 0
                                ? `Last handed in today at ${clock(w.last_handover_at)}`
                                : `${days} day${days === 1 ? '' : 's'} since last handover`}
                          </span>
                          {/* Wide screens: the wallet history, one click away. */}
                          <button
                            type="button"
                            onClick={() => setHistoryOf(w)}
                            className="hidden items-center gap-1 font-semibold text-soft-text hover:underline lg:inline-flex"
                          >
                            <History className="size-3.5" /> History
                          </button>
                        </div>
                        <div className="flex gap-2.5">
                          {phone ? (
                            <SmallButton href={`tel:${phone}`} icon={<Phone className="size-[13px]" />}>Call</SmallButton>
                          ) : null}
                          <SmallButton primary onClick={() => setCollect(w)}>Confirm received</SmallButton>
                        </div>
                      </SoftCard>
                    );
                  })}
                </div>
              ) : (
                <SoftCard flush>
                  <Row leading={<Pill tone="ok" label="Clear" />} title="No cash outstanding" sub="Every worker has handed in what they collected" last />
                </SoftCard>
              )
            ) : null}

            {tab === 'handed' ? (
              <>
                <Section title="Handed in today" />
                <SoftCard flush>
                  {handed.length ? (
                    handed.map((w, i) => (
                      <Row
                        key={w.staff_id}
                        leading={<Avatar name={w.full_name} size={40} />}
                        title={w.full_name}
                        sub={`${w.branch_name} · ${clock(w.last_handover_at)}`}
                        trailing={<span className="text-[15px] font-bold tabular-nums text-ink-900">{money(w.handed_in_today_ugx)}</span>}
                        last={i === handed.length - 1}
                      />
                    ))
                  ) : (
                    <Row title="Nothing handed in yet today" sub="Confirmed handovers appear here" last />
                  )}
                </SoftCard>
              </>
            ) : null}

            {tab === 'variances' ? (
              <>
                <Section title="Variances this week" />
                <SoftCard flush>
                  {variances.length ? (
                    variances.map((s, i) => {
                      const v = Number(s.variance_ugx || 0);
                      return (
                        <Row
                          key={s.id || i}
                          title={`${s.branch_name} · ${weekday(String(s.date).slice(0, 10))}`}
                          sub={`Expected ${money(s.expected_cash_ugx)} · counted ${money(s.counted_cash_ugx)} · ${s.worker_name}`}
                          trailing={<Pill tone={v < 0 ? 'bad' : v > 0 ? 'warn' : 'ok'} label={`${v > 0 ? '+' : ''}${money(v)}`} />}
                          last={i === variances.length - 1}
                        />
                      );
                    })
                  ) : (
                    <Row title="No counted handovers this week" sub="A variance shows when counted cash differs from what was expected" last />
                  )}
                </SoftCard>
              </>
            ) : null}
          </div>
        </div>

        {/* ── Wide screens only: the extra column ── */}
        <aside className="hidden min-w-0 space-y-6 lg:block">
          <div>
            <Section title="Held by branch" />
            <SoftCard>
              {perBranch.length ? (
                <div className="space-y-3.5">
                  {perBranch.map((x) => (
                    <div key={x.name}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[14px] font-semibold text-ink-900">{x.name}</span>
                        <span className="shrink-0 text-[14px] font-bold tabular-nums text-ink-900">{compact(x.amount)}</span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-[4px] bg-soft-track">
                        <div className="h-full rounded-[4px]" style={{ width: `${(x.amount / topBranch) * 100}%`, backgroundImage: BRAND }} />
                      </div>
                      <div className="mt-1 text-[12px] font-medium text-ink-500">
                        {x.people} {x.people === 1 ? 'person' : 'people'} holding
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-3">
                  <IconChip icon={<Store className="size-4" />} tone="success" />
                  <span className="text-[13px] font-medium text-ink-500">No branch is holding cash.</span>
                </div>
              )}
            </SoftCard>
          </div>

          <div>
            <Section
              title="Today's shifts"
              right={asking ? <Pill tone="warn" label={`${asking} asking to close`} /> : undefined}
            />
            <SoftCard flush>
              {liveShifts.length ? (
                liveShifts.map((s, i) => (
                  <Row
                    key={s.id}
                    leading={<Avatar name={s.worker_name} size={36} />}
                    title={s.worker_name}
                    sub={`${s.branch_name} · expects ${compact(Number(s.live_expected_cash_ugx || 0))}`}
                    trailing={
                      s.status === 'pending_close' ? (
                        <button
                          type="button"
                          onClick={() => setClosing(s)}
                          className="h-8 shrink-0 rounded-2xl px-3 text-[12px] font-bold text-white hover:brightness-110"
                          style={{ backgroundImage: BRAND }}
                        >
                          Close shift
                        </button>
                      ) : (
                        <Pill tone="ok" label="On shift" />
                      )
                    }
                    last={i === liveShifts.length - 1}
                  />
                ))
              ) : (
                <Row
                  leading={<IconChip icon={<Clock className="size-4" />} tone="neutral" />}
                  title="No shifts open"
                  sub="Open shifts and shifts asking to close show here"
                  last
                />
              )}
            </SoftCard>
          </div>
        </aside>
      </div>

      {collect && <ReceiveDialog person={collect} onClose={() => setCollect(null)} />}
      {closing && <CloseShiftDialog shift={closing} onClose={() => setClosing(null)} />}
      <LedgerPanel person={historyOf} onClose={() => setHistoryOf(null)} onCollect={(p) => setCollect(p)} />
    </div>
  );
}
