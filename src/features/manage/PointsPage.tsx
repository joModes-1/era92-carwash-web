'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/query';
import { count, ugx } from '@/lib/format';
import {
  Button,
  Card,
  CardHeader,
  Chip,
  DataTable,
  ErrorState,
  Field,
  Input,
  Notice,
  PageHeader,
  Skeleton,
  Tabs,
  Toggle,
  cx,
} from '@/components/ui';
import { digitsOnly, toInt } from './common';

type Tab = 'client' | 'worker' | 'dispatch';

/**
 * The owner's points rules: customer points, attendant points and how jobs
 * are handed out. Numbers are frozen onto each wash when it is booked, so a
 * change here affects new bookings only.
 */
export function PointsPage() {
  const [tab, setTab] = useState<Tab>('client');
  const client = useApi(['points-client'], api.getClientPointsSettings);
  const worker = useApi(['points-worker'], api.getWorkerPointsSettings);
  const dispatch = useApi(['dispatch-settings'], api.getDispatchSettings);

  return (
    <div>
      <PageHeader title="Points & loyalty" sub="What each wash gives, what a point is worth, and how jobs are handed out" />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'client', label: 'Customer points' },
          { value: 'worker', label: 'Attendant points' },
          { value: 'dispatch', label: 'Job dispatch' },
        ]}
      />
      {tab === 'client' &&
        (client.isLoading ? (
          <FormSkeleton />
        ) : client.error ? (
          <ErrorState error={client.error} onRetry={client.refetch} />
        ) : (
          <ClientPoints key={client.dataUpdatedAt} data={client.data} />
        ))}
      {tab === 'worker' &&
        (worker.isLoading ? (
          <FormSkeleton />
        ) : worker.error ? (
          <ErrorState error={worker.error} onRetry={worker.refetch} />
        ) : (
          <WorkerPoints key={worker.dataUpdatedAt} data={worker.data} />
        ))}
      {tab === 'dispatch' &&
        (dispatch.isLoading ? (
          <FormSkeleton />
        ) : dispatch.error ? (
          <ErrorState error={dispatch.error} onRetry={dispatch.refetch} />
        ) : (
          <Dispatch key={dispatch.dataUpdatedAt} data={dispatch.data} />
        ))}
    </div>
  );
}

function FormSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-32 rounded-[18px]" />
      <Skeleton className="h-80 rounded-[18px]" />
    </div>
  );
}

function Scheme({
  title,
  sub,
  on,
  setOn,
  value,
  setValue,
  valueHint,
}: {
  title: string;
  sub: string;
  on: boolean;
  setOn: (v: boolean) => void;
  value: string;
  setValue: (v: string) => void;
  valueHint: string;
}) {
  return (
    <Card className="p-5">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[15px] font-bold text-ink-900">{title}</div>
            <div className="mt-1 text-[13px] text-ink-500">{sub}</div>
            <div className="mt-2">
              <Chip tone={on ? 'success' : 'neutral'} dot>
                {on ? 'On' : 'Paused'}
              </Chip>
            </div>
          </div>
          <Toggle checked={on} onChange={setOn} label={title} />
        </div>
        <Field label="Value of 1 point (UGX)" hint={valueHint}>
          <Input inputMode="numeric" value={value} onChange={(e) => setValue(digitsOnly(e.target.value))} className="max-w-40 tnum" />
        </Field>
      </div>
    </Card>
  );
}

type ClientRow = { id: string; name: string; branch_name: string | null; earns: boolean; points: string };

