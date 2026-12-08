'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { BadgeDollarSign, Pencil, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/query';
import { count, num, ugx } from '@/lib/format';
import {
  Button,
  Card,
  Chip,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Input,
  Notice,
  PageHeader,
  Select,
  Skeleton,
  Textarea,
  Toggle,
} from '@/components/ui';
import { CYCLES, cycleLabel } from '@/features/platform/meta';

/** The price list the platform sells the software at. */
export default function PlansPage() {
  const plans = useApi<any[]>(['platform-plans'], api.listPlans);
  const [editing, setEditing] = useState<any | null>(null);
  const [creating, setCreating] = useState(false);
  const toggle = useAction((p: any) => api.updatePlan(p.id, { active: !p.active }), {
    invalidate: [['platform-plans']],
    success: (r: any) => (r?.active ? `${r.name} is on sale again` : `${r?.name || 'Plan'} retired`),
  });

  const rows = plans.data || [];
  const activeCount = rows.filter((p) => p.active).length;

  return (
    <div>
      <PageHeader
        title="Plans"
        sub={plans.isLoading ? 'Loading…' : `${activeCount} on sale · ${rows.length - activeCount} retired`}
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
            New plan
          </Button>
        }
      />

      <Card>
        {plans.error ? (
          <ErrorState error={plans.error} onRetry={plans.refetch} />
        ) : plans.isLoading ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : (
          <DataTable
            rows={rows}
            rowKey={(r) => r.id}
            onRowClick={(r) => setEditing(r)}
            empty={
              <EmptyState
                icon={<BadgeDollarSign className="size-6" />}
                title="No plans yet"
                sub="Create the plans you sell the software at."
                action={<Button onClick={() => setCreating(true)}>New plan</Button>}
              />
            }
            columns={[
              {
                key: 'code',
                header: 'Code',
                render: (r) => <span className="rounded-md bg-soft px-1.5 py-0.5 text-[12px] font-bold text-soft-text">{r.code}</span>,
              },
              {
                key: 'name',
                header: 'Plan',
                sort: (r) => String(r.name).toLowerCase(),
                render: (r) => (
                  <div>
                    <div className="font-semibold text-ink-900">{r.name}</div>
                    {r.description && <div className="max-w-md truncate text-[12px] text-ink-500">{r.description}</div>}
                  </div>
                ),
              },
              {
                key: 'price',
                header: 'Price',
                align: 'right',
                sort: (r) => num(r.price_ugx),
                render: (r) => (num(r.price_ugx) > 0 ? <b>{ugx(r.price_ugx)}</b> : <Chip tone="info">Free</Chip>),
              },
              { key: 'cycle', header: 'Billed', render: (r) => cycleLabel(r.billing_cycle) },
              {
                key: 'branches',
                header: 'Branch limit',
                align: 'right',
                render: (r) => (r.max_branches == null ? 'Unlimited' : count(r.max_branches)),
              },
              {
                key: 'orgs',
                header: 'Organisations',
                align: 'right',
                sort: (r) => num(r.org_count),
                render: (r) => (
                  <span>
                    {count(r.org_count)}
                    {num(r.paying_org_count) > 0 && <span className="text-ink-500"> · {count(r.paying_org_count)} paying</span>}
                  </span>
                ),
              },
              {
                key: 'active',
                header: 'On sale',
                align: 'center',
                render: (r) => (
                  <div className="flex items-center justify-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <Toggle
                      checked={!!r.active}
                      label={r.active ? `Retire ${r.name}` : `Put ${r.name} on sale`}
                      disabled={toggle.isPending}
                      onChange={() => toggle.mutate(r)}
                    />
                    <span className="w-14 text-left text-[12px] font-semibold text-ink-600">{r.active ? 'On sale' : 'Retired'}</span>
                  </div>
                ),
              },
              {
                key: 'edit',
                header: '',
                align: 'right',
                render: (r) => (
                  <IconButton
                    label={`Edit ${r.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditing(r);
                    }}
                  >
                    <Pencil className="size-4" />
                  </IconButton>
                ),
              },
            ]}
          />
        )}
      </Card>

      <p className="mt-4 text-[13px] text-ink-500">
        Retiring a plan stops it being offered to new organisations. Organisations already on it keep it until you change their
        subscription.
      </p>

      {(creating || editing) && (
        <PlanForm
          key={editing?.id || 'new'}
          plan={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function PlanForm({ plan, onClose }: { plan: any | null; onClose: () => void }) {
  const [code, setCode] = useState(plan?.code || '');
  const [name, setName] = useState(plan?.name || '');
  const [price, setPrice] = useState(plan ? String(Math.round(num(plan.price_ugx))) : '');
  const [cycle, setCycle] = useState<string>(plan?.billing_cycle || 'monthly');
  const [maxBranches, setMaxBranches] = useState(plan?.max_branches != null ? String(plan.max_branches) : '');
  const [description, setDescription] = useState(plan?.description || '');
  const [sortOrder, setSortOrder] = useState(plan?.sort_order != null ? String(plan.sort_order) : '');
  const [error, setError] = useState<string | null>(null);

  const save = useAction(
    (d: any) => (plan ? api.updatePlan(plan.id, d) : api.createPlan(d)),
    { invalidate: [['platform-plans']], success: plan ? 'Plan saved' : 'Plan created', onSuccess: onClose },
  );

  const submit = () => {
    const p = parseInt(price.replace(/\D/g, ''), 10);
    if (!plan && !/^[a-z0-9_-]+$/.test(code)) return setError('Code: lowercase letters, numbers, hyphen or underscore only.');
    if (!name.trim()) return setError('Give the plan a name.');
    if (isNaN(p) || p < 0) return setError('Enter a price in UGX (0 for a free plan).');
    const mb = maxBranches.trim() === '' ? null : parseInt(maxBranches, 10);
    if (mb !== null && (isNaN(mb) || mb < 1)) return setError('Leave the branch limit blank for unlimited, or enter 1 or more.');
    const so = sortOrder.trim() === '' ? undefined : parseInt(sortOrder, 10);
    setError(null);
    const body: any = {
      name: name.trim(),
      price_ugx: p,
      billing_cycle: cycle,
      max_branches: mb,
      description: description.trim(),
      ...(so !== undefined && !isNaN(so) ? { sort_order: so } : {}),
    };
    if (!plan) body.code = code;
    save.mutate(body);
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={plan ? 'Edit plan' : 'New plan'}
      sub={plan ? `Code: ${plan.code}` : 'A price you sell the software at'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={save.isPending}>
            {plan ? 'Save plan' : 'Create plan'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Code" hint={plan ? 'The code cannot be changed.' : 'Lowercase, e.g. growth'}>
            <Input
              value={code}
              disabled={!!plan}
              autoFocus={!plan}
              placeholder="growth"
              onChange={(e) => setCode(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
            />
          </Field>
          <Field label="Name">
            <Input value={name} autoFocus={!!plan} placeholder="Growth" onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Price (UGX)" hint="0 for a free plan.">
            <Input
              inputMode="numeric"
              className="tnum"
              value={price ? Number(price).toLocaleString('en-US') : ''}
              placeholder="0"
              onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))}
            />
          </Field>
          <Field label="Billed">
            <Select value={cycle} onChange={(e) => setCycle(e.target.value)}>
              {CYCLES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Branch limit" hint="Blank for unlimited.">
            <Input
              inputMode="numeric"
              className="tnum"
              value={maxBranches}
              placeholder="Unlimited"
              onChange={(e) => setMaxBranches(e.target.value.replace(/\D/g, ''))}
            />
          </Field>
          <Field label="Sort order" hint="Lower shows first.">
            <Input
              inputMode="numeric"
              className="tnum"
              value={sortOrder}
              placeholder="0"
              onChange={(e) => setSortOrder(e.target.value.replace(/\D/g, ''))}
            />
          </Field>
        </div>
        <Field label="Description">
          <Textarea value={description} placeholder="e.g. Up to 5 branches." onChange={(e) => setDescription(e.target.value)} />
        </Field>
        {plan && num(plan.org_count) > 0 && (
          <Notice tone="info">
            {count(plan.org_count)} organisation{num(plan.org_count) === 1 ? ' is' : 's are'} on this plan. A new price applies to
            their next payment.
          </Notice>
        )}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Dialog>
  );
}
