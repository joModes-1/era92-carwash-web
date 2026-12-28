'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as elsewhere in the console */

import { RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/query';
import { ago, count, ugx } from '@/lib/format';
import { Button, Card, CardHeader, Chip, ErrorState, Skeleton } from '@/components/ui';

const VERDICT: Record<string, { tone: 'success' | 'warning' | 'error'; label: string }> = {
  ok: { tone: 'success', label: 'Covered' },
  low: { tone: 'warning', label: 'Covered, but thin' },
  short: { tone: 'error', label: 'Short' },
  unknown: { tone: 'warning', label: "Couldn't read it" },
};

/**
 * Does the Flutterwave balance cover what the workers are owed? The server
 * looks every morning and texts the platform admins when it is not; this is
 * the same answer on screen, with a button to look now.
 */
export function PayoutBalanceCard() {
  const q = useApi<any>(['payout-balance'], api.payoutBalance, { poll: 5 * 60_000 });
  const check = useAction(api.checkPayoutBalance, { invalidate: [['payout-balance']], success: 'Checked just now' });
  const l = q.data?.latest;
  const verdict = l ? VERDICT[l.status] || VERDICT.unknown : null;
  const payoutsOn = q.data?.payouts === 'flutterwave';

  return (
    <Card className="mt-6">
      <CardHeader
        title="Payout balance"
        sub="Is there enough in Flutterwave for what workers could withdraw?"
        action={
          <div className="flex items-center gap-3">
            {verdict ? <Chip tone={verdict.tone} dot>{verdict.label}</Chip> : null}
            <Button
              variant="secondary"
              size="sm"
              icon={<RefreshCw className="size-4" />}
              loading={check.isPending}
              onClick={() => check.mutate()}
            >
              Check now
            </Button>
          </div>
        }
      />
      <div className="px-5 pb-5">
        {q.error ? (
          <ErrorState error={q.error} onRetry={q.refetch} />
        ) : q.isLoading ? (
          <Skeleton className="h-16" />
        ) : !l ? (
          <div className="text-sm text-ink-500">Not checked yet. It looks every morning at 7:00, or press Check now.</div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Tile label="In Flutterwave" value={l.balance_ugx === null ? '—' : ugx(l.balance_ugx)} hint="Available for payouts" />
              <Tile
                label="Owed to workers"
                value={ugx(l.owed_ugx)}
                hint={`${count(l.workers_owed)} ${l.workers_owed === 1 ? 'worker has' : 'workers have'} money to take`}
              />
              <Tile label="Payouts on their way" value={ugx(l.in_flight_ugx)} hint="Asked for, not confirmed yet" />
              <Tile
                label={l.spare_ugx !== null && l.spare_ugx < 0 ? 'Short by' : 'Spare'}
                value={l.spare_ugx === null ? '—' : ugx(Math.abs(l.spare_ugx))}
                hint={`Flagged as low under ${ugx(l.buffer_ugx)}`}
                tone={l.status === 'short' ? 'error' : l.status === 'low' || l.status === 'unknown' ? 'warning' : undefined}
              />
            </div>
            {l.status === 'unknown' && l.error ? (
              <div className="mt-3 rounded-xl bg-ink-25 px-3 py-2 text-[13px] text-ink-700">{l.error}</div>
            ) : null}
            <div className="mt-3 text-[12px] text-ink-500">
              Checked {ago(l.checked_at)}
              {l.source === 'manual' ? ' (by hand)' : ''}.{' '}
              {payoutsOn
                ? 'Cash a worker is holding pays their commission into their account while the notes are still in their hand, so a cash-heavy day can leave this short until the cash is handed in and paid into Flutterwave.'
                : 'Payouts are not switched on for this server, so this is for information.'}
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

function Tile({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'error' | 'warning' }) {
  return (
    <div className="rounded-2xl bg-ink-25 px-4 py-3">
      <div className="text-[12px] font-semibold text-ink-500">{label}</div>
      <div className={`tnum mt-0.5 text-[20px] font-bold ${tone === 'error' ? 'text-error-text' : tone === 'warning' ? 'text-warning-text' : 'text-ink-900'}`}>{value}</div>
      {hint ? <div className="mt-0.5 text-[12px] text-ink-500">{hint}</div> : null}
    </div>
  );
}