function ClientPoints({ data }: { data: any }) {
  const [on, setOn] = useState<boolean>(!!data.enabled);
  const [value, setValue] = useState<string>(String(data.point_value_ugx ?? 0));
  const [rows, setRows] = useState<ClientRow[]>(
    ((data.services || []) as any[])
      .filter((s) => s.active)
      .map((s) => ({ id: s.id, name: s.name, branch_name: s.branch_name, earns: !!s.earns_point, points: String(s.client_points_awarded ?? 0) })),
  );
  const [error, setError] = useState<string | null>(null);
  const pv = toInt(value);
  const update = (id: string, patch: Partial<ClientRow>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const save = useAction(
    () =>
      api.updateClientPointsSettings({
        enabled: on,
        point_value_ugx: pv,
        services: rows.map((r) => ({ id: r.id, earns_point: r.earns, client_points_awarded: toInt(r.points) })),
      }),
    { invalidate: [['points-client'], ['services']], success: 'Customer points saved. New bookings use these numbers.' },
  );

  const submit = () => {
    const bad = rows.find((r) => r.earns && toInt(r.points) <= 0);
    if (bad) return setError(`"${bad.name}" earns points, so it must give more than 0 — or switch it off.`);
    setError(null);
    save.mutate();
  };

  const sample = rows.find((r) => r.earns && toInt(r.points) > 0);
  return (
    <div className="space-y-6">
      <Scheme
        title="Customers earn and spend points"
        sub="Switch off to pause the scheme. Balances are kept."
        on={on}
        setOn={setOn}
        value={value}
        setValue={setValue}
        valueHint={
          sample && pv > 0
            ? `${sample.name}: ${count(toInt(sample.points))} points = ${ugx(toInt(sample.points) * pv)} off a later wash.`
            : 'Set 0 to let customers collect points before they can spend them.'
        }
      />
      <Card>
        <CardHeader title="Points per wash type" sub="Turn points off for add-ons that should not reward customers" />
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          dense
          columns={[
            {
              key: 'name',
              header: 'Wash type',
              render: (r) => (
                <div>
                  <div className="font-semibold">{r.name}</div>
                  <div className="text-[12px] text-ink-500">{r.branch_name ? `${r.branch_name} only` : 'All branches'}</div>
                </div>
              ),
            },
            {
              key: 'earns',
              header: 'Earns points',
              render: (r) => (
                <div className="flex items-center gap-2">
                  <Toggle checked={r.earns} onChange={(v) => update(r.id, { earns: v, points: v && toInt(r.points) === 0 ? '10' : r.points })} label={`${r.name} earns points`} />
                  <span className={cx('text-[12px] font-semibold', r.earns ? 'text-success-text' : 'text-ink-500')}>{r.earns ? 'Yes' : 'No'}</span>
                </div>
              ),
            },
            {
              key: 'points',
              header: 'Points given',
              align: 'right',
              render: (r) => (
                <Input
                  inputMode="numeric"
                  disabled={!r.earns}
                  value={r.earns ? r.points : '0'}
                  onChange={(e) => update(r.id, { points: digitsOnly(e.target.value) })}
                  className="ml-auto h-9 max-w-24 text-right tnum disabled:opacity-50"
                />
              ),
            },
            {
              key: 'worth',
              header: 'Worth to the customer',
              align: 'right',
              render: (r) => <span className="text-ink-600">{r.earns ? ugx(toInt(r.points) * pv) : '—'}</span>,
            },
          ]}
        />
      </Card>
      <SaveBar error={error} onSave={submit} loading={save.isPending} />
    </div>
  );
}

type WorkerRow = { id: string; name: string; branch_name: string | null; points: string };

function WorkerPoints({ data }: { data: any }) {
  const [on, setOn] = useState<boolean>(!!data.enabled);
  const [value, setValue] = useState<string>(String(data.point_value_ugx ?? 0));
  const [rows, setRows] = useState<WorkerRow[]>(
    ((data.services || []) as any[])
      .filter((s) => s.active)
      .map((s) => ({ id: s.id, name: s.name, branch_name: s.branch_name, points: String(s.worker_points_awarded ?? 0) })),
  );
  const pv = toInt(value);

  const save = useAction(
    () =>
      api.updateWorkerPointsSettings({
        enabled: on,
        point_value_ugx: pv,
        services: rows.map((r) => ({ id: r.id, worker_points_awarded: toInt(r.points) })),
      }),
    { invalidate: [['points-worker'], ['services']], success: 'Attendant points saved. New bookings use these numbers.' },
  );

  return (
    <div className="space-y-6">
      <Scheme
        title="Attendants earn points"
        sub="Points rank the leaderboard and decide who the dispatcher gives a car to first."
        on={on}
        setOn={setOn}
        value={value}
        setValue={setValue}
        valueHint="What one attendant point is worth when it is paid out."
      />
      <Card>
        <CardHeader title="Points per wash type" sub="Given to the attendant who washes the car" />
        <DataTable
          rows={rows}
          rowKey={(r) => r.id}
          dense
          columns={[
            {
              key: 'name',
              header: 'Wash type',
              render: (r) => (
                <div>
                  <div className="font-semibold">{r.name}</div>
                  <div className="text-[12px] text-ink-500">{r.branch_name ? `${r.branch_name} only` : 'All branches'}</div>
                </div>
              ),
            },
            {
              key: 'points',
              header: 'Points given',
              align: 'right',
              render: (r) => (
                <Input
                  inputMode="numeric"
                  value={r.points}
                  onChange={(e) => setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, points: digitsOnly(e.target.value) } : x)))}
                  className="ml-auto h-9 max-w-24 text-right tnum"
                />
              ),
            },
            {
              key: 'worth',
              header: 'Worth',
              align: 'right',
              render: (r) => <span className="text-ink-600">{ugx(toInt(r.points) * pv)}</span>,
            },
          ]}
        />
      </Card>
      <SaveBar error={null} onSave={() => save.mutate()} loading={save.isPending} />
    </div>
  );
}

