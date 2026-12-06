'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { count, dateTime, titleCase } from '@/lib/format';
import { RangePicker, useRange } from '@/components/filters';
import { Avatar, Button, Chip, PageHeader, Select, SidePanel } from '@/components/ui';
import { WashPanel } from './WashPanel';
import { TableCard, type CsvColumn } from './shared';

const PAGE = 50;

/** Plain-words names for the actions the server writes to the audit log. */
const ACTIONS: Record<string, string> = {
  reverse: 'Wash reversed',
  correct: 'Wash price corrected',
  resolve_dispute: 'Dispute resolved',
  'wallet.cash_handover': 'Cash received',
  'wallet.adjusted': 'Wallet adjusted',
  'price.update': 'Price changed',
  'price.delete': 'Branch price removed',
  'staff.created': 'Staff added',
  'staff.updated': 'Staff updated',
  'staff.suspended': 'Staff suspended',
  'staff.activated': 'Staff reactivated',
  'staff.pin_set': 'Staff PIN set',
  'client_points.adjusted': 'Customer points adjusted',
  'client_points_config.updated': 'Customer points settings changed',
  'worker_points_config.updated': 'Worker points settings changed',
  'dispatch_config.updated': 'Dispatch settings changed',
  'loyalty_config.updated': 'Loyalty settings changed',
  'exceptions.reviewed': 'Exceptions marked reviewed',
  'exceptions.dismissed': 'Exceptions dismissed',
  'org.created': 'Organisation created',
  'org.suspended': 'Organisation suspended',
  'org.activated': 'Organisation reactivated',
  'org.subscription_updated': 'Subscription changed',
  'org.payment_recorded': 'Subscription payment recorded',
  'orgadmin.created': 'Owner account added',
};

export function actionLabel(a?: string | null) {
  if (!a) return '';
  return ACTIONS[a] || titleCase(a.replace(/[._]/g, ' '));
}

const ENTITIES: Record<string, string> = {
  washes: 'Wash',
  staff_users: 'Staff',
  prices: 'Price',
  branch_prices: 'Branch price',
  clients: 'Customer',
  exception_reviews: 'Exceptions',
  dispatch_configs: 'Dispatch settings',
  worker_points_configs: 'Worker points settings',
  client_points_configs: 'Customer points settings',
  loyalty_configs: 'Loyalty settings',
  orgs: 'Organisation',
};

const entityLabel = (e?: string | null) => (e ? ENTITIES[e] || titleCase(e) : '—');

function short(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return s.length > 42 ? `${s.slice(0, 40)}…` : s;
}

const asObj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as any) : {});

/** Each key that changed, as "key: before → after". */
export function diffLines(before: unknown, after: unknown) {
  const b = asObj(before);
  const a = asObj(after);
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  const hasAfter = Object.keys(a).length > 0;
  const hasBefore = Object.keys(b).length > 0;
  return keys
    .filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k]))
    .map((k) => ({
      key: k,
      before: hasBefore ? short(b[k]) : null,
      after: hasAfter ? short(a[k]) : null,
    }));
}

function Diff({ before, after, max = 4 }: { before: unknown; after: unknown; max?: number }) {
  const lines = diffLines(before, after);
  if (!lines.length) return <span className="text-ink-500">—</span>;
  return (
    <div className="space-y-0.5 text-[12px] leading-5">
      {lines.slice(0, max).map((l) => (
        <div key={l.key} className="truncate">
          <span className="font-semibold text-ink-700">{titleCase(l.key)}:</span>{' '}
          {l.before !== null && <span className="text-ink-500 line-through decoration-ink-300">{l.before}</span>}
          {l.before !== null && l.after !== null && <span className="mx-1 text-ink-500">→</span>}
          {l.after !== null && <span className="font-medium text-ink-900">{l.after}</span>}
        </div>
      ))}
      {lines.length > max && <div className="text-ink-500">+{lines.length - max} more</div>}
    </div>
  );
}

