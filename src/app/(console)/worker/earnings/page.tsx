'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { Fragment, useState } from 'react';
import {
  ArrowLeftRight, ArrowUp, Banknote, Check, CheckCircle2, Circle, Coins, Eye, EyeOff, HandCoins, Receipt, SlidersHorizontal,
  Smartphone, Undo2, Wallet, Wrench,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { num, shortDate } from '@/lib/format';
import { Bars } from '@/components/charts';
import { ErrorState, PageHeader, Skeleton, cx } from '@/components/ui';
import { CoverCashSheet, WithdrawSheet } from '@/features/worker/WalletSheets';

/**
 * My Account — a copy of the phone app's (mobile/src/screens/worker/AccountScreen.tsx).
 *
 * One balance on the server, shown as the two things it is made of:
 *   Your account     commission from mobile money, points and free washes —
 *                    theirs to withdraw;
 *   Cash to hand in  cash from cash washes less the commission kept out of
 *                    it; it clears when a manager confirms receiving it.
 * Then commission by period (online and cash, never one mixed number), and
 * every movement as a feed of messages grouped by day. An eye hides the amounts.
 *
 * At phone width it is the app. Wider screens (lg and up) add, by CSS only:
 * two columns, the activity in its own scroll, and a cars-per-day chart.
 */

const ugx = (n: any) => Math.round(Number(n || 0)).toLocaleString('en-US');
const SWEEP = 'linear-gradient(99.29deg, #AC00FF 3.92%, #283B8F 77.06%)';
const CARD = 'border border-line-soft bg-card';

/** "Today", "Yesterday", else "Mon, Oct 20". */
function dayLabel(iso?: string) {
  const d = iso ? new Date(iso) : new Date();
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}
const timeLabel = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : '');

function SectionHeader({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <h2 className="text-[18px] font-bold text-ink-900">{title}</h2>
      {right}
    </div>
  );
}

export default function WorkerAccount() {
  const qc = useQueryClient();
  const wallet = useApi(['worker', 'wallet'], api.myWallet);
  const earnings = useApi(['worker', 'earnings'], api.myEarnings);
  const [hidden, setHidden] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [covering, setCovering] = useState(false);
  const w: any = wallet.data;
  const reload = () => qc.invalidateQueries({ queryKey: ['worker'] });

  return (
    <div className="mx-auto max-w-[480px] lg:max-w-[1100px] 2xl:max-w-[1300px]">
      <PageHeader title="My Account" sub="What you've earned and what you owe" />
      {wallet.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-[230px] rounded-[20px]" />
          <Skeleton className="h-[170px] rounded-[18px]" />
        </div>
      ) : wallet.error ? (
        <ErrorState error={wallet.error} onRetry={wallet.refetch} />
      ) : w ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start lg:gap-8">
          <div className="space-y-5">
            <WalletSection w={w} hidden={hidden} onToggleHidden={() => setHidden((h) => !h)} onWithdraw={() => setWithdrawing(true)} onCover={() => setCovering(true)} />
            <CommissionSection c={w.commission} hidden={hidden} />

            {/* Wide screens only: the days washed in the last two weeks (left out when there are none). */}
            <div className={cx('hidden', (((earnings.data as any)?.daily || []) as any[]).some((d) => num(d.washes) > 0) && 'lg:block')}>
              <SectionHeader title="Cars per day" />
              <div className={cx(CARD, 'rounded-[18px] px-2 pb-3 pt-4')}>
                {earnings.isLoading ? (
                  <Skeleton className="mx-2 h-[200px]" />
                ) : (
                  <Bars
                    height={200}
                    data={(((earnings.data as any)?.daily || []) as any[]).map((d) => ({ day: shortDate(String(d.day).slice(0, 10) + 'T12:00:00Z'), washes: num(d.washes) }))}
                    x="day"
                    y="washes"
                    name="Cars"
                  />
                )}
              </div>
            </div>
          </div>

          <Activity ledger={w.ledger || []} />
        </div>
      ) : null}

      <WithdrawSheet open={withdrawing} wallet={w} onClose={() => setWithdrawing(false)} onChanged={reload} />
      <CoverCashSheet open={covering} wallet={w} onClose={() => setCovering(false)} onChanged={reload} />
    </div>
  );
}

/* ─── Your money ──────────────────────────────────────────────────────── */