function Dispatch({ data }: { data: any }) {
  const [accept, setAccept] = useState<string>(String(data?.accept_window_seconds ?? ''));
  const [presence, setPresence] = useState<string>(String(data?.presence_minutes ?? ''));
  const [unassigned, setUnassigned] = useState<string>(String(data?.unassigned_alert_minutes ?? ''));
  const [error, setError] = useState<string | null>(null);

  const save = useAction(
    () =>
      api.updateDispatchSettings({
        accept_window_seconds: toInt(accept),
        presence_minutes: toInt(presence),
        unassigned_alert_minutes: toInt(unassigned),
      }),
    { invalidate: [['dispatch-settings']], success: 'Dispatch settings saved' },
  );

  const submit = () => {
    const a = toInt(accept);
    const p = toInt(presence);
    const u = toInt(unassigned);
    if (a < 5 || a > 3600) return setError('The accept window must be between 5 and 3,600 seconds.');
    if (p < 1 || p > 1440) return setError('On-site time must be between 1 and 1,440 minutes.');
    if (u < 1 || u > 1440) return setError('The unassigned alert must be between 1 and 1,440 minutes.');
    setError(null);
    save.mutate();
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="How cars are handed out" sub="Applies to every branch" />
        <div className="grid grid-cols-1 gap-6 px-5 pb-6 md:grid-cols-3">
          <Field label="Accept window (seconds)" hint="A new booking is open to every attendant on site for this long; after that it goes to the most experienced one.">
            <Input inputMode="numeric" value={accept} onChange={(e) => setAccept(digitsOnly(e.target.value))} className="max-w-32 tnum" />
          </Field>
          <Field label="Counts as on site (minutes)" hint="An attendant with an open shift counts as on site if their app was in touch within this time.">
            <Input inputMode="numeric" value={presence} onChange={(e) => setPresence(digitsOnly(e.target.value))} className="max-w-32 tnum" />
          </Field>
          <Field label="Unassigned alert (minutes)" hint="Warn the manager when a booked car has had nobody for this long.">
            <Input inputMode="numeric" value={unassigned} onChange={(e) => setUnassigned(digitsOnly(e.target.value))} className="max-w-32 tnum" />
          </Field>
        </div>
      </Card>
      <SaveBar error={error} onSave={submit} loading={save.isPending} />
    </div>
  );
}

function SaveBar({ error, onSave, loading }: { error: string | null; onSave: () => void; loading: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      {error && (
        <div className="mr-auto">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <Button onClick={onSave} loading={loading} size="lg">
        Save changes
      </Button>
    </div>
  );
}
