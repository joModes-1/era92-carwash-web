'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { CheckCircle2, Clock, HandCoins, Hourglass, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/query';
import { ago, count, dateTime, num, titleCase, todayKampala, ugx } from '@/lib/format';
import { BranchSelect } from '@/components/filters';
import {
  Avatar,
  Button,
  Card,
  Chip,
  DataTable,
  Dialog,
  ErrorState,
  Field,
  Input,
  Notice,
  PageHeader,
  Segmented,
  SidePanel,
  Skeleton,
  StatCard,
  Textarea,
  cx,
} from '@/components/ui';
import { TableCard, formatTyped, parseAmount, type CsvColumn, type Scope } from './shared';

type View = 'owing' | 'today' | 'all';

/**
 * Cash: who is holding notes from cash washes, what came in today, and the
 * blind-count "Receive cash" flow (type what you counted; we say Exact,
 * Short or Over). Below it, today's shifts with the close-shift count.
 */
export function Cash({ scope }: { scope: Scope }) {
  const [branch, setBranch] = useState('');
  const [view, setView] = useState<View>('owing');
  const [collect, setCollect] = useState<any>(null);
  const [ledgerOf, setLedgerOf] = useState<any>(null);
  const [closing, setClosing] = useState<any>(null);
  const today = todayKampala();
  const b = scope === 'org' ? branch || undefined : undefined;

  const wallets = useApi(['wallets', b], () => api.listWallets(b), { poll: 60_000 });
  const shifts = useApi(['shifts', today, b], () => api.listShifts({ from: today, to: today, branch_id: b }), { poll: 60_000 });

  const people = ((wallets.data?.staff || []) as any[]).slice();
  const owing = people.filter((w) => num(w.owes_ugx) > 0);
  const handed = people.filter((w) => num(w.handed_in_today_ugx) > 0);
  const rows = view === 'owing' ? owing : view === 'today' ? handed : people;
  const heldBranches = new Set(owing.map((w) => w.branch_id)).size;
  const shiftRows = (shifts.data || []) as any[];
  const openShifts = shiftRows.filter((s) => s.status !== 'closed');

  const columns: CsvColumn<any>[] = [
    {
      key: 'who',
      header: 'Person',
      render: (r) => (
        <div className="flex items-center gap-3">
          <Avatar name={r.full_name} size={32} />
          <div className="min-w-0">
            <div className="truncate font-semibold">{r.full_name}</div>
            {r.role === 'manager' && <div className="text-[12px] text-ink-500">Manager</div>}
          </div>
        </div>
      ),
      sort: (r) => r.full_name,
      csv: (r) => r.full_name,
    },
    { key: 'role', header: 'Role', render: (r) => titleCase(r.role), csv: (r) => r.role },
    ...(scope === 'org'
      ? [{ key: 'branch', header: 'Branch', render: (r: any) => r.branch_name || '—', sort: (r: any) => r.branch_name || '', csv: (r: any) => r.branch_name }]
      : []),
    {
      key: 'owes',
      header: 'Holds',
      align: 'right',
      render: (r) => (num(r.owes_ugx) > 0 ? <b>{ugx(r.owes_ugx)}</b> : <span className="text-ink-500">Nothing</span>),
      sort: (r) => num(r.owes_ugx),
      csv: (r) => num(r.owes_ugx),
    },
    {
      key: 'today',
      header: 'Handed in today',
      align: 'right',
      render: (r) =>
        num(r.handed_in_today_ugx) > 0 ? <span className="font-semibold text-success-text">{ugx(r.handed_in_today_ugx)}</span> : '—',
      sort: (r) => num(r.handed_in_today_ugx),
      csv: (r) => num(r.handed_in_today_ugx),
    },
    {
      key: 'last',
      header: 'Last handover',
      render: (r) => {
        const days = r.last_handover_at ? (Date.parse(today) - Date.parse(r.last_handover_at.slice(0, 10))) / 86_400_000 : null;
        return r.last_handover_at ? (
          <span className={cx(num(r.owes_ugx) > 0 && days !== null && days >= 2 ? 'font-semibold text-warning-text' : 'text-ink-600')}>
            {ago(r.last_handover_at)}
          </span>
        ) : (
          <span className="text-ink-500">Never</span>
        );
      },
      sort: (r) => r.last_handover_at || '',
      csv: (r) => r.last_handover_at || '',
    },
    {
      key: 'account',
      header: 'Commission account',
      align: 'right',
      render: (r) => ugx(r.account_ugx),
      sort: (r) => num(r.account_ugx),
      csv: (r) => num(r.account_ugx),
    },
    {
      key: 'act',
      header: '',
      align: 'right',
      render: (r) =>
        num(r.owes_ugx) > 0 ? (
          <Button
            size="sm"
            icon={<HandCoins className="size-4" />}
            onClick={(e) => {
              e.stopPropagation();
              setCollect(r);
            }}
          >
            Collect {ugx(r.owes_ugx)}
          </Button>
        ) : null,
    },
  ];

  const shiftColumns: CsvColumn<any>[] = [
    {
      key: 'who',
      header: 'Worker',
      render: (r) => (
        <div className="flex items-center gap-3">
          <Avatar name={r.worker_name} size={30} />
          <span className="font-semibold">{r.worker_name}</span>
        </div>
      ),
      sort: (r) => r.worker_name,
      csv: (r) => r.worker_name,
    },
    ...(scope === 'org' ? [{ key: 'branch', header: 'Branch', render: (r: any) => r.branch_name, csv: (r: any) => r.branch_name }] : []),
    {
      key: 'status',
      header: 'Status',
      render: (r) => <ShiftChip status={r.status} />,
      sort: (r) => r.status,
      csv: (r) => r.status,
    },
    { key: 'opened', header: 'Opened', render: (r) => dateTime(r.opened_at), sort: (r) => r.opened_at, csv: (r) => r.opened_at },
    { key: 'cars', header: 'Paid cars', align: 'right', render: (r) => count(r.settled_count), sort: (r) => num(r.settled_count), csv: (r) => num(r.settled_count) },
    {
      key: 'expected',
      header: 'Cash expected',
      align: 'right',
      render: (r) => ugx(r.status === 'closed' ? r.expected_cash_ugx : r.live_expected_cash_ugx),
      sort: (r) => num(r.status === 'closed' ? r.expected_cash_ugx : r.live_expected_cash_ugx),
      csv: (r) => num(r.status === 'closed' ? r.expected_cash_ugx : r.live_expected_cash_ugx),
    },
    {
      key: 'counted',
      header: 'Counted',
      align: 'right',
      render: (r) => (r.counted_cash_ugx != null ? ugx(r.counted_cash_ugx) : '—'),
      csv: (r) => r.counted_cash_ugx ?? '',
    },
    {
      key: 'variance',
      header: 'Over / short',
      align: 'right',
      render: (r) => (r.variance_ugx != null ? <VarianceChip value={num(r.variance_ugx)} /> : '—'),
      sort: (r) => num(r.variance_ugx),
      csv: (r) => r.variance_ugx ?? '',
    },
    {
      key: 'act',
      header: '',
      align: 'right',
      render: (r) =>
        r.status === 'open' || r.status === 'pending_close' ? (
          <Button size="sm" variant={r.status === 'pending_close' ? 'primary' : 'secondary'} onClick={() => setClosing(r)}>
            Close shift
          </Button>
        ) : null,
    },
  ];

  return (
    <div>
      <PageHeader
        title={scope === 'org' ? 'Cash' : 'Cash handover'}
        sub="Cash payments only — mobile money settles itself."
        actions={scope === 'org' ? <div className="w-48"><BranchSelect value={branch} onChange={setBranch} className="w-full" /></div> : undefined}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {wallets.isLoading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[132px] rounded-[18px]" />)
        ) : (
          <>
            <StatCard
              label="Still to collect"
              value={ugx(wallets.data?.total_owed_ugx)}
              hint={owing.length ? `Held by ${owing.length} ${owing.length === 1 ? 'person' : 'people'}` : 'Everyone has handed in'}
              icon={<Hourglass className="size-5" />}
              tone="warning"
            />
            <StatCard
              label="Handed in today"
              value={ugx(wallets.data?.handed_in_today_ugx)}
              hint={handed.length === 0 ? 'Nobody has handed in yet' : `${handed.length} ${handed.length === 1 ? 'person' : 'people'} handed in`}
              icon={<CheckCircle2 className="size-5" />}
              tone="success"
            />
            <StatCard
              label="People holding cash"
              value={count(owing.length)}
              hint={scope === 'org' ? `Across ${heldBranches} branch${heldBranches === 1 ? '' : 'es'}` : `Of ${people.length} on the team`}
              icon={<Users className="size-5" />}
              tone="info"
            />
            <StatCard
              label="Shifts still open"
              value={shifts.isLoading ? '…' : count(openShifts.length)}
              hint={`${openShifts.filter((s) => s.status === 'pending_close').length} asking to close`}
              icon={<Clock className="size-5" />}
              tone="primary"
            />
          </>
        )}
      </div>

      <TableCard
        className="mt-6"
        title="Who holds cash"
        sub="Click a person to see their wallet history"
        filename={`cash-holders-${today}`}
        rows={rows}
        columns={columns}
        rowKey={(r) => r.staff_id}
        loading={wallets.isLoading}
        error={wallets.error}
        onRetry={wallets.refetch}
        onRowClick={setLedgerOf}
        extra={
          <Segmented
            size="sm"
            value={view}
            onChange={setView}
            options={[
              { value: 'owing', label: `Owing ${owing.length}` },
              { value: 'today', label: `Handed in today ${handed.length}` },
              { value: 'all', label: 'Everyone' },
            ]}
          />
        }
        empty={
          <div className="px-5 pb-6 text-sm text-ink-500">
            {view === 'owing' ? 'Nobody owes any cash. Every worker has handed in what they collected.' : 'Nothing handed in yet today.'}
          </div>
        }
      />
      <p className="mt-3 px-1 text-[12px] text-ink-500">
        A worker keeps their commission out of the cash they collect, so they owe the rest. Mobile money and points washes owe nothing.
      </p>

      <TableCard
        className="mt-6"
        title="Today's shifts"
        sub="Open shifts, and shifts with cash paid today"
        filename={`shifts-${today}`}
        rows={shiftRows}
        columns={shiftColumns}
        rowKey={(r) => r.id}
        loading={shifts.isLoading}
        error={shifts.error}
        onRetry={shifts.refetch}
        empty={<div className="px-5 pb-6 text-sm text-ink-500">No shifts today.</div>}
      />

      {collect && <ReceiveDialog person={collect} onClose={() => setCollect(null)} />}
      {closing && <CloseShiftDialog shift={closing} onClose={() => setClosing(null)} />}
      <LedgerPanel person={ledgerOf} onClose={() => setLedgerOf(null)} onCollect={(p) => setCollect(p)} />
    </div>
  );
}