/** The Withdraw button and, under it, the one reason it can't be used (if any). */
function WithdrawAction({ w, hidden, onClick }: { w: any; hidden: boolean; onClick: () => void }) {
  const o = w.withdraw;
  if (!o) return null;
  const need = Number(o.min_ugx || 0) + Number(o.fee_ugx || 0);
  const enough = Number(o.max_ugx || 0) >= Number(o.min_ugx || 0);
  const why =
    o.closed_because === 'not_set_up'
      ? "Withdrawals aren't open yet."
      : o.closed_because === 'switched_off'
        ? 'Withdrawals are switched off right now.'
        : o.closed_because === 'no_phone'
          ? 'Add a phone number to your account to withdraw.'
          : o.closed_because === 'cash_held'
            ? `You're holding UGX ${hidden ? '••••' : ugx(o.cash_held_ugx)} in cash, over the UGX ${hidden ? '••••' : ugx(o.cash_limit_ugx)} limit. Hand it in, or cover it from your account, to withdraw.`
            : !enough
              ? `You need at least UGX ${ugx(need)} in your account to withdraw.`
              : '';
  const inFlight = Number(o.in_flight_ugx || 0);
  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={onClick}
        disabled={!o.open || !enough}
        className="flex h-[52px] w-full items-center justify-center gap-2 rounded-[26px] text-[16px] font-bold text-white shadow-btn transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100"
        style={{ backgroundImage: SWEEP }}
      >
        <ArrowUp className="size-[18px]" /> Withdraw
      </button>
      {why ? <p className="mt-2 text-center text-[12px] text-ink-400">{why}</p> : null}
      {inFlight > 0 ? <p className="mt-2 text-center text-[12px] text-ink-400">UGX {hidden ? '••••' : ugx(inFlight)} is on its way to your phone.</p> : null}
    </div>
  );
}

