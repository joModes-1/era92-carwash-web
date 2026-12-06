'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { CheckCheck, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/query';
import { dateTime, num, ugx } from '@/lib/format';
import { RangePicker, useRange } from '@/components/filters';
import { Button, Chip, PageHeader, Segmented, cx } from '@/components/ui';
import { WashPanel } from './WashPanel';
import { EXCEPTION_TYPES, TableCard, exceptionDetail, type CsvColumn, type Scope } from './shared';

type ReviewFilter = 'open' | 'done' | 'all';

const keyOf = (r: any) => `${r.exception_type}:${r.id}`;

/**
 * Exceptions: cancellations, reversals, disputes, corrections, handovers and
 * unverified payments, with chips by type, a reviewed filter and bulk
 * "Mark reviewed" / "Dismiss". Click a row to open the wash.
 */
export function Exceptions({ scope }: { scope: Scope }) {
  const [range, setRange] = useRange('7');
  const [type, setType] = useState<string>('all');
  const [review, setReview] = useState<ReviewFilter>('open');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);

  const q = useApi(['exceptions', range.from, range.to], () => api.exceptions(range.from, range.to));
  const all = ((q.data || []) as any[]).filter((r) => r.exception_type);

  const byReview = all.filter((r) => (review === 'all' ? true : review === 'open' ? !r.review_outcome : !!r.review_outcome));
  const counts: Record<string, number> = {};
  byReview.forEach((r) => (counts[r.exception_type] = (counts[r.exception_type] || 0) + 1));
  const rows = byReview.filter((r) => type === 'all' || r.exception_type === type);
  const visibleKeys = rows.map(keyOf);
  const chosen = rows.filter((r) => selected.has(keyOf(r)));
  const allChosen = rows.length > 0 && chosen.length === rows.length;

  const toggle = (k: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const toggleAll = () =>
    setSelected((s) => {
      const n = new Set(s);
      if (allChosen) visibleKeys.forEach((k) => n.delete(k));
      else visibleKeys.forEach((k) => n.add(k));
      return n;
    });

  const mark = useAction(
    (outcome: 'reviewed' | 'dismissed') =>
      api.reviewExceptions(
        outcome,
        chosen.map((r) => ({ wash_id: r.id, exception_type: r.exception_type })),
      ),
    {
      invalidate: [['exceptions']],
      success: (r: any) => `${num(r?.updated)} ${num(r?.updated) === 1 ? 'exception' : 'exceptions'} updated`,
      onSuccess: () => setSelected(new Set()),
    },
  );

  const columns: CsvColumn<any>[] = [
    {
      key: 'pick',
      header: (
        <input
          type="checkbox"
          aria-label="Select all"
          checked={allChosen}
          onChange={toggleAll}
          className="size-4 cursor-pointer accent-violet-500"
        />
      ),
      width: 40,
      render: (r) => (
        <input
          type="checkbox"
          aria-label={`Select ${r.job_no}`}
          checked={selected.has(keyOf(r))}
          onClick={(e) => e.stopPropagation()}
          onChange={() => toggle(keyOf(r))}
          className="size-4 cursor-pointer accent-violet-500"
        />
      ),
    },
    {
      key: 'when',
      header: 'When',
      render: (r) => <span className="whitespace-nowrap text-ink-600">{dateTime(r.started_at)}</span>,
      sort: (r) => r.started_at || '',
      csv: (r) => r.started_at,
    },
    {
      key: 'job',
      header: 'Job',
      render: (r) => <span className="font-semibold">{r.job_no}</span>,
      sort: (r) => r.job_no,
      csv: (r) => r.job_no,
    },
    {
      key: 'type',
      header: 'Type',
      render: (r) => {
        const t = EXCEPTION_TYPES[r.exception_type];
        return <Chip tone={t?.tone || 'neutral'}>{t?.title || r.exception_type}</Chip>;
      },
      sort: (r) => r.exception_type,
      csv: (r) => r.exception_type,
    },
    {
      key: 'what',
      header: 'Details',
      render: (r) => <span className="line-clamp-2 max-w-[280px] text-ink-700">{exceptionDetail(r)}</span>,
      csv: (r) => exceptionDetail(r),
    },
    { key: 'car', header: 'Car type', render: (r) => r.vehicle_class_name, csv: (r) => r.vehicle_class_name },
    {
      key: 'worker',
      header: 'Worker',
      render: (r) => (
        <div>
          <div>{r.starter_name}</div>
          {r.settler_name && r.settler_name !== r.starter_name && <div className="text-[12px] text-ink-500">paid to {r.settler_name}</div>}
        </div>
      ),
      sort: (r) => r.starter_name || '',
      csv: (r) => r.starter_name,
    },
    ...(scope === 'org'
      ? [{ key: 'branch', header: 'Branch', render: (r: any) => r.branch_name, sort: (r: any) => r.branch_name, csv: (r: any) => r.branch_name }]
      : []),
    {
      key: 'amt',
      header: 'Amount',
      align: 'right',
      render: (r) => (r.amount_ugx != null ? ugx(r.amount_ugx) : '—'),
      sort: (r) => num(r.amount_ugx),
      csv: (r) => r.amount_ugx ?? '',
    },
    {
      key: 'review',
      header: 'Review',
      render: (r) =>
        r.review_outcome ? (
          <div>
            <Chip tone={r.review_outcome === 'reviewed' ? 'success' : 'neutral'}>
              {r.review_outcome === 'reviewed' ? 'Reviewed' : 'Dismissed'}
            </Chip>
            {r.reviewed_by_name && <div className="mt-0.5 text-[11px] text-ink-500">by {r.reviewed_by_name}</div>}
          </div>
        ) : (
          <Chip tone="warning">To review</Chip>
        ),
      sort: (r) => r.review_outcome || '',
      csv: (r) => r.review_outcome || 'open',
    },
  ];

  const typeKeys = Object.keys(EXCEPTION_TYPES).filter((k) => counts[k]);

  return (
    <div>
      <PageHeader
        title="Exceptions"
        sub="Cancellations, refunds, disputes, corrections, handovers and payments taken without the app"
        actions={<RangePicker value={range} onChange={setRange} />}
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <TypeChip label="All" n={byReview.length} on={type === 'all'} onClick={() => setType('all')} />
          {typeKeys.map((k) => (
            <TypeChip key={k} label={EXCEPTION_TYPES[k].label} n={counts[k]} on={type === k} onClick={() => setType(k)} />
          ))}
        </div>
        <Segmented
          value={review}
          onChange={(v) => {
            setReview(v);
            setSelected(new Set());
          }}
          options={[
            { value: 'open', label: 'To review' },
            { value: 'done', label: 'Reviewed' },
            { value: 'all', label: 'All' },
          ]}
        />
      </div>

      {chosen.length > 0 && (
        <div className="sticky top-2 z-20 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink-900 px-5 py-3 text-white shadow-pop">
          <span className="text-sm font-semibold">
            {chosen.length} selected
            <button className="ml-3 cursor-pointer text-[13px] font-medium text-white/70 underline" onClick={() => setSelected(new Set())}>
              Clear
            </button>
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="secondary"
              icon={<XCircle className="size-4" />}
              loading={mark.isPending && mark.variables === 'dismissed'}
              disabled={mark.isPending}
              onClick={() => mark.mutate('dismissed')}
            >
              Dismiss
            </Button>
            <Button
              size="sm"
              variant="success"
              icon={<CheckCheck className="size-4" />}
              loading={mark.isPending && mark.variables === 'reviewed'}
              disabled={mark.isPending}
              onClick={() => mark.mutate('reviewed')}
            >
              Mark reviewed
            </Button>
          </div>
        </div>
      )}

      <TableCard
        title={type === 'all' ? 'All exceptions' : EXCEPTION_TYPES[type]?.label || type}
        sub="Click a row to open the wash"
        filename={`exceptions-${range.from}-to-${range.to}`}
        rows={rows}
        columns={columns}
        rowKey={keyOf}
        loading={q.isLoading}
        error={q.error}
        onRetry={q.refetch}
        onRowClick={(r) => setOpenId(r.id)}
        maxHeight={680}
        empty={
          <div className="px-5 pb-6 text-sm text-ink-500">
            {review === 'open' ? 'Nothing left to review in this period.' : 'No exceptions in this period.'}
          </div>
        }
      />

      <WashPanel washId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

function TypeChip({ label, n, on, onClick }: { label: string; n: number; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        'inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[13px] font-semibold transition',
        on ? 'border-transparent bg-soft text-soft-text' : 'border-line bg-card text-ink-600 hover:bg-ink-25',
      )}
    >
      {label}
      <span className={cx('tnum rounded-full px-1.5 text-[11px]', on ? 'bg-card text-soft-text' : 'bg-ink-50 text-ink-600')}>{n}</span>
    </button>
  );
}