/** Org admin's audit trail: who did what, with before → after. */
export function AuditLog() {
  const [range, setRange] = useRange('30');
  const [action, setAction] = useState('');
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<any>(null);
  const [washId, setWashId] = useState<string | null>(null);

  const q = useApi(['audit', range.from, range.to, action, offset], () =>
    api.getAuditLogs({ from: range.from, to: range.to, action: action || undefined, limit: PAGE, offset }),
  );
  const logs = (q.data?.logs || []) as any[];
  const total = Number(q.data?.total || 0);

  const actionOptions = [...new Set([...Object.keys(ACTIONS), ...logs.map((l) => l.action), ...(action ? [action] : [])])].sort((a, b) =>
    actionLabel(a).localeCompare(actionLabel(b)),
  );

  const columns: CsvColumn<any>[] = [
    {
      key: 'when',
      header: 'When',
      width: 140,
      render: (r) => <span className="whitespace-nowrap text-ink-600">{dateTime(r.created_at)}</span>,
      csv: (r) => r.created_at,
    },
    {
      key: 'who',
      header: 'Who',
      render: (r) => (
        <div className="flex items-center gap-2.5">
          <Avatar name={r.actor_name || '?'} size={28} />
          <div className="min-w-0">
            <div className="truncate font-semibold">{r.actor_name || 'System'}</div>
            {r.actor_type === 'platform' && <div className="text-[11px] text-ink-500">Platform support</div>}
          </div>
        </div>
      ),
      csv: (r) => r.actor_name,
    },
    {
      key: 'action',
      header: 'Action',
      render: (r) => <span className="font-semibold text-ink-900">{actionLabel(r.action)}</span>,
      csv: (r) => r.action,
    },
    {
      key: 'entity',
      header: 'On',
      render: (r) => (
        <div>
          <div>{entityLabel(r.entity)}</div>
          {r.entity_id && <div className="font-mono text-[11px] text-ink-500">{String(r.entity_id).slice(0, 8)}</div>}
        </div>
      ),
      csv: (r) => `${r.entity || ''}${r.entity_id ? `:${r.entity_id}` : ''}`,
    },
    {
      key: 'diff',
      header: 'Change',
      width: '38%',
      render: (r) => <Diff before={r.before} after={r.after} />,
      csv: (r) => JSON.stringify({ before: r.before, after: r.after }),
    },
  ];

  const page = Math.floor(offset / PAGE) + 1;
  const pages = Math.max(1, Math.ceil(total / PAGE));

  return (
    <div>
      <PageHeader
        title="Audit log"
        sub="Every change to money, prices, staff and settings, and who made it"
        actions={
          <>
            <div className="w-64">
              <Select
                value={action}
                onChange={(e) => {
                  setAction(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="">All actions</option>
                {actionOptions.map((a) => (
                  <option key={a} value={a}>
                    {actionLabel(a)}
                  </option>
                ))}
              </Select>
            </div>
            <RangePicker
              value={range}
              onChange={(r) => {
                setRange(r);
                setOffset(0);
              }}
            />
          </>
        }
      />

      <TableCard
        title={`${count(total)} ${total === 1 ? 'entry' : 'entries'}`}
        sub="Click an entry for the full record"
        filename={`audit-log-${range.from}-to-${range.to}-page-${page}`}
        rows={logs}
        columns={columns}
        rowKey={(r) => String(r.id)}
        loading={q.isLoading}
        error={q.error}
        onRetry={q.refetch}
        onRowClick={setOpen}
        empty={<div className="px-5 pb-6 text-sm text-ink-500">No changes recorded in this period.</div>}
      />

      <div className="mt-4 flex items-center justify-between px-1 text-[13px] text-ink-600">
        <span className="tnum">
          {total ? `Showing ${count(offset + 1)}–${count(Math.min(offset + PAGE, total))} of ${count(total)}` : ''}
        </span>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<ChevronLeft className="size-4" />}
            disabled={offset === 0 || q.isFetching}
            onClick={() => setOffset(Math.max(0, offset - PAGE))}
          >
            Newer
          </Button>
          <span className="tnum px-2">
            Page {page} of {pages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={offset + PAGE >= total || q.isFetching}
            onClick={() => setOffset(offset + PAGE)}
          >
            Older
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>

      <SidePanel
        open={!!open}
        onClose={() => setOpen(null)}
        width={560}
        title={open ? actionLabel(open.action) : ''}
        sub={open ? `${open.actor_name || 'System'} · ${dateTime(open.created_at)}` : undefined}
        footer={
          open?.entity === 'washes' && open.entity_id ? (
            <Button variant="secondary" icon={<ExternalLink className="size-4" />} onClick={() => setWashId(open.entity_id)}>
              Open the wash
            </Button>
          ) : undefined
        }
      >
        {open && (
          <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
              <Chip tone="primary">{entityLabel(open.entity)}</Chip>
              <Chip>{open.action}</Chip>
            </div>
            {open.entity_id && (
              <div className="text-[13px] text-ink-600">
                Record <span className="font-mono text-ink-900">{open.entity_id}</span>
              </div>
            )}
            <div>
              <div className="mb-2 text-[12px] font-bold uppercase tracking-wide text-ink-500">What changed</div>
              <Diff before={open.before} after={open.after} max={50} />
            </div>
            <JsonBlock title="Before" value={open.before} />
            <JsonBlock title="After" value={open.after} />
          </div>
        )}
      </SidePanel>

      <WashPanel washId={washId} onClose={() => setWashId(null)} />
    </div>
  );
}

function JsonBlock({ title, value }: { title: string; value: unknown }) {
  const empty = !value || (typeof value === 'object' && Object.keys(value as object).length === 0);
  return (
    <div>
      <div className="mb-2 text-[12px] font-bold uppercase tracking-wide text-ink-500">{title}</div>
      {empty ? (
        <div className="text-[13px] text-ink-500">Nothing recorded</div>
      ) : (
        <pre className="scroll-thin overflow-auto rounded-xl bg-ink-25 p-3 font-mono text-[12px] leading-5 text-ink-800">
          {JSON.stringify(value, null, 2)}
        </pre>
      )}
    </div>
  );
}
