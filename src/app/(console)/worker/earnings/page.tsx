'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { Banknote, Car, CircleCheck, Eye, EyeOff, HandCoins, Smartphone, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { count, dateTime, num, shortDate, titleCase, ugx } from '@/lib/format';
import { Bars } from '@/components/charts';
import { Card, CardHeader, Chip, DataTable, EmptyState, ErrorState, PageHeader, Segmented, Skeleton, StatCard, cx } from '@/components/ui';
import type { Tone } from '@/lib/format';
import { METHOD_LABEL } from '@/features/worker/common';

type Period = 'today' | 'week' | 'month';

const KIND: Record<string, { title: string; tone: Tone }> = {
  commission: { title: 'Commission earned', tone: 'success' },
  cash_collected: { title: 'Cash collected', tone: 'warning' },
  cash_handover: { title: 'Cash handed in', tone: 'info' },
  reversal: { title: 'Wash reversed', tone: 'error' },
  correction: { title: 'Price corrected', tone: 'neutral' },
  withdrawal: { title: 'Withdrawal', tone: 'primary' },
  withdrawal_fee: { title: 'Withdrawal fee', tone: 'neutral' },
  withdrawal_reversal: { title: 'Withdrawal returned', tone: 'info' },
  adjust: { title: 'Wallet adjusted', tone: 'neutral' },
};