function ShiftChip({ status }: { status: string }) {
  if (status === 'open') return <Chip tone="success">On shift</Chip>;
  if (status === 'pending_close') return <Chip tone="warning">Asking to close</Chip>;
  if (status === 'closed') return <Chip tone="neutral">Closed</Chip>;
  return <Chip>{titleCase(status)}</Chip>;
}

export function VarianceChip({ value }: { value: number }) {
  if (value === 0) return <Chip tone="success">Exact</Chip>;
  return value < 0 ? <Chip tone="error">Short {ugx(-value)}</Chip> : <Chip tone="warning">Over {ugx(value)}</Chip>;
}

/** The blind count: the manager types what they counted, then we compare. */
function CountResult({ counted, expected, shortHint }: { counted: number; expected: number; shortHint: string }) {
  if (!counted) return null;
  const diff = counted - expected;
  return (
    <Notice tone={diff === 0 ? 'success' : diff < 0 ? 'warning' : 'error'}>
      {diff === 0 ? 'Exact — all collected.' : diff < 0 ? `Short ${ugx(-diff)} — ${shortHint}` : `Over by ${ugx(diff)}.`}
    </Notice>
  );
}

export function ReceiveDialog({ person, onClose }: { person: any; onClose: () => void }) {
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const owes = num(person.owes_ugx);
  const counted = parseAmount(amount);
  const run = useAction((v: { n: number; note?: string }) => api.receiveCash(person.staff_id, v.n, v.note), {
    invalidate: [['wallets'], ['wallet-ledger'], ['cash-position']],
    success: (r: any) =>
      num(r?.owes_ugx) === 0
        ? `${ugx(counted)} from ${person.full_name}. They owe nothing now.`
        : `${ugx(counted)} from ${person.full_name}. They still owe ${ugx(r?.owes_ugx)}.`,
    onSuccess: onClose,
  });

  const submit = () => {
    setError(null);
    if (!counted) return setError('Count the notes, then type how much you received.');
    if (counted > owes) return setError(`${person.full_name} only holds ${ugx(owes)}. You can't record more than that.`);
    if (counted < owes && !note.trim()) return setError(`That is ${ugx(owes - counted)} short. Add a note saying why.`);
    run.mutate({ n: counted, note: note.trim() || undefined });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Collect from ${person.full_name}`}
      sub="Count the notes first, then type what you have."
      width={460}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={run.isPending} onClick={submit} disabled={!counted}>
            Confirm I have the money
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-2xl bg-ink-25 py-4 text-center">
          <div className="text-[12px] font-semibold text-ink-500">They hold</div>
          <div className="tnum mt-1 text-[26px] font-bold text-ink-900">{ugx(owes)}</div>
        </div>
        <Field label="Cash you counted" hint="Less is fine — add a note and the rest stays on their account.">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-500">UGX</span>
            <Input
              autoFocus
              inputMode="numeric"
              value={formatTyped(amount)}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="tnum pl-12 text-[15px] font-semibold"
            />
          </div>
        </Field>
        <CountResult counted={counted} expected={owes} shortHint="stays on their account." />
        <Field label={counted && counted < owes ? 'Note (needed — it is short)' : 'Note'}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Will bring the rest tomorrow" className="min-h-16" />
        </Field>
        {error && <div className="text-[13px] font-semibold text-error-text">{error}</div>}
      </div>
    </Dialog>
  );
}

export function CloseShiftDialog({ shift, onClose }: { shift: any; onClose: () => void }) {
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const expected = num(shift.live_expected_cash_ugx);
  const counted = parseAmount(amount);
  const run = useAction(() => api.closeShift(shift.id, counted, notes.trim() || undefined), {
    invalidate: [['shifts'], ['wallets'], ['cash-position']],
    success: `${shift.worker_name}'s shift closed`,
    onSuccess: onClose,
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Close ${shift.worker_name}'s shift`}
      sub={`Opened ${dateTime(shift.opened_at)} · ${count(shift.settled_count)} paid cars`}
      width={460}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={run.isPending} onClick={() => run.mutate()} disabled={!amount.trim()}>
            Close shift
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Cash counted for this shift" hint="Type what you counted. Type 0 if no cash was handed over.">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-ink-500">UGX</span>
            <Input
              autoFocus
              inputMode="numeric"
              value={amount === '' ? '' : Number(amount).toLocaleString('en-US')}
              onChange={(e) => {
                const d = e.target.value.replace(/[^\d]/g, '');
                setAmount(d === '' ? '' : String(parseInt(d, 10)));
              }}
              placeholder="0"
              className="tnum pl-12 text-[15px] font-semibold"
            />
          </div>
        </Field>
        {amount.trim() !== '' && (
          <>
            <div className="flex justify-between text-[13px] text-ink-600">
              <span>Expected from paid cash washes</span>
              <span className="tnum font-semibold text-ink-900">{ugx(expected)}</span>
            </div>
            {counted > 0 ? (
              <CountResult counted={counted} expected={expected} shortHint="recorded as a shortfall." />
            ) : expected > 0 ? (
              <Notice tone="warning">Short {ugx(expected)} — recorded as a shortfall.</Notice>
            ) : (
              <Notice tone="success">Exact — nothing was expected.</Notice>
            )}
          </>
        )}
        <Field label="Notes">
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="min-h-16" />
        </Field>
        <p className="text-[12px] text-ink-500">
          Closing a shift records the count for the variance report. To take money off someone&apos;s balance, use Collect.
        </p>
      </div>
    </Dialog>
  );
}

