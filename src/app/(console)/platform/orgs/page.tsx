'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { ago, count, num, ugx } from '@/lib/format';
import {
  Button,
  Card,
  Chip,
  DataTable,
  EmptyState,
  ErrorState,
  Notice,
  PageHeader,
  SearchInput,
  Segmented,
  Skeleton,
} from '@/components/ui';
import { billingMeta, dayLabel, dueLabel, isOverdue, orgStatus } from '@/features/platform/meta';
import { NewOrgDialog } from '@/features/platform/OrgDialogs';

type Filter = 'all' | 'active' | 'suspended' | 'past_due' | 'trial';

/** Every organisation (tenant) on the platform. */
export default function OrganisationsPage() {
  const router = useRouter();
  const orgs = useApi<any[]>(['platform-orgs'], api.platformOrgs);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [creating, setCreating] = useState(false);

  const all = useMemo(() => orgs.data || [], [orgs.data]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all.filter((o) => {
      if (filter === 'active' && o.status !== 'active') return false;
      if (filter === 'suspended' && o.status !== 'suspended') return false;
      if (filter === 'trial' && o.billing_status !== 'trial') return false;
      if (filter === 'past_due' && !isOverdue(o)) return false;
      if (!needle) return true;
      return [o.name, o.slug, o.contact_name, o.phone, o.plan_name].some((v) => String(v || '').toLowerCase().includes(needle));
    });
  }, [all, q, filter]);

  const active = all.filter((o) => o.status === 'active').length;
  const paying = all.filter((o) => o.billing_status === 'active').length;
  const overdue = all.filter(isOverdue).length;

  return (
    <div>
      <PageHeader
        title="Organisations"
        sub={orgs.isLoading ? 'Loading…' : `${active} active of ${all.length} · ${paying} paying`}
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
            New organisation
          </Button>
        }
      />

      {overdue > 0 && (
        <div className="mb-4">
          <Notice tone="error">
            {overdue} organisation{overdue === 1 ? ' is' : 's are'} past due on payment.{' '}
            <button className="cursor-pointer font-bold underline" onClick={() => setFilter('past_due')}>
              Show them
            </button>
          </Notice>
        </div>
      )}

      <Card>
        <div className="flex flex-wrap items-center gap-3 px-5 pt-5 pb-3">
          <SearchInput value={q} onChange={setQ} placeholder="Search by name, slug, contact or plan" className="w-full max-w-sm" />
          <Segmented<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All' },
              { value: 'active', label: 'Active' },
              { value: 'suspended', label: 'Suspended' },
              { value: 'trial', label: 'On trial' },
              { value: 'past_due', label: 'Overdue' },
            ]}
          />
          <span className="ml-auto text-[13px] text-ink-500 tnum">{rows.length} shown</span>
        </div>
        {orgs.error ? (
          <ErrorState error={orgs.error} onRetry={orgs.refetch} />
        ) : orgs.isLoading ? (
          <div className="space-y-2 px-5 pb-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : (
          <DataTable
            rows={rows}
            rowKey={(r) => r.id}
            onRowClick={(r) => router.push(`/platform/orgs/view/?id=${r.id}`)}
            empty={
              all.length === 0 ? (
                <EmptyState
                  icon={<Building2 className="size-6" />}
                  title="No organisations yet"
                  sub="Create the first business to start onboarding."
                  action={<Button onClick={() => setCreating(true)}>New organisation</Button>}
                />
              ) : (
                <EmptyState title="No organisations match" sub="Try another search or filter." />
              )
            }
            columns={[
              {
                key: 'name',
                header: 'Organisation',
                sort: (r) => String(r.name).toLowerCase(),
                render: (r) => (
                  <div className="min-w-0">
                    <div className="font-semibold text-ink-900">{r.name}</div>
                    <div className="text-[12px] text-ink-500">
                      /{r.slug}
                      {r.contact_name ? ` · ${r.contact_name}` : ''}
                    </div>
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                sort: (r) => r.status,
                render: (r) => (
                  <Chip tone={orgStatus(r.status).tone} dot>
                    {orgStatus(r.status).label}
                  </Chip>
                ),
              },
              {
                key: 'plan',
                header: 'Plan',
                sort: (r) => num(r.plan_price_ugx),
                render: (r) =>
                  r.plan_name ? (
                    <div>
                      <div className="font-semibold">{r.plan_name}</div>
                      <div className="text-[12px] text-ink-500 tnum">{ugx(r.plan_price_ugx)}</div>
                    </div>
                  ) : (
                    <span className="text-ink-500">No plan</span>
                  ),
              },
              {
                key: 'billing',
                header: 'Billing',
                sort: (r) => (r.days_to_due == null ? 99999 : num(r.days_to_due)),
                render: (r) => {
                  const bm = billingMeta(r.billing_status);
                  const due = dueLabel(r.days_to_due);
                  return (
                    <div className="flex flex-col items-start gap-1">
                      <Chip tone={isOverdue(r) ? 'error' : bm.tone}>{isOverdue(r) && r.billing_status !== 'past_due' ? 'Overdue' : bm.label}</Chip>
                      {r.days_to_due != null && <span className="text-[12px] text-ink-500">{due.label}</span>}
                    </div>
                  );
                },
              },
              { key: 'branches', header: 'Branches', align: 'right', sort: (r) => num(r.branch_count), render: (r) => count(r.branch_count) },
              { key: 'staff', header: 'Staff', align: 'right', sort: (r) => num(r.staff_count), render: (r) => count(r.staff_count) },
              {
                key: 'month',
                header: 'Taken this month',
                align: 'right',
                sort: (r) => num(r.gross_this_month),
                render: (r) => (
                  <div>
                    <div>{ugx(r.gross_this_month)}</div>
                    <div className="text-[12px] text-ink-500">
                      {r.last_activity_at ? `Last wash ${ago(r.last_activity_at)}` : 'No washes yet'}
                    </div>
                  </div>
                ),
              },
              {
                key: 'created',
                header: 'Joined',
                align: 'right',
                sort: (r) => String(r.created_at),
                render: (r) => dayLabel(r.created_at),
              },
            ]}
          />
        )}
      </Card>

      <NewOrgDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(id) => router.push(`/platform/orgs/view/?id=${id}`)}
      />
    </div>
  );
}