/** My account: the wallet's two pots, commission by period, today's cars and the wallet history. */
export default function WorkerEarnings() {
  const wallet = useApi(['worker', 'wallet'], api.myWallet);
  const earnings = useApi(['worker', 'earnings'], api.myEarnings);
  const today = useApi(['worker', 'today'], api.myToday);
  const [hidden, setHidden] = useState(false);
  const [period, setPeriod] = useState<Period>('today');

  const w = wallet.data;
  const e = earnings.data;
  const t = today.data;
  const show = (n: unknown) => (hidden ? 'UGX ••••••' : ugx(n));
  const account = num(w?.account_ugx ?? w?.balance_ugx);
  const owes = num(w?.owes_ugx);
  const c = w?.commission?.[period] || {};
  const online = num(c.account_ugx);
  const cash = num(c.cash_ugx);
  const lastHandover = ((w?.ledger || []) as any[]).find((r) => r.kind === 'cash_handover');
  const mine = t?.started_and_settled_by_me;
  const handedOn = [
    ...((t?.started_by_me_settled_by_others || []) as any[]).map((r) => ({ ...r, _how: `Settled by ${r.settled_by_name || 'someone else'}` })),
    ...((t?.settled_by_me_started_by_others || []) as any[]).map((r) => ({ ...r, _how: `Started by ${r.started_by_name || 'someone else'}` })),
  ];

  return (
    <div>
      <PageHeader
        title="My account"
        sub="What you've earned and what you owe"
        actions={
          <button
            onClick={() => setHidden(!hidden)}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-line bg-card px-4 text-sm font-semibold text-ink-700 hover:bg-ink-25"
          >
            {hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
            {hidden ? 'Show amounts' : 'Hide amounts'}
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {wallet.isLoading || earnings.isLoading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[132px] rounded-[18px]" />)
        ) : (
          <>
            <StatCard
              label="Your account"
              value={account < 0 && !hidden ? `− ${ugx(Math.abs(account))}` : show(account)}
              hint={account < 0 ? 'Below zero' : 'Commission paid to you'}
              icon={<Wallet className="size-5" />}
              tone="primary"
            />
            <StatCard
              label="Cash to hand in"
              value={owes > 0 ? show(owes) : 'All handed in'}
              hint={lastHandover ? `Last handed in ${dateTime(lastHandover.created_at)}` : 'Give it to your manager'}
              icon={owes > 0 ? <HandCoins className="size-5" /> : <CircleCheck className="size-5" />}
              tone={owes > 0 ? 'warning' : 'success'}
            />
            <StatCard
              label="Today"
              value={`${count(e?.today?.washes)} ${num(e?.today?.washes) === 1 ? 'car' : 'cars'}`}
              hint={num(e?.commission_pct) > 0 ? `${show(e?.today?.earned_ugx)} earned` : 'No commission set yet'}
              icon={<Car className="size-5" />}
              tone="info"
            />
            <StatCard
              label="This month"
              value={`${count(e?.month?.washes)} ${num(e?.month?.washes) === 1 ? 'car' : 'cars'}`}
              hint={`${count(e?.week?.washes)} this week${num(e?.commission_pct) > 0 ? ` · ${num(e?.commission_pct)}% commission` : ''}`}
              icon={<Car className="size-5" />}
              tone="success"
            />
          </>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader
            title="Commission earned"
            sub="Split by where it went"
            action={
              <Segmented
                size="sm"
                value={period}
                onChange={setPeriod}
                options={[
                  { value: 'today', label: 'Today' },
                  { value: 'week', label: 'Week' },
                  { value: 'month', label: 'Month' },
                ]}
              />
            }
          />
          <div className="grid grid-cols-2 gap-3 px-5">
            <SplitTile icon={<Smartphone className="size-4" />} tone="primary" label="Online" value={show(online)} note="Into your account" />
            <SplitTile icon={<Banknote className="size-4" />} tone="warning" label="Cash" value={show(cash)} note="Kept from cash" />
          </div>
          <div className="flex items-center justify-between px-5 py-4 text-[14px]">
            <span className="text-ink-600">Total</span>
            <b className="tnum text-ink-900">{show(online + cash)}</b>
          </div>
          <div className="border-t border-line-soft px-5 py-4 text-[12px] text-ink-600">
            Online covers mobile money, points and free washes. Cash is what you kept from the notes on cash washes you settled yourself.
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Cars per day" sub="The days you washed in the last two weeks" />
          <div className="px-3 pb-4">
            {earnings.isLoading ? (
              <Skeleton className="mx-2 h-[220px]" />
            ) : earnings.error ? (
              <ErrorState error={earnings.error} onRetry={earnings.refetch} />
            ) : (
              <Bars
                height={220}
                data={((e?.daily || []) as any[]).map((d) => ({ day: shortDate(String(d.day).slice(0, 10) + 'T12:00:00Z'), washes: num(d.washes) }))}
                x="day"
                y="washes"
                name="Cars"
              />
            )}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Wallet history" sub="Every movement on your account and cash" />
          {wallet.isLoading ? (
            <Skeleton className="mx-5 mb-5 h-48" />
          ) : wallet.error ? (
            <ErrorState error={wallet.error} onRetry={wallet.refetch} />
          ) : (
            <DataTable
              rows={(w?.ledger || []) as any[]}
              rowKey={(r) => r.id}
              maxHeight={480}
              empty={<EmptyState title="No movements yet" sub="Settle a car and it shows up here." />}
              columns={[
                { key: 'date', header: 'Date', render: (r) => <span className="tnum whitespace-nowrap text-ink-600">{dateTime(r.created_at)}</span> },
                {
                  key: 'kind',
                  header: 'What',
                  render: (r) => <Chip tone={KIND[r.kind]?.tone ?? 'neutral'}>{KIND[r.kind]?.title ?? titleCase(r.kind)}</Chip>,
                },
                {
                  key: 'car',
                  header: 'Car',
                  render: (r) => (
                    <div className="min-w-0">
                      <div className="font-semibold">{r.job_no || (r.kind === 'cash_handover' ? `To ${r.created_by_name || 'your manager'}` : '—')}</div>
                      <div className="truncate text-[12px] text-ink-500">
                        {[r.vehicle_class_name, r.service_name, r.payment_method && METHOD_LABEL[r.payment_method]].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'amt',
                  header: 'Amount',
                  align: 'right',
                  render: (r) => (
                    <b className={num(r.amount_ugx) > 0 ? 'text-success-text' : 'text-ink-900'}>
                      {hidden ? '••••' : `${num(r.amount_ugx) > 0 ? '+' : num(r.amount_ugx) < 0 ? '−' : ''}${ugx(Math.abs(num(r.amount_ugx)))}`}
                    </b>
                  ),
                },
                {
                  key: 'bal',
                  header: 'Balance after',
                  align: 'right',
                  render: (r) => <span className="text-ink-600">{hidden ? '••••' : ugx(r.balance_after_ugx)}</span>,
                },
              ]}
            />
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Today" sub="Cars you started and settled" />
            <div className="px-5 pb-5">
              {today.isLoading ? (
                <Skeleton className="h-24" />
              ) : today.error ? (
                <ErrorState error={today.error} onRetry={today.refetch} />
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <Mini label="Cars" value={count(mine?.count)} />
                    <Mini label="Paid" value={count(mine?.paid_count)} />
                    <Mini label="Free" value={count(mine?.free_count)} />
                  </div>
                  <div className="mt-3 flex items-center justify-between rounded-xl bg-ink-25 px-4 py-3 text-[14px]">
                    <span className="text-ink-600">Taken in</span>
                    <b className="tnum text-ink-900">{show(mine?.total_amount_ugx ?? mine?.total)}</b>
                  </div>
                </>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Shared with others today" sub="Cars handed over between workers" />
            {handedOn.length ? (
              <ul className="divide-y divide-line-soft px-5 pb-3">
                {handedOn.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink-900">{r.job_no}</span>
                      <span className="block truncate text-[12px] text-ink-500">{r._how}</span>
                    </span>
                    <b className="tnum">{show(r.amount_ugx)}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 pb-5 text-[13px] text-ink-600">None today.</p>
            )}
          </Card>

          <Card>
            <CardHeader title="Recent cars" sub="Your last settled washes" />
            <ul className="divide-y divide-line-soft px-5 pb-3">
              {((e?.recent || []) as any[]).slice(0, 8).map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-[14px]">
                  <span className="min-w-0">
                    <span className="block font-semibold text-ink-900">{r.job_no}</span>
                    <span className="block truncate text-[12px] text-ink-500">
                      {[r.vehicle_class_name, r.service_name, METHOD_LABEL[r.payment_method] || r.payment_method].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="text-right">
                    <b className="tnum block">{show(r.amount_ugx)}</b>
                    <span className="block text-[11px] text-ink-500">{shortDate(r.settled_at)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

function SplitTile({ icon, tone, label, value, note }: { icon: React.ReactNode; tone: 'primary' | 'warning'; label: string; value: string; note: string }) {
  return (
    <div className="rounded-2xl bg-ink-25 p-4">
      <span
        className={cx(
          'flex size-8 items-center justify-center rounded-lg',
          tone === 'primary' ? 'bg-tint-primary text-tint-primary-fg' : 'bg-tint-warning text-tint-warning-fg',
        )}
      >
        {icon}
      </span>
      <div className="mt-2 text-[12px] font-semibold text-ink-600">{label}</div>
      <div className="tnum text-[17px] font-bold text-ink-900">{value}</div>
      <div className="text-[11px] text-ink-500">{note}</div>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-ink-25 py-3">
      <div className="tnum text-[20px] font-bold text-ink-900">{value}</div>
      <div className="text-[12px] text-ink-600">{label}</div>
    </div>
  );
}