function WalletSection({ w, hidden, onToggleHidden, onWithdraw, onCover }: { w: any; hidden: boolean; onToggleHidden: () => void; onWithdraw: () => void; onCover: () => void }) {
  const account = Number(w.account_ugx ?? w.balance_ugx ?? 0);
  const owes = Number(w.owes_ugx || 0);
  const canCover = Number(w.cover_max_ugx || 0) > 0;
  const lastHandover = (w.ledger || []).find((r: any) => r.kind === 'cash_handover');
  const day = lastHandover ? dayLabel(lastHandover.created_at) : '';
  const handedDay = day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : day;
  const show = (n: number) => (hidden ? '••••••' : ugx(n));

  return (
    <div>
      <SectionHeader
        title="Your money"
        right={
          <button
            type="button"
            onClick={onToggleHidden}
            aria-label={hidden ? 'Show amounts' : 'Hide amounts'}
            className="flex size-9 items-center justify-center rounded-full text-ink-400 transition hover:bg-ink-50 hover:text-ink-700"
          >
            {hidden ? <EyeOff className="size-[17px]" /> : <Eye className="size-[17px]" />}
          </button>
        }
      />
      <div className={cx(CARD, 'rounded-[20px] p-4')}>
        <div className="flex items-center gap-3">
          <span className="flex size-[42px] shrink-0 items-center justify-center rounded-full bg-violet-50 text-violet-500">
            <Wallet className="size-[19px]" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-semibold text-ink-900">Your account</div>
            <div className="mt-0.5 text-[12px] text-ink-400">{account < 0 ? 'Below zero' : 'Commission paid to you'}</div>
          </div>
          <span className="tnum text-[20px] font-bold leading-[26px] text-ink-900">
            <span className="text-[13px] font-semibold">UGX </span>
            {account < 0 && !hidden ? '−' : ''}
            {show(Math.abs(account))}
          </span>
        </div>

        <WithdrawAction w={w} hidden={hidden} onClick={onWithdraw} />

        <div className="mt-4 flex items-center gap-3 border-t border-line-soft pt-4">
          <span className={cx('flex size-[42px] shrink-0 items-center justify-center rounded-full', owes > 0 ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success')}>
            {owes > 0 ? <HandCoins className="size-[19px]" /> : <Check className="size-[19px]" />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-semibold text-ink-900">Cash to hand in</div>
            <div className="mt-0.5 text-[12px] text-ink-400">{owes > 0 ? 'Give it to your manager' : 'All handed in'}</div>
          </div>
          <span className={cx('tnum text-[20px] font-bold leading-[26px]', owes === 0 ? 'text-ink-400' : 'text-warning-text')}>
            <span className="text-[13px] font-semibold">UGX </span>
            {show(owes)}
          </span>
        </div>
        {owes > 0 && canCover ? (
          <button type="button" onClick={onCover} className="mt-4 flex items-center gap-2 py-1 text-[14px] font-bold text-violet-500 hover:underline">
            <ArrowLeftRight className="size-[13px]" /> Cover it from my account
          </button>
        ) : null}
        {lastHandover ? (
          <p className="mt-4 border-t border-line-soft pt-4 text-[12px] text-ink-400">
            Last handed in {handedDay} · {timeLabel(lastHandover.created_at)}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/* ─── Commission earned ───────────────────────────────────────────────── */

type Period = 'today' | 'week' | 'month';
const PERIODS: { value: Period; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
];

/** Commission split by where it went: online (into the account) and cash (kept from the notes). */
function CommissionSection({ c, hidden }: { c: any; hidden: boolean }) {
  const [period, setPeriod] = useState<Period>('today');
  const p = c?.[period] || {};
  const online = Number(p.account_ugx || 0);
  const cash = Number(p.cash_ugx || 0);
  const show = (n: number) => (hidden ? '••••' : ugx(n));

  return (
    <div>
      <SectionHeader title="Commission earned" />
      {/* The app's segmented control: a grey track, the chosen one white. */}
      <div role="tablist" className="flex gap-1 rounded-xl bg-ink-50 p-1">
        {PERIODS.map((o) => (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={period === o.value}
            onClick={() => setPeriod(o.value)}
            className={cx(
              'min-h-[38px] flex-1 rounded-lg text-[14px] font-bold transition',
              period === o.value ? 'bg-card text-ink-900 shadow-[0_1px_2px_rgba(27,18,51,0.08)]' : 'text-ink-500 hover:text-ink-800',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      <div className="mt-3 flex gap-3">
        <SplitTile icon={<Smartphone className="size-[17px]" />} iconCls="bg-violet-50 text-violet-500" label="Online" value={show(online)} note="Into your account" />
        <SplitTile icon={<Banknote className="size-[17px]" />} iconCls="bg-warning-soft text-warning" label="Cash" value={show(cash)} note="Kept from cash" />
      </div>
      <p className="mt-2 text-right text-[14px] text-ink-500">
        Total <b className="tnum font-bold text-ink-900">UGX {show(online + cash)}</b>
      </p>
    </div>
  );
}

function SplitTile({ icon, iconCls, label, value, note }: { icon: React.ReactNode; iconCls: string; label: string; value: string; note: string }) {
  return (
    <div className={cx(CARD, 'flex-1 rounded-[18px] p-3')}>
      <span className={cx('flex size-8 items-center justify-center rounded-full', iconCls)}>{icon}</span>
      <div className="mt-2 text-[14px] font-semibold text-ink-600">{label}</div>
      <div className="tnum mt-0.5 text-[20px] font-bold leading-[26px] text-ink-900">{value}</div>
      <div className="mt-0.5 text-[12px] text-ink-400">{note}</div>
    </div>
  );
}

/* ─── Activity ────────────────────────────────────────────────────────── */

type Tone = 'success' | 'warning' | 'info' | 'error' | 'neutral' | 'accent';
const TONE: Record<Tone, string> = {
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  info: 'bg-info-soft text-info',
  error: 'bg-error-soft text-error',
  neutral: 'bg-ink-50 text-ink-500',
  accent: 'bg-[#FFF2E6] text-brand-orange',
};

const KIND: Record<string, { title: string; icon: React.ReactNode; tone: Tone }> = {
  commission: { title: 'Commission earned', icon: <Coins className="size-[19px]" />, tone: 'success' },
  cash_collected: { title: 'Cash collected', icon: <HandCoins className="size-[19px]" />, tone: 'warning' },
  cash_handover: { title: 'Cash handed in', icon: <CheckCircle2 className="size-[19px]" />, tone: 'info' },
  cash_cover: { title: 'Cash covered', icon: <ArrowLeftRight className="size-[19px]" />, tone: 'info' },
  reversal: { title: 'Wash reversed', icon: <Undo2 className="size-[19px]" />, tone: 'error' },
  correction: { title: 'Price corrected', icon: <Wrench className="size-[19px]" />, tone: 'neutral' },
  withdrawal: { title: 'Withdrawal', icon: <ArrowUp className="size-[19px]" />, tone: 'accent' },
  withdrawal_fee: { title: 'Withdrawal fee', icon: <Receipt className="size-[19px]" />, tone: 'neutral' },
  withdrawal_reversal: { title: 'Withdrawal returned', icon: <Undo2 className="size-[19px]" />, tone: 'info' },
  adjust: { title: 'Wallet adjusted', icon: <SlidersHorizontal className="size-[19px]" />, tone: 'neutral' },
};

/** "car NTD-87 (Saloon, Full car wash)" — enough for the worker to know which car. */
function carLabel(r: any) {
  const what = [r.vehicle_class_name, r.service_name].filter(Boolean).join(', ');
  if (!r.job_no) return what ? `a car (${what})` : 'a car';
  // Non-breaking hyphen: "NTD-101" must not wrap as "NTD-" / "101".
  const job = String(r.job_no).replace(/-/g, '‑');
  return what ? `car ${job} (${what})` : `car ${job}`;
}

/** One wallet movement written the way a mobile-money message reads. */
function Message({ r }: { r: any }) {
  const amt = Number(r.amount_ugx || 0);
  const money = <b className={cx('tnum font-semibold', amt > 0 ? 'text-success-text' : 'text-ink-900')}>UGX {ugx(Math.abs(amt))}</b>;
  const moved = amt >= 0 ? 'added to' : 'taken off';
  // The server's default reasons only restate the title — leave them out.
  const why =
    r.reason && !/^(wash reversed|wash corrected|cash collected from client|cash received by manager)\.?$/i.test(r.reason) ? ` Reason: ${r.reason.replace(/\.$/, '')}.` : '';

  switch (r.kind) {
    case 'commission':
      return <>You earned {money} for washing {carLabel(r)}.</>;
    case 'cash_collected':
      return <>You collected {money} in cash for {carLabel(r)}.</>;
    case 'cash_handover':
      return (
        <>
          {r.created_by_name || 'Your manager'} confirmed receiving {money} in cash from you.{why}
        </>
      );
    case 'cash_cover':
      return (
        <>
          You covered <b className="tnum font-semibold text-ink-900">UGX {ugx(r.cover_ugx)}</b> of the cash you hold using your account.
        </>
      );
    case 'reversal':
      return (
        <>
          {carLabel(r).replace(/^c/, 'C')} was reversed, so {money} was {moved} your wallet.{why}
        </>
      );
    case 'correction':
      return (
        <>
          The price of {carLabel(r)} was corrected, so {money} was {moved} your wallet.{why}
        </>
      );
    case 'withdrawal':
      return (
        <>
          You withdrew {money}
          {r.withdrawal_phone_display ? ` to ${r.withdrawal_phone_display}` : ''}.{r.withdrawal_status === 'processing' ? " It's on its way." : ''}
        </>
      );
    case 'withdrawal_fee':
      return <>A fee of {money} was charged for your withdrawal.</>;
    case 'withdrawal_reversal':
      return <>Your withdrawal didn&apos;t go through, so {money} is back in your account.</>;
    case 'adjust':
      return (
        <>
          {r.created_by_name || 'The car wash'} adjusted your wallet: {money} {moved} it.{why}
        </>
      );
    default:
      return (
        <>
          {money} was {moved} your wallet.{why}
        </>
      );
  }
}

/** Every movement, as a feed of messages grouped by day. */
function Activity({ ledger }: { ledger: any[] }) {
  return (
    <div>
      <SectionHeader title="Activity" />
      {ledger.length === 0 ? (
        <div className={cx(CARD, 'flex flex-col items-center rounded-[18px] px-5 py-8 text-center')}>
          <span className="flex size-12 items-center justify-center rounded-full bg-ink-50 text-ink-400">
            <Wallet className="size-6" />
          </span>
          <div className="mt-3 text-[16px] font-bold text-ink-900">No activity yet</div>
          <p className="mt-1 text-[14px] text-ink-500">Your commission shows here after your first car is paid.</p>
        </div>
      ) : (
        <div className="lg:scroll-thin lg:max-h-[calc(100dvh-12rem)] lg:overflow-y-auto lg:pr-1">
          {ledger.map((r, i) => {
            const m = KIND[r.kind] || { title: 'Wallet changed', icon: <Circle className="size-[19px]" />, tone: 'neutral' as Tone };
            const day = dayLabel(r.created_at);
            const newDay = i === 0 || dayLabel(ledger[i - 1].created_at) !== day;
            return (
              <Fragment key={r.id}>
                {newDay ? <p className={cx('mb-2 ml-0.5 text-[13px] font-semibold text-ink-600', i === 0 ? 'mt-0' : 'mt-5')}>{day}</p> : null}
                <div className={cx(CARD, 'mb-2 flex items-start gap-3 rounded-[18px] p-3')}>
                  <span className={cx('flex size-10 shrink-0 items-center justify-center rounded-full', TONE[m.tone])}>{m.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="min-w-0 flex-1 truncate text-[16px] font-semibold text-ink-900">{m.title}</span>
                      <span className="tnum text-[12px] text-ink-400">{timeLabel(r.created_at)}</span>
                    </div>
                    <p className="mt-[3px] text-[14px] leading-5 text-ink-600">
                      <Message r={r} />
                    </p>
                  </div>
                </div>
              </Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
}
