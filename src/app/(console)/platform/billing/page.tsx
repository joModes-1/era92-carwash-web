'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Banknote, CreditCard, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { ago, count, num, phoneDisplay, ugx, ugxShort } from '@/lib/format';
import { Bars } from '@/components/charts';
import {
  Card,
  CardHeader,
  Chip,
  DataTable,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  StatCard,
  Tabs,
  type Column,
} from '@/components/ui';
import { billingMeta, dayLabel, dueLabel, isOverdue } from '@/features/platform/meta';

type Tab = 'chase' | 'trial' | 'paying' | 'paid';

const monthLabel = (m: string) => {
  const [y, mm] = m.split('-');
  return new Date(Date.UTC(Number(y), Number(mm) - 1, 15)).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
};

/** What the platform earns: subscriptions, who owes, who is on trial. */
export default function BillingPage() {
  const router = useRouter();
  const summary = useApi<any>(['billing-summary'], api.billingSummary);
  const orgs = useApi<any[]>(['platform-orgs'], api.platformOrgs);
  const [tab, setTab] = useState<Tab>('chase');

  const s = summary.data?.summary || {};
  const all = orgs.data || [];
  // needs_attention carries no contact details — borrow them from the org list.
  const chase = ((summary.data?.needs_attention || []) as any[]).map((a) => {
    const o = all.find((x) => x.id === a.id);
    return { ...a, phone: o?.phone, contact_name: o?.contact_name };
  });
  const trial = all.filter((o) => o.billing_status === 'trial');
  const paying = all.filter((o) => o.billing_status === 'active');
  const paid = all
    .filter((o) => o.last_paid_at)
    .sort((x, y) => String(y.last_paid_at).localeCompare(String(x.last_paid_at)));
  const overdueCount = Math.max(num(s.past_due_orgs), all.filter(isOverdue).length);
  const onboarding = ((summary.data?.onboarding || []) as any[]).map((m) => ({
    month: monthLabel(m.month),
    collected: num(m.collected_ugx),
    onboarded: num(m.onboarded),
  }));

  const open = (r: any) => router.push(`/platform/orgs/view/?id=${r.id}`);
  const nameCol: Column<any> = {
    key: 'name',
    header: 'Organisation',
    render: (r) => (
      <div>
        <div className="font-semibold text-ink-900">{r.name}</div>
        {r.contact_name && <div className="text-[12px] text-ink-500">{r.contact_name}</div>}
      </div>
    ),
  };
  const planCol: Column<any> = {
    key: 'plan',
    header: 'Plan',
    render: (r) => (r.plan_name ? `${r.plan_name} · ${ugx(r.plan_price_ugx)}` : <span className="text-ink-500">No plan</span>),
  };
  const statusCol: Column<any> = {
    key: 'status',
    header: 'Billing',
    render: (r) => (
      <Chip tone={isOverdue(r) ? 'error' : billingMeta(r.billing_status).tone}>
        {isOverdue(r) && r.billing_status !== 'past_due' ? 'Overdue' : billingMeta(r.billing_status).label}
      </Chip>
    ),
  };
  const dueCol: Column<any> = {
    key: 'due',
    header: 'Renewal',
    align: 'right',
    sort: (r) => (r.days_to_due == null ? 99999 : num(r.days_to_due)),
    render: (r) => {
      const d = dueLabel(r.days_to_due);
      return (
        <div>
          <div>{r.next_due_at ? dayLabel(r.next_due_at) : '—'}</div>
          <div className={d.tone === 'error' ? 'text-[12px] font-semibold text-error-text' : d.tone === 'warning' ? 'text-[12px] font-semibold text-warning-text' : 'text-[12px] text-ink-500'}>
            {d.label}
          </div>
        </div>
      );
    },
  };

  const loading = summary.isLoading || orgs.isLoading;

  return (
    <div>
      <PageHeader title="Billing" sub="What the platform earns from the businesses on it" />

      {summary.error ? (
        <Card>
          <ErrorState error={summary.error} onRetry={summary.refetch} />
        </Card>
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {summary.isLoading ? (
            Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[132px] rounded-[18px]" />)
          ) : (
            <>
              <StatCard
                label="Monthly recurring revenue"
                value={ugx(s.mrr_ugx)}
                hint={`From ${count(s.paying_orgs)} paying organisation${num(s.paying_orgs) === 1 ? '' : 's'}`}
                icon={<CreditCard className="size-5" />}
                tone="primary"
              />
              <StatCard
                label="Collected this month"
                value={ugx(s.collected_this_month)}
                hint={`${count(s.onboarded_this_month)} new this month`}
                icon={<Banknote className="size-5" />}
                tone="success"
              />
              <StatCard
                label="Collected all time"
                value={ugxShort(s.collected_all_time)}
                hint={ugx(s.collected_all_time)}
                icon={<Wallet className="size-5" />}
                tone="info"
              />
              <StatCard
                label="Overdue"
                value={count(overdueCount)}
                hint={`${count(s.trial_orgs)} on trial · ${count(s.cancelled_orgs)} cancelled`}
                icon={<AlertTriangle className="size-5" />}
                tone={overdueCount ? 'error' : 'success'}
                onClick={() => setTab('chase')}
              />
            </>
          )}
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Collected, last 6 months" sub="Subscription payments recorded per month" />
          <div className="px-3 pb-4">
            {summary.isLoading ? (
              <Skeleton className="mx-2 h-[220px]" />
            ) : (
              <Bars
                height={220}
                data={onboarding}
                x="month"
                y="collected"
                name="Collected"
                format={(v) => ugx(v)}
                yFormat={(v) => ugxShort(v).replace('UGX ', '')}
              />
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="Tenancy" sub="Organisations by billing status" />
          <div className="space-y-1 px-5 pb-5">
            <Row label="Paying" value={<Chip tone="success">{count(s.paying_orgs)} paying</Chip>} />
            <Row label="On trial" value={<Chip tone="info">{count(s.trial_orgs)} on trial</Chip>} />
            <Row label="Past due" value={<Chip tone={num(s.past_due_orgs) ? 'error' : 'neutral'}>{count(s.past_due_orgs)} past due</Chip>} />
            <Row label="Cancelled" value={<Chip tone="neutral">{count(s.cancelled_orgs)} cancelled</Chip>} />
            <Row label="Total" value={<b className="tnum">{count(s.total_orgs)}</b>} />
            <div className="pt-3 text-[12px] font-semibold text-ink-500">New organisations per month</div>
            <div className="flex items-end justify-between gap-2 pt-1">
              {onboarding.map((m) => (
                <div key={m.month} className="flex-1 text-center">
                  <div className="tnum text-[15px] font-bold text-ink-900">{m.onboarded}</div>
                  <div className="text-[11px] text-ink-500">{m.month}</div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <div className="px-5 pt-4">
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'chase', label: 'Needs chasing', count: chase.length },
              { value: 'trial', label: 'On trial', count: trial.length },
              { value: 'paying', label: 'Paying', count: paying.length },
              { value: 'paid', label: 'Recently paid', count: paid.length },
            ]}
          />
        </div>
        {orgs.error ? (
          <ErrorState error={orgs.error} onRetry={orgs.refetch} />
        ) : loading ? (
          <Skeleton className="mx-5 mb-5 h-40" />
        ) : tab === 'chase' ? (
          <DataTable
            rows={chase}
            rowKey={(r) => r.id}
            onRowClick={open}
            empty={<EmptyState title="Nobody to chase" sub="No organisation is overdue or due in the next 7 days." />}
            columns={[
              nameCol,
              planCol,
              statusCol,
              {
                key: 'phone',
                header: 'Phone',
                render: (r) =>
                  r.phone ? (
                    <a href={`tel:${r.phone}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-violet-600 hover:underline tnum">
                      {phoneDisplay(r.phone)}
                    </a>
                  ) : (
                    <span className="text-ink-500">—</span>
                  ),
              },
              dueCol,
            ]}
          />
        ) : tab === 'trial' ? (
          <DataTable
            rows={trial}
            rowKey={(r) => r.id}
            onRowClick={open}
            empty={<EmptyState title="No organisations on trial" />}
            columns={[
              nameCol,
              planCol,
              {
                key: 'trial',
                header: 'Trial ends',
                render: (r) => (r.trial_ends_at ? dayLabel(r.trial_ends_at) : <span className="text-ink-500">Not set</span>),
              },
              { key: 'branches', header: 'Branches', align: 'right', render: (r) => count(r.branch_count) },
              { key: 'month', header: 'Taken this month', align: 'right', render: (r) => ugx(r.gross_this_month) },
              { key: 'joined', header: 'Joined', align: 'right', render: (r) => dayLabel(r.created_at) },
            ]}
          />
        ) : tab === 'paying' ? (
          <DataTable
            rows={paying}
            rowKey={(r) => r.id}
            onRowClick={open}
            empty={<EmptyState title="No paying organisations yet" />}
            columns={[
              nameCol,
              planCol,
              statusCol,
              { key: 'paid', header: 'Paid to date', align: 'right', sort: (r) => num(r.paid_total_ugx), render: (r) => ugx(r.paid_total_ugx) },
              dueCol,
            ]}
          />
        ) : (
          <DataTable
            rows={paid}
            rowKey={(r) => r.id}
            onRowClick={open}
            empty={<EmptyState title="No payments recorded yet" sub="Record a payment from an organisation's page." />}
            columns={[
              nameCol,
              planCol,
              {
                key: 'last',
                header: 'Last payment recorded',
                render: (r) => (
                  <div>
                    <div>{dayLabel(r.last_paid_at)}</div>
                    <div className="text-[12px] text-ink-500">{ago(r.last_paid_at)}</div>
                  </div>
                ),
              },
              { key: 'total', header: 'Paid to date', align: 'right', sort: (r) => num(r.paid_total_ugx), render: (r) => <b>{ugx(r.paid_total_ugx)}</b> },
              dueCol,
            ]}
          />
        )}
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line-soft py-2 last:border-0">
      <span className="text-[13px] text-ink-600">{label}</span>
      {value}
    </div>
  );
}
