'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarClock, Car, Gift, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { count, dateTime, num, ugx, washStatusLabel, washStatusTone } from '@/lib/format';
import { Button, Card, Chip, DataTable, EmptyState, ErrorState, PageHeader, Segmented, Skeleton, StatCard } from '@/components/ui';
import { ArtImage } from '@/features/client/art';
import { PayDialog } from '@/features/client/PayDialog';
import { ReceiptPanel, paymentLabel } from '@/features/client/ReceiptPanel';

type Filter = 'all' | 'settled' | 'open' | 'cancelled';
const OPEN = ['requested', 'in_progress', 'ready'];

/** Every wash this client has booked, newest first; a row opens its receipt. */
export default function ClientWashes() {
  const router = useRouter();
  const history = useApi(['client', 'history'], api.clientHistory);
  const [filter, setFilter] = useState<Filter>('all');
  const [receipt, setReceipt] = useState<any>(null);
  const [paying, setPaying] = useState<any>(null);

  const rows = (history.data || []) as any[];
  const shown = rows.filter((r) =>
    filter === 'all' ? true : filter === 'open' ? OPEN.includes(r.status) : filter === 'cancelled' ? ['cancelled', 'reversed'].includes(r.status) : r.status === filter,
  );
  const settled = rows.filter((r) => r.status === 'settled');
  const spent = settled.reduce((t, r) => t + num(r.amount_ugx), 0);
  const free = rows.filter((r) => r.is_redemption && r.status === 'settled').length;
  const pointsSaved = settled.reduce((t, r) => t + num(r.points_value_ugx), 0);

  return (
    <div>
      <PageHeader
        title="My washes"
        sub="Your last 50 washes. Click one to see its receipt."
        actions={
          <Button icon={<CalendarClock className="size-4" />} onClick={() => router.push('/client/book/')}>
            Book a wash
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {history.isLoading ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[120px] rounded-[18px]" />)
        ) : (
          <>
            <StatCard label="Paid washes" value={count(settled.length)} icon={<Car className="size-5" />} tone="primary" />
            <StatCard label="Spent" value={ugx(spent)} icon={<Wallet className="size-5" />} tone="info" />
            <StatCard label="Saved with points" value={ugx(pointsSaved)} icon={<Gift className="size-5" />} tone="warning" />
            <StatCard label="Free washes" value={count(free)} icon={<Gift className="size-5" />} tone="success" />
          </>
        )}
      </div>

      <Card className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3">
          <h3 className="text-[15px] font-bold text-ink-900">History</h3>
          <Segmented
            size="sm"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All' },
              { value: 'open', label: 'On the go' },
              { value: 'settled', label: 'Paid' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
          />
        </div>
        {history.isLoading ? (
          <div className="space-y-2 px-5 pb-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-11" />
            ))}
          </div>
        ) : history.error ? (
          <ErrorState error={history.error} onRetry={history.refetch} />
        ) : (
          <DataTable
            rows={shown}
            rowKey={(r) => r.id}
            onRowClick={setReceipt}
            empty={<EmptyState title={rows.length ? 'Nothing in this view' : 'No washes yet'} sub={rows.length ? 'Try another filter.' : 'Book your first wash and it shows up here.'} />}
            columns={[
              {
                key: 'date',
                header: 'Date',
                render: (r) => <span className="tnum whitespace-nowrap text-ink-600">{dateTime(r.settled_at || r.started_at || r.requested_at)}</span>,
                sort: (r) => r.settled_at || r.started_at || r.requested_at || '',
              },
              {
                key: 'svc',
                header: 'Wash',
                render: (r) => (
                  <div className="flex items-center gap-3">
                    <ArtImage name={r.service_name} className="h-8 w-11 shrink-0" />
                    <span className="font-semibold">{r.service_name}</span>
                  </div>
                ),
              },
              { key: 'car', header: 'Car type', render: (r) => r.vehicle_class_name },
              { key: 'job', header: 'Job no', render: (r) => <span className="tnum font-semibold text-ink-700">{r.job_no || '—'}</span> },
              {
                key: 'status',
                header: 'Status',
                render: (r) => (
                  <Chip tone={washStatusTone(r.status)} dot>
                    {washStatusLabel(r.status)}
                  </Chip>
                ),
              },
              { key: 'paid', header: 'Paid with', render: (r) => <span className="text-ink-600">{r.status === 'settled' ? paymentLabel(r.payment_method) : '—'}</span> },
              { key: 'receipt', header: 'Receipt no', render: (r) => <span className="tnum text-ink-600">{r.receipt_no || '—'}</span> },
              {
                key: 'amt',
                header: 'Amount',
                align: 'right',
                render: (r) => <b>{r.is_redemption ? 'Free' : ugx(r.status === 'settled' ? r.amount_ugx : r.quoted_amount_ugx)}</b>,
                sort: (r) => num(r.amount_ugx ?? r.quoted_amount_ugx),
              },
            ]}
          />
        )}
      </Card>

      <ReceiptPanel
        wash={receipt}
        onClose={() => setReceipt(null)}
        onPay={(w) => {
          setReceipt(null);
          setPaying(w);
        }}
      />
      <PayDialog
        wash={paying}
        open={!!paying}
        onClose={() => {
          setPaying(null);
          history.refetch();
        }}
      />
    </div>
  );
}
