'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2, Car, CreditCard, LifeBuoy, Store, TrendingUp, UserCog, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/query';
import { ago, count, num, shortDate, ugx, ugxShort } from '@/lib/format';
import { TrendArea } from '@/components/charts';
import {
  Card,
  CardHeader,
  Chip,
  DataTable,
  ErrorState,
  PageHeader,
  RankedBars,
  Skeleton,
  StatCard,
} from '@/components/ui';
import { billingMeta, dayLabel, isOverdue, orgStatus } from '@/features/platform/meta';
import { PayoutBalanceCard } from '@/features/platform/PayoutBalanceCard';

/** The platform admin's home: every business on the system at a glance. */
export default function PlatformOverview() {
  const { actor } = useAuth();
  const router = useRouter();
  const stats = useApi(['platform-stats'], api.platformStats, { poll: 60_000 });
  const billing = useApi(['billing-summary'], api.billingSummary);
  const orgs = useApi<any[]>(['platform-orgs'], api.platformOrgs);

  const s = stats.data || {};
  const b = billing.data?.summary || {};
  const thisMonth = num(s.gross_this_month);
  const lastMonth = num(s.gross_last_month);
  const trendRows = ((s.trend || []) as any[]).map((d) => ({
    day: shortDate(d.day + 'T12:00:00Z'),
    gross: num(d.gross_ugx),
    washes: num(d.washes),
  }));
  const recent = [...(orgs.data || [])]
    .sort((x, y) => String(y.created_at).localeCompare(String(x.created_at)))
    .slice(0, 8);
  const overdueCount = Math.max(num(b.past_due_orgs), (orgs.data || []).filter(isOverdue).length);

  return (
    <div>
      <PageHeader
        title={`Hello, ${(actor?.full_name || '').split(' ')[0] || 'there'}`}
        sub="Every business on era92 Carwash, right now."
      />

      {stats.error ? (
        <Card>
          <ErrorState error={stats.error} onRetry={stats.refetch} />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {stats.isLoading ? (
              Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[132px] rounded-[18px]" />)
            ) : (
              <>
                <StatCard
                  label="Organisations"
                  value={count(s.total_orgs)}
                  hint={`${count(s.active_orgs)} active · ${count(s.suspended_orgs)} suspended`}
                  icon={<Building2 className="size-5" />}
                  tone="primary"
                  onClick={() => router.push('/platform/orgs/')}
                />
                <StatCard
                  label="Taken this month"
                  value={ugxShort(thisMonth)}
                  hint={`${ugx(lastMonth)} last month`}
                  icon={<TrendingUp className="size-5" />}
                  tone="success"
                />
                <StatCard
                  label="Washes today"
                  value={count(s.washes_today)}
                  hint={`${ugx(s.gross_today)} taken · ${count(s.washes_this_month)} this month`}
                  icon={<Car className="size-5" />}
                  tone="info"
                />
                <StatCard
                  label="Monthly subscriptions"
                  value={billing.isLoading ? '…' : ugx(b.mrr_ugx)}
                  hint={`${count(b.paying_orgs)} paying · ${count(b.trial_orgs)} on trial`}
                  icon={<CreditCard className="size-5" />}
                  tone="warning"
                  onClick={() => router.push('/platform/billing/')}
                />
              </>
            )}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {stats.isLoading ? (
              Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[110px] rounded-[18px]" />)
            ) : (
              <>
                <StatCard label="Active branches" value={count(s.active_branches)} icon={<Store className="size-5" />} tone="neutral" />
                <StatCard label="Active staff" value={count(s.active_staff)} icon={<Users className="size-5" />} tone="neutral" />
                <StatCard label="Customers" value={count(s.total_clients)} icon={<UserCog className="size-5" />} tone="neutral" />
                <StatCard
                  label="Open support reports"
                  value={count(s.open_issues)}
                  hint="Across every organisation"
                  icon={<LifeBuoy className="size-5" />}
                  tone={num(s.open_issues) ? 'error' : 'success'}
                  onClick={() => router.push('/platform/support/')}
                />
              </>
            )}
          </div>
        </>
      )}

      <PayoutBalanceCard />

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Takings, last 14 days" sub="Paid washes per day, all organisations together" />
          <div className="px-3 pb-4">
            {stats.isLoading ? (
              <Skeleton className="mx-2 h-[260px]" />
            ) : (
              <TrendArea
                data={trendRows}
                x="day"
                series={[{ key: 'gross', name: 'Takings' }]}
                format={(v) => ugx(v)}
                yFormat={(v) => ugxShort(v).replace('UGX ', '')}
              />
            )}
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Billing"
            sub="What the platform earns"
            action={
              <Link href="/platform/billing/" className="text-[13px] font-semibold text-violet-600 hover:underline">
                Open billing
              </Link>
            }
          />
          <div className="space-y-1 px-5 pb-5">
            {billing.error ? (
              <ErrorState error={billing.error} onRetry={billing.refetch} />
            ) : (
              <>
                <Figure label="Monthly recurring revenue" value={ugx(b.mrr_ugx)} />
                <Figure label="Collected this month" value={ugx(b.collected_this_month)} />
                <Figure label="Collected all time" value={ugx(b.collected_all_time)} />
                <Figure
                  label="Overdue organisations"
                  value={
                    <Chip tone={overdueCount ? 'error' : 'success'}>
                      {overdueCount ? `${overdueCount} overdue` : 'None overdue'}
                    </Chip>
                  }
                />
                <Figure label="On trial" value={count(b.trial_orgs)} />
                <Figure label="New this month" value={count(b.onboarded_this_month)} />
              </>
            )}
          </div>
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="Busiest this month" sub="Takings by organisation" />
          <div className="px-5 pb-5">
            {stats.isLoading ? (
              <Skeleton className="h-32" />
            ) : (
              <RankedBars
                items={((s.top_orgs || []) as any[]).map((o) => ({
                  label: o.name,
                  value: num(o.gross_ugx),
                  sub: `${count(o.washes)} washes · ${count(o.branch_count)} branches`,
                }))}
                format={(v) => ugx(v)}
              />
            )}
          </div>
        </Card>
        <Card>
          <CardHeader title="Right now" sub="Live across every branch" />
          <div className="space-y-1 px-5 pb-5">
            <Figure label="Cars being washed or waiting" value={count(s.open_jobs)} />
            <Figure
              label="Washes under review"
              value={<Chip tone={num(s.disputed_jobs) ? 'warning' : 'success'}>{count(s.disputed_jobs)} disputed</Chip>}
            />
            <Figure label="Cash held by attendants" value={ugx(s.cash_with_workers)} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Gone quiet" sub="No washes recently — worth a call" />
          <div className="px-5 pb-5">
            {((s.quiet_orgs || []) as any[]).length === 0 ? (
              <div className="text-sm text-ink-500">Every organisation has been active.</div>
            ) : (
              <ul className="space-y-1">
                {((s.quiet_orgs || []) as any[]).map((o) => (
                  <li key={o.id}>
                    <Link
                      href={`/platform/orgs/view/?id=${o.id}`}
                      className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 hover:bg-ink-25"
                    >
                      <span className="font-semibold text-ink-800">{o.name}</span>
                      <span className="text-[12px] text-ink-500">
                        {o.last_activity_at ? `Last wash ${ago(o.last_activity_at)}` : 'Never washed a car'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader
          title="Newest organisations"
          sub="Click one to open it"
          action={
            <Link href="/platform/orgs/" className="text-[13px] font-semibold text-violet-600 hover:underline">
              All organisations
            </Link>
          }
        />
        {orgs.error ? (
          <ErrorState error={orgs.error} onRetry={orgs.refetch} />
        ) : orgs.isLoading ? (
          <Skeleton className="mx-5 mb-5 h-40" />
        ) : (
          <DataTable
            rows={recent}
            rowKey={(r) => r.id}
            onRowClick={(r) => router.push(`/platform/orgs/view/?id=${r.id}`)}
            columns={[
              {
                key: 'name',
                header: 'Organisation',
                render: (r) => (
                  <div>
                    <div className="font-semibold text-ink-900">{r.name}</div>
                    <div className="text-[12px] text-ink-500">/{r.slug}</div>
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (r) => <Chip tone={orgStatus(r.status).tone} dot>{orgStatus(r.status).label}</Chip>,
              },
              {
                key: 'billing',
                header: 'Billing',
                render: (r) => <Chip tone={billingMeta(r.billing_status).tone}>{billingMeta(r.billing_status).label}</Chip>,
              },
              { key: 'plan', header: 'Plan', render: (r) => r.plan_name || <span className="text-ink-500">No plan</span> },
              { key: 'branches', header: 'Branches', align: 'right', render: (r) => count(r.branch_count) },
              { key: 'month', header: 'Taken this month', align: 'right', render: (r) => ugx(r.gross_this_month) },
              { key: 'created', header: 'Joined', align: 'right', render: (r) => dayLabel(r.created_at) },
            ]}
          />
        )}
      </Card>
    </div>
  );
}

function Figure({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line-soft py-2.5 last:border-0">
      <span className="text-[13px] text-ink-600">{label}</span>
      <span className="tnum text-[14px] font-bold text-ink-900">{value}</span>
    </div>
  );
}
