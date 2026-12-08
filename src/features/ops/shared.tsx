'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

/**
 * Small pieces shared by the operations pages (live jobs, cash, reports,
 * exceptions, audit) for both the org admin and the branch manager.
 */

import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { type Tone } from '@/lib/format';
import { Button, Card, CardHeader, DataTable, ErrorState, Skeleton, type Column } from '@/components/ui';

/** 'org' = the owner across branches; 'branch' = a manager, scoped server-side. */
export type Scope = 'org' | 'branch';

export const basePath = (scope: Scope) => (scope === 'org' ? '/admin' : '/manager');

/** A clock that ticks, so elapsed times on a live board move between polls. */
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function minutesBetween(iso: string | null | undefined, now: number): number {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? Math.max(0, (now - t) / 60000) : 0;
}

/** Digits only, as a whole number (0 when empty). */
export const parseAmount = (v: string) => parseInt(v.replace(/[^\d]/g, ''), 10) || 0;

/** Show typed money with thousands separators while keeping only digits. */
export const formatTyped = (v: string) => {
  const n = parseAmount(v);
  return n ? n.toLocaleString('en-US') : '';
};

/* ─── Exceptions vocabulary (same words as the phone app) ───────────── */

export const EXCEPTION_TYPES: Record<string, { label: string; title: string; tone: Tone }> = {
  cancellation: { label: 'Cancellations', title: 'Job cancelled', tone: 'error' },
  dispute: { label: 'Disputes', title: 'Payment disputed', tone: 'warning' },
  reversal: { label: 'Reversals', title: 'Payment reversed', tone: 'primary' },
  correction: { label: 'Corrections', title: 'Price corrected', tone: 'info' },
  handover: { label: 'Handovers', title: 'Finished by another worker', tone: 'neutral' },
  unverified: { label: 'Unverified', title: 'Paid without the app', tone: 'info' },
};

export const UNVERIFIED_REASON: Record<string, string> = {
  dead_phone: "Customer's phone was dead",
  no_app: 'Customer had no app or code',
  app_error: 'App error while scanning',
};

export const HANDOVER_REASON: Record<string, string> = {
  starter_off_shift: 'Starter had gone off shift',
  starter_on_break: 'Starter was on break',
  starter_phone_unusable: "Starter's phone was unusable",
  starter_left_for_day: 'Starter had left for the day',
  other: 'Other reason',
};

export function exceptionDetail(e: any): string {
  switch (e.exception_type) {
    case 'unverified':
      return UNVERIFIED_REASON[e.unverified_reason] || 'No reason recorded';
    case 'cancellation':
      return e.cancel_reason ? reasonText(e.cancel_reason) : 'Cancelled after the wash started';
    case 'dispute':
      return e.dispute_reason || 'Customer disputed the payment';
    case 'reversal':
      return e.reverse_reason || 'Payment undone';
    case 'handover':
      return HANDOVER_REASON[e.handover_reason] || reasonText(e.handover_reason);
    case 'correction':
      return 'Car type or service changed after payment';
    default:
      return '';
  }
}

export function reasonText(s?: string | null) {
  if (!s) return '';
  return s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

/* ─── CSV ────────────────────────────────────────────────────────────── */

/** A table column that also knows its plain value for the CSV download. */
export type CsvColumn<T> = Column<T> & { csv?: (row: T) => unknown };

function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const cols = columns.filter((c) => c.csv);
  const head = cols.map((c) => csvCell(typeof c.header === 'string' ? c.header : c.key)).join(',');
  const body = rows.map((r) => cols.map((c) => csvCell(c.csv!(r))).join(','));
  return [head, ...body].join('\r\n');
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CsvButton<T>({ rows, columns, filename }: { rows: T[]; columns: CsvColumn<T>[]; filename: string }) {
  return (
    <Button
      variant="secondary"
      size="sm"
      icon={<Download className="size-4" />}
      disabled={!rows.length}
      onClick={() => downloadCsv(filename, toCsv(rows, columns))}
    >
      Download CSV
    </Button>
  );
}

/** A card holding one report table with a CSV button in its header. */
export function TableCard<T>({
  title,
  sub,
  rows,
  columns,
  rowKey,
  filename,
  loading,
  error,
  onRetry,
  onRowClick,
  empty,
  maxHeight,
  className,
  extra,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  rows: T[];
  columns: CsvColumn<T>[];
  rowKey: (row: T, i: number) => string;
  filename: string;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  onRowClick?: (row: T) => void;
  empty?: React.ReactNode;
  maxHeight?: number;
  className?: string;
  extra?: React.ReactNode;
}) {
  return (
    <Card className={className}>
      <CardHeader
        title={title}
        sub={sub}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {extra}
            <CsvButton rows={rows} columns={columns} filename={filename} />
          </div>
        }
      />
      {loading ? (
        <div className="space-y-2 px-5 pb-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-9" />
          ))}
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : (
        <DataTable
          rows={rows}
          columns={columns}
          rowKey={rowKey}
          onRowClick={onRowClick}
          maxHeight={maxHeight}
          empty={empty ?? <div className="px-5 pb-6 text-sm text-ink-500">Nothing in this period.</div>}
        />
      )}
    </Card>
  );
}

/* ─── Column helpers for report tables ────────────────────────────────── */

export function textCol<T = any>(key: string, header: string, get: (r: T) => unknown, bold?: boolean): CsvColumn<T> {
  return {
    key,
    header,
    render: (r) => {
      const v = get(r);
      const s = v === null || v === undefined || v === '' ? '—' : String(v);
      return bold ? <span className="font-semibold">{s}</span> : s;
    },
    sort: (r) => String(get(r) ?? ''),
    csv: get,
  };
}

export function numCol<T = any>(
  key: string,
  header: string,
  get: (r: T) => unknown,
  fmt: (v: unknown) => string = (v) => Math.round(Number(v) || 0).toLocaleString('en-US'),
): CsvColumn<T> {
  return {
    key,
    header,
    align: 'right',
    render: (r) => fmt(get(r)),
    sort: (r) => Number(get(r)) || 0,
    csv: (r) => Number(get(r)) || 0,
  };
}
