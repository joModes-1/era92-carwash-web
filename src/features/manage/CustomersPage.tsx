'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, UserCog } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/query';
import { count, dateTime, num, phoneDisplay, shortDate } from '@/lib/format';
import {
  Avatar,
  Button,
  Card,
  Chip,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Notice,
  PageHeader,
  SearchInput,
  Segmented,
  SidePanel,
  Skeleton,
  Textarea,
} from '@/components/ui';
import { InfoRow, PanelSection, digitsOnly } from './common';

const PAGE = 25;

/** Every customer of the organisation, searched and paged on the server. */
export function CustomersPage() {
  const [query, setQuery] = useState('');
  const [q, setQ] = useState('');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<any | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setQ(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const list = useApi(['clients', q, offset], () => api.searchClients(q || undefined, PAGE, offset));
  const rows = ((list.data?.clients || []) as any[]) || [];
  const total = num(list.data?.total);
  // Prefer the fresh row after an adjustment; fall back to the one clicked.
  const current = selected ? rows.find((r) => r.id === selected.id) || selected : null;

  return (
    <div>
      <PageHeader
        title="Customers"
        sub={list.data ? `${count(total)} customer${total === 1 ? '' : 's'}${q ? ` matching “${q}”` : ''}` : undefined}
        actions={
          <SearchInput
            value={query}
            onChange={(v) => {
              setQuery(v);
              setOffset(0);
            }}
            placeholder="Search by name or phone"
            className="w-72"
          />
        }
      />

      <Card>
        {list.isLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 10 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : list.error ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : (
          <DataTable
            rows={rows}
            rowKey={(r) => r.id}
            onRowClick={(r) => setSelected(r)}
            empty={
              <EmptyState
                icon={<UserCog className="size-6" />}
                title={q ? 'Nobody matches' : 'No customers yet'}
                sub={q ? 'Try part of a name or phone number.' : 'Customers appear here after their first booking.'}
              />
            }
            columns={[
              {
                key: 'name',
                header: 'Customer',
                render: (r) => (
                  <div className="flex items-center gap-3">
                    <Avatar name={r.full_name} size={30} />
                    <span className="font-semibold">{r.full_name || 'Customer'}</span>
                    {r.status !== 'active' && <Chip tone="neutral">{r.status === 'deleted' ? 'Deleted' : 'Inactive'}</Chip>}
                  </div>
                ),
              },
              { key: 'phone', header: 'Phone', render: (r) => <span className="tnum">{phoneDisplay(r.phone)}</span> },
              {
                key: 'balance',
                header: 'Points balance',
                align: 'right',
                sort: (r) => num(r.points_balance),
                render: (r) => <b>{count(r.points_balance)}</b>,
              },
              {
                key: 'earned',
                header: 'Lifetime earned',
                align: 'right',
                sort: (r) => num(r.points_lifetime_earned),
                render: (r) => count(r.points_lifetime_earned),
              },
              {
                key: 'washes',
                header: 'Paid washes',
                align: 'right',
                sort: (r) => num(r.settled_washes),
                render: (r) => count(r.settled_washes),
              },
              {
                key: 'joined',
                header: 'Joined',
                align: 'right',
                sort: (r) => new Date(r.created_at).getTime(),
                render: (r) => <span className="text-ink-600">{shortDate(r.created_at)}</span>,
              },
            ]}
          />
        )}
        {total > 0 && (
          <div className="flex items-center justify-between gap-3 border-t border-line-soft px-5 py-3 text-[13px] text-ink-600">
            <span className="tnum">
              {count(offset + 1)}–{count(Math.min(offset + PAGE, total))} of {count(total)}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                icon={<ChevronLeft className="size-4" />}
                disabled={offset === 0 || list.isFetching}
                onClick={() => setOffset(Math.max(0, offset - PAGE))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={offset + PAGE >= total || list.isFetching}
                onClick={() => setOffset(offset + PAGE)}
              >
                Next <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      <SidePanel open={!!current} onClose={() => setSelected(null)} title={current?.full_name || 'Customer'} sub={current ? phoneDisplay(current.phone) : undefined}>
        {current && <CustomerDetail key={current.id} client={current} />}
      </SidePanel>
    </div>
  );
}

function CustomerDetail({ client }: { client: any }) {
  const [dir, setDir] = useState<'add' | 'remove'>('add');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const balance = num(client.points_balance);
  const pts = Number(amount || 0);

  const adjust = useAction(() => api.adjustClientPoints(client.id, dir === 'add' ? pts : -pts, reason.trim()), {
    invalidate: [['clients']],
    success: `${client.full_name || 'Customer'}'s points updated`,
    onSuccess: () => {
      setAmount('');
      setReason('');
    },
  });

  const submit = () => {
    if (!pts) return setError('Enter how many points to add or remove.');
    if (dir === 'remove' && pts > balance) return setError(`They only have ${count(balance)} points.`);
    if (reason.trim().length < 3) return setError('Say why — it is kept in the audit log.');
    setError(null);
    adjust.mutate();
  };

  return (
    <div>
      <div className="mb-6 grid grid-cols-3 gap-3">
        <Stat label="Points balance" value={count(balance)} />
        <Stat label="Lifetime earned" value={count(client.points_lifetime_earned)} />
        <Stat label="Paid washes" value={count(client.settled_washes)} />
      </div>

      <PanelSection title="Adjust points">
        <div className="space-y-4">
          <Segmented
            value={dir}
            onChange={setDir}
            options={[
              { value: 'add', label: 'Add points' },
              { value: 'remove', label: 'Remove points' },
            ]}
          />
          <Field label="Points" hint={pts ? `New balance: ${count(dir === 'add' ? balance + pts : balance - pts)} points` : undefined}>
            <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(digitsOnly(e.target.value))} placeholder="e.g. 50" className="max-w-40 tnum" />
          </Field>
          <Field label="Reason" hint="Kept in the audit log with your name">
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="e.g. Goodwill for a delayed wash" className="min-h-20" />
          </Field>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex justify-end">
            <Button onClick={submit} loading={adjust.isPending} variant={dir === 'remove' ? 'danger' : 'primary'}>
              {dir === 'add' ? 'Add points' : 'Remove points'}
            </Button>
          </div>
        </div>
      </PanelSection>

      <PanelSection title="Details">
        <InfoRow label="Phone">{phoneDisplay(client.phone)}</InfoRow>
        <InfoRow label="Status">{client.status === 'active' ? 'Active' : client.status}</InfoRow>
        <InfoRow label="Joined">{dateTime(client.created_at)}</InfoRow>
        <InfoRow label="Lifetime washes">{count(client.lifetime_washes)}</InfoRow>
      </PanelSection>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-ink-25 px-3 py-2.5">
      <div className="text-[12px] text-ink-500">{label}</div>
      <div className="tnum mt-0.5 text-lg font-bold text-ink-900">{value}</div>
    </div>
  );
}
