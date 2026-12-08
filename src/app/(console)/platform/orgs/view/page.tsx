'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CalendarClock,
  HandCoins,
  Pencil,
  PlayCircle,
  SlidersHorizontal,
  UserPlus,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/query';
import { ago, count, num, phoneDisplay, ugx, ugxShort } from '@/lib/format';
import { Bars } from '@/components/charts';
import {
  Avatar,
  Button,
  Card,
  CardHeader,
  Chip,
  ConfirmDialog,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  Loading,
  Notice,
  PageHeader,
  Skeleton,
  Textarea,
} from '@/components/ui';
import {
  billingMeta,
  cycleLabel,
  dayLabel,
  dueLabel,
  isOverdue,
  methodLabel,
  orgStatus,
} from '@/features/platform/meta';
import { AddAdminDialog, EditOrgDialog, PaymentDialog, SubscriptionDialog } from '@/features/platform/OrgDialogs';

export default function OrgDetailPage() {
  return (
    <Suspense fallback={<Loading />}>
      <OrgDetail />
    </Suspense>
  );
}

const monthLabel = (m: string) => {
  const [y, mm] = m.split('-');
  return new Date(Date.UTC(Number(y), Number(mm) - 1, 15)).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
};

/** One organisation: what they pay, how much business they do, who runs it. */
function OrgDetail() {
  const id = useSearchParams().get('id') || '';
  const org = useApi<any>(['platform-org', id], () => api.platformOrg(id), { enabled: !!id });
  const plans = useApi<any[]>(['platform-plans'], api.listPlans);

  const [editing, setEditing] = useState(false);
  const [subOpen, setSubOpen] = useState(false);
  const [payOpen, setPayOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [suspending, setSuspending] = useState(false);
  const [activating, setActivating] = useState(false);
  const [reason, setReason] = useState('');

  const keys = [['platform-org', id], ['platform-orgs'], ['platform-stats']];
  const suspend = useAction((r: string) => api.suspendOrg(id, r), {
    invalidate: keys,
    success: 'Organisation suspended',
    onSuccess: () => setSuspending(false),
  });
  const activate = useAction(() => api.activateOrg(id), {
    invalidate: keys,
    success: 'Organisation reactivated',
    onSuccess: () => setActivating(false),
  });

  const back = (
    <Link href="/platform/orgs/" className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-500 hover:text-ink-800">
      <ArrowLeft className="size-4" /> Organisations
    </Link>
  );

  if (!id) {
    return (
      <div>
        {back}
        <Card>
          <EmptyState title="No organisation chosen" sub="Open one from the organisations list." />
        </Card>
      </div>
    );
  }
  if (org.isLoading) {
    return (
      <div>
        {back}
        <Skeleton className="mb-6 h-12 w-80" />
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
          <Skeleton className="h-64 rounded-[18px] lg:col-span-2" />
          <Skeleton className="h-64 rounded-[18px]" />
        </div>
      </div>
    );
  }
  if (org.error || !org.data) {
    return (
      <div>
        {back}
        <Card>
          <ErrorState error={org.error || new Error('This organisation could not be loaded.')} onRetry={org.refetch} />
        </Card>
      </div>
    );
  }

  const o = org.data;
  const st = orgStatus(o.status);
  const bm = billingMeta(o.billing_status);
  const overdue = isOverdue(o);
  const due = dueLabel(o.days_to_due);
  const usage = ((o.usage || []) as any[]).map((u) => ({ month: monthLabel(u.month), gross: num(u.gross_ugx), washes: num(u.washes) }));
  const atLimit = o.max_branches != null && num(o.branch_count) >= num(o.max_branches);
  const payments = (o.payments || []) as any[];
  const admins = (o.admins || []) as any[];
  const branches = (o.branches || []) as any[];
  const isActive = o.status === 'active';

  return (
    <div>
      {back}
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {o.name}
            <Chip tone={st.tone} dot>
              {st.label}
            </Chip>
          </span>
        }
        sub={[
          `/${o.slug}`,
          o.contact_name,
          o.phone ? phoneDisplay(o.phone) : null,
          `Joined ${dayLabel(o.created_at)}`,
        ]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <>
            <Button variant="secondary" icon={<Pencil className="size-4" />} onClick={() => setEditing(true)}>
              Edit
            </Button>
            {isActive ? (
              <Button
                variant="secondary"
                className="text-error-text"
                icon={<Ban className="size-4" />}
                onClick={() => {
                  setReason('');
                  setSuspending(true);
                }}
              >
                Suspend
              </Button>
            ) : (
              <Button variant="success" icon={<PlayCircle className="size-4" />} onClick={() => setActivating(true)}>
                Reactivate
              </Button>
            )}
          </>
        }
      />

      {!isActive && (
        <div className="mb-6">
          <Notice tone="error">
            Suspended{o.suspended_at ? ` ${ago(o.suspended_at)}` : ''}. Their staff and customers cannot use the app.
            {o.suspend_reason ? ` Reason: ${o.suspend_reason}` : ''}
          </Notice>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {/* What they pay us */}
          <Card>
            <CardHeader
              title="Subscription"
              sub={overdue ? billingMeta('past_due').explain : bm.explain}
              action={
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" icon={<SlidersHorizontal className="size-4" />} onClick={() => setSubOpen(true)}>
                    Change
                  </Button>
                  <Button size="sm" icon={<HandCoins className="size-4" />} onClick={() => setPayOpen(true)}>
                    Record payment
                  </Button>
                </div>
              }
            />
            <div className="grid grid-cols-1 gap-4 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-4">
              <Fact label="Plan" value={o.plan_name || 'No plan'} sub={o.plan_name ? `${cycleLabel(o.billing_cycle)} billing` : undefined} />
              <Fact label="Price" value={o.plan_price_ugx != null ? ugx(o.plan_price_ugx) : '—'} sub={o.billing_cycle ? `per ${String(o.billing_cycle).replace(/ly$/, '')}` : undefined} />
              <Fact
                label="Billing status"
                value={<Chip tone={overdue ? 'error' : bm.tone}>{overdue && o.billing_status !== 'past_due' ? 'Overdue' : bm.label}</Chip>}
                sub={o.trial_ends_at ? `Trial ends ${dayLabel(o.trial_ends_at)}` : undefined}
              />
              <Fact
                label="Next renewal"
                value={o.next_due_at ? dayLabel(o.next_due_at) : 'Not set'}
                sub={
                  o.days_to_due != null ? (
                    <span className={due.tone === 'error' ? 'font-semibold text-error-text' : due.tone === 'warning' ? 'font-semibold text-warning-text' : ''}>
                      {due.label}
                    </span>
                  ) : undefined
                }
              />
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-line-soft px-5 py-3 text-[13px] text-ink-600">
              <span>
                <b className="tnum text-ink-900">{ugx(o.paid_total_ugx)}</b> paid to date
              </span>
              {o.billing_notes && (
                <span>
                  <b className="text-ink-800">Notes:</b> {o.billing_notes}
                </span>
              )}
            </div>
          </Card>

          {/* How much business they do on the software */}
          <Card>
            <CardHeader title="Their business, last 6 months" sub="Paid washes taken through Era92 Carwash" />
            <div className="px-3 pb-4">
              {usage.every((u) => u.gross === 0) ? (
                <EmptyState title="No washes recorded" sub="This business has not processed any washes in six months." />
              ) : (
                <Bars
                  height={220}
                  data={usage}
                  x="month"
                  y="gross"
                  name="Takings"
                  format={(v) => ugx(v)}
                  yFormat={(v) => ugxShort(v).replace('UGX ', '')}
                />
              )}
            </div>
            <div className="grid grid-cols-3 gap-2 border-t border-line-soft px-5 py-3 text-center sm:grid-cols-6">
              {usage.map((u) => (
                <div key={u.month}>
                  <div className="text-[11px] font-semibold text-ink-500">{u.month}</div>
                  <div className="tnum text-[13px] font-bold text-ink-800">{count(u.washes)} washes</div>
                </div>
              ))}
            </div>
          </Card>

          {/* Payment history */}
          <Card>
            <CardHeader title="Payments" sub={`${payments.length} recorded`} />
            <DataTable
              rows={payments}
              rowKey={(r) => r.id}
              empty={
                <EmptyState
                  icon={<HandCoins className="size-6" />}
                  title="No payments yet"
                  sub="Record their first payment when it arrives."
                  action={<Button onClick={() => setPayOpen(true)}>Record payment</Button>}
                />
              }
              columns={[
                { key: 'when', header: 'Recorded', render: (r) => <span className="whitespace-nowrap">{dayLabel(r.created_at)}</span> },
                {
                  key: 'period',
                  header: 'Covers',
                  render: (r) => (
                    <span className="tnum whitespace-nowrap">
                      {dayLabel(r.period_start)} – {dayLabel(r.period_end)}
                    </span>
                  ),
                },
                { key: 'plan', header: 'Plan', render: (r) => r.plan_name || '—' },
                {
                  key: 'method',
                  header: 'Method',
                  render: (r) => (
                    <div>
                      <div>{methodLabel(r.method)}</div>
                      {r.reference && <div className="text-[12px] text-ink-500">{r.reference}</div>}
                    </div>
                  ),
                },
                { key: 'by', header: 'Recorded by', render: (r) => r.recorded_by_name || '—' },
                { key: 'amt', header: 'Amount', align: 'right', render: (r) => <b className="whitespace-nowrap">{ugx(r.amount_ugx)}</b> },
              ]}
            />
          </Card>
        </div>

        <div className="space-y-6">
          {/* Size */}
          <Card>
            <CardHeader title="Size" />
            <div className="grid grid-cols-3 gap-3 px-5 pb-4">
              <SizeFig label="Branches" value={`${count(o.branch_count)}${o.max_branches != null ? ` / ${o.max_branches}` : ''}`} warn={atLimit} />
              <SizeFig label="Staff" value={count(o.staff_count)} />
              <SizeFig label="Customers" value={count(o.client_count)} />
            </div>
            <div className="space-y-1 border-t border-line-soft px-5 py-3 text-[13px] text-ink-600">
              <div className="flex justify-between">
                <span>Paid washes, all time</span>
                <b className="tnum text-ink-900">{count(o.washes_total)}</b>
              </div>
              <div className="flex justify-between">
                <span>Taken this month</span>
                <b className="tnum text-ink-900">{ugx(o.gross_this_month)}</b>
              </div>
              <div className="flex justify-between">
                <span>Last wash</span>
                <b className="text-ink-900">{o.last_activity_at ? ago(o.last_activity_at) : 'Never'}</b>
              </div>
            </div>
            {atLimit && (
              <div className="px-5 pb-5">
                <Notice tone="warning">
                  <span className="inline-flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                    At the plan&apos;s branch limit — an upgrade is the natural next conversation.
                  </span>
                </Notice>
              </div>
            )}
          </Card>

          {/* Who runs it */}
          <Card>
            <CardHeader
              title="Org admins"
              sub={`${admins.length} with full access to this business`}
              action={
                <Button variant="tonal" size="sm" icon={<UserPlus className="size-4" />} onClick={() => setAdminOpen(true)}>
                  Add admin
                </Button>
              }
            />
            <div className="px-3 pb-3">
              {admins.length === 0 ? (
                <div className="px-2 pb-3 text-sm text-ink-500">No org admin yet. Add one so someone can run this business.</div>
              ) : (
                admins.map((a) => (
                  <div key={a.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5">
                    <Avatar name={a.full_name} size={34} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-semibold text-ink-900">{a.full_name}</div>
                      <div className="truncate text-[12px] text-ink-500">
                        {a.phone ? phoneDisplay(a.phone) : a.email}
                        {' · '}
                        {a.last_login_at ? `Last in ${ago(a.last_login_at)}` : 'Never signed in'}
                      </div>
                    </div>
                    <Chip tone={a.status === 'active' ? 'success' : 'neutral'}>{a.status === 'active' ? 'Active' : 'Suspended'}</Chip>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Branches */}
          <Card>
            <CardHeader title="Branches" sub={`${branches.length} in total`} />
            <div className="px-3 pb-3">
              {branches.length === 0 ? (
                <div className="px-2 pb-3 text-sm text-ink-500">No branches yet. The org admin adds them.</div>
              ) : (
                branches.map((b) => (
                  <div key={b.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5">
                    <span className="min-w-12 rounded-md bg-soft px-1.5 py-1 text-center text-[11px] font-bold text-soft-text">{b.code}</span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-semibold text-ink-900">{b.name}</div>
                      <div className="text-[12px] text-ink-500 tnum">{count(b.staff_count)} staff</div>
                    </div>
                    <Chip tone={b.status === 'active' ? 'success' : 'neutral'}>{b.status === 'active' ? 'Active' : 'Inactive'}</Chip>
                  </div>
                ))
              )}
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-start gap-3 text-[13px] text-ink-600">
              <CalendarClock className="mt-0.5 size-4 shrink-0 text-ink-500" />
              <span>
                Recording a payment moves the renewal date to the end of the period it covers and marks a trial or past-due
                business as paying.
              </span>
            </div>
          </Card>
        </div>
      </div>

      <EditOrgDialog org={o} open={editing} onClose={() => setEditing(false)} />
      <SubscriptionDialog org={o} plans={plans.data || []} open={subOpen} onClose={() => setSubOpen(false)} />
      <PaymentDialog org={o} plans={plans.data || []} open={payOpen} onClose={() => setPayOpen(false)} />
      <AddAdminDialog org={adminOpen ? { id: o.id, name: o.name } : null} onClose={() => setAdminOpen(false)} />

      <ConfirmDialog
        open={suspending}
        onClose={() => setSuspending(false)}
        title={`Suspend ${o.name}?`}
        danger
        confirmLabel="Suspend organisation"
        loading={suspend.isPending}
        onConfirm={() => suspend.mutate(reason.trim() || 'Suspended by platform admin')}
        body={
          <div className="space-y-3">
            <p>Their staff and customers will be locked out until you reactivate it. Nothing is deleted.</p>
            <Field label="Reason" hint="Kept on record with the suspension.">
              <Textarea value={reason} autoFocus placeholder="e.g. Unpaid for two months" onChange={(e) => setReason(e.target.value)} />
            </Field>
          </div>
        }
      />
      <ConfirmDialog
        open={activating}
        onClose={() => setActivating(false)}
        title={`Reactivate ${o.name}?`}
        confirmLabel="Reactivate"
        loading={activate.isPending}
        onConfirm={() => activate.mutate()}
        body="Their staff and customers can sign in and use the app again straight away."
      />
    </div>
  );
}

function Fact({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-ink-25 p-3">
      <div className="text-[12px] font-semibold text-ink-500">{label}</div>
      <div className="tnum mt-1 text-[16px] font-bold text-ink-900">{value}</div>
      {sub && <div className="mt-0.5 text-[12px] text-ink-500">{sub}</div>}
    </div>
  );
}

function SizeFig({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className={warn ? 'rounded-xl bg-tint-warning p-3' : 'rounded-xl bg-ink-25 p-3'}>
      <div className={warn ? 'tnum text-[20px] font-bold text-tint-warning-text' : 'tnum text-[20px] font-bold text-ink-900'}>{value}</div>
      <div className="text-[12px] font-semibold text-ink-500">{label}</div>
    </div>
  );
}