const LEDGER_KIND: Record<string, string> = {
  cash_collected: 'Cash collected',
  cash_handover: 'Handed in',
  cash_cover: 'Covered from account',
  commission: 'Commission earned',
  reversal: 'Reversal',
  correction: 'Correction',
  adjust: 'Adjustment',
  withdrawal_reversal: 'Payout undone',
  withdrawal: 'Paid out',
};

export function LedgerPanel({ person, onClose, onCollect }: { person: any; onClose: () => void; onCollect: (p: any) => void }) {
  const ledger = useApi(['wallet-ledger', person?.staff_id], () => api.walletLedger(person!.staff_id), { enabled: !!person });
  const d = ledger.data as any;
  const rows = ((d?.ledger || []) as any[]).filter(Boolean);
  return (
    <SidePanel
      open={!!person}
      onClose={onClose}
      width={620}
      title={person?.full_name || ''}
      sub={person ? [titleCase(person.role), person.branch_name].filter(Boolean).join(' · ') : undefined}
      footer={
        person && num(d?.owes_ugx ?? person.owes_ugx) > 0 ? (
          <Button icon={<HandCoins className="size-4" />} onClick={() => onCollect({ ...person, owes_ugx: d?.owes_ugx ?? person.owes_ugx })}>
            Collect {ugx(d?.owes_ugx ?? person.owes_ugx)}
          </Button>
        ) : undefined
      }
    >
      {ledger.isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : ledger.error ? (
        <ErrorState error={ledger.error} onRetry={ledger.refetch} />
      ) : (
        <>
          <div className="mb-5 grid grid-cols-3 gap-3">
            <Mini label="Holds" value={ugx(d?.owes_ugx)} />
            <Mini label="Commission account" value={ugx(d?.account_ugx)} />
            <Mini label="Earned all time" value={ugx(d?.lifetime_commission_ugx)} />
          </div>
          <Card className="shadow-none">
            <DataTable
              dense
              rows={rows}
              rowKey={(r) => r.id}
              empty={<div className="py-6 text-center text-sm text-ink-500">No wallet activity yet.</div>}
              columns={[
                { key: 'when', header: 'When', render: (r) => <span className="whitespace-nowrap">{dateTime(r.created_at)}</span> },
                {
                  key: 'what',
                  header: 'What',
                  render: (r) => (
                    <div>
                      <div className="font-semibold">{LEDGER_KIND[r.kind] || titleCase(r.kind)}</div>
                      <div className="text-[12px] text-ink-500">
                        {[r.job_no, r.vehicle_class_name, r.created_by_name && `by ${r.created_by_name}`].filter(Boolean).join(' · ') ||
                          r.reason}
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'amt',
                  header: 'Amount',
                  align: 'right',
                  render: (r) =>
                    // The worker paid cash down from their own account: no money moved, the cash they hold fell.
                    r.kind === 'cash_cover' ? (
                      <span className="font-semibold text-ink-900">{ugx(num(r.cover_ugx))} covered</span>
                    ) : (
                      <span className={cx('font-semibold', num(r.amount_ugx) < 0 ? 'text-error-text' : 'text-success-text')}>
                        {num(r.amount_ugx) > 0 ? '+' : num(r.amount_ugx) < 0 ? '−' : ''}
                        {ugx(Math.abs(num(r.amount_ugx)))}
                      </span>
                    ),
                },
                { key: 'bal', header: 'Balance', align: 'right', render: (r) => ugx(r.balance_after_ugx) },
              ]}
            />
          </Card>
          <p className="mt-3 text-[12px] text-ink-500">Latest 200 entries. A negative balance is cash they still hold.</p>
        </>
      )}
    </SidePanel>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-ink-25 p-3">
      <div className="text-[12px] font-semibold text-ink-500">{label}</div>
      <div className="tnum mt-1 text-[16px] font-bold text-ink-900">{value}</div>
    </div>
  );
}
