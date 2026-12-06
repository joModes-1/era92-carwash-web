'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { Suspense, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Building2, Plus } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/query';
import { ago, count, daysAgoKampala, num, phoneDisplay, todayKampala, ugLocalDigits, ugx } from '@/lib/format';
import { useBranches } from '@/components/filters';
import {
  Avatar,
  Button,
  Card,
  Chip,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Notice,
  PageHeader,
  PhoneInput,
  SearchInput,
  SidePanel,
  Skeleton,
} from '@/components/ui';
import { InfoRow, PanelSection, STAFF_ROLE_LABEL, STAFF_ROLE_TONE } from './common';

/** Org admin: every branch, its settings, people and last-30-day numbers. */
export function BranchesPage() {
  return (
    <Suspense fallback={null}>
      <Branches />
    </Suspense>
  );
}

function Branches() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selectedId = params.get('id');
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);

  const from = daysAgoKampala(29);
  const to = todayKampala();
  const branches = useBranches();
  const stats = useApi(['report-branches', from, to], () => api.branches(from, to));
  const statsById = new Map<string, any>(((stats.data || []) as any[]).map((r) => [r.branch_id, r]));

  const rows = ((branches.data || []) as any[]).filter((b) => {
    const q = query.trim().toLowerCase();
    return !q || `${b.name} ${b.code} ${b.address || ''}`.toLowerCase().includes(q);
  });
  const selected = ((branches.data || []) as any[]).find((b) => b.id === selectedId) || null;

  const open = (id: string | null) => router.replace(id ? `${pathname}?id=${id}` : pathname, { scroll: false });

  return (
    <div>
      <PageHeader
        title="Branches"
        sub={branches.data ? `${branches.data.length} branches · numbers are for the last 30 days` : undefined}
        actions={
          <>
            <SearchInput value={query} onChange={setQuery} placeholder="Search branches" className="w-64" />
            <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
              New branch
            </Button>
          </>
        }
      />

      <Card>
        {branches.isLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : branches.error ? (
          <ErrorState error={branches.error} onRetry={branches.refetch} />
        ) : (
          <DataTable
            rows={rows}
            rowKey={(r) => r.id}
            onRowClick={(r) => open(r.id)}
            empty={
              <EmptyState
                icon={<Building2 className="size-6" />}
                title={query ? 'No branch matches' : 'No branches yet'}
                sub={query ? 'Try another name or code.' : 'Add your first branch to start taking cars.'}
              />
            }
            columns={[
              {
                key: 'name',
                header: 'Branch',
                sort: (r) => String(r.name).toLowerCase(),
                render: (r) => (
                  <div className="flex items-center gap-3">
                    <span className="rounded-md bg-soft px-1.5 py-0.5 text-[11px] font-bold text-soft-text">{r.code}</span>
                    <div className="min-w-0">
                      <div className="font-semibold">{r.name}</div>
                      <div className="truncate text-[12px] text-ink-500">{r.address || 'No address'}</div>
                    </div>
                  </div>
                ),
              },
              {
                key: 'staff',
                header: 'Staff',
                align: 'right',
                sort: (r) => num(r.staff_count),
                render: (r) => (
                  <span>
                    {count(r.staff_count)}
                    {num(r.suspended_staff_count) > 0 && (
                      <span className="ml-1 text-[12px] text-ink-500">+{count(r.suspended_staff_count)} suspended</span>
                    )}
                  </span>
                ),
              },
              {
                key: 'washes',
                header: 'Washes',
                align: 'right',
                sort: (r) => num(statsById.get(r.id)?.washes),
                render: (r) => count(statsById.get(r.id)?.washes),
              },
              {
                key: 'gross',
                header: 'Takings',
                align: 'right',
                sort: (r) => num(statsById.get(r.id)?.gross_ugx),
                render: (r) => ugx(statsById.get(r.id)?.gross_ugx),
              },
              {
                key: 'commission',
                header: 'Attendant cut',
                align: 'right',
                sort: (r) => num(r.worker_commission_bp),
                render: (r) => `${(num(r.worker_commission_bp) / 100).toLocaleString('en-US')}%`,
              },
              {
                key: 'alert',
                header: 'Ready alert',
                align: 'right',
                render: (r) => `${count(r.ready_alert_minutes)} min`,
              },
              {
                key: 'status',
                header: 'Status',
                render: (r) => (
                  <Chip tone={r.status === 'active' ? 'success' : 'neutral'} dot>
                    {r.status === 'active' ? 'Open' : 'Closed'}
                  </Chip>
                ),
              },
            ]}
          />
        )}
      </Card>

      <NewBranchDialog open={creating} onClose={() => setCreating(false)} onCreated={(id) => open(id)} />

      <SidePanel
        open={!!selectedId}
        onClose={() => open(null)}
        width={560}
        title={selected ? selected.name : 'Branch'}
        sub={selected ? `${selected.code} · added ${ago(selected.created_at)}` : undefined}
      >
        {!selected ? (
          branches.isLoading ? (
            <Skeleton className="h-40" />
          ) : (
            <EmptyState title="Branch not found" sub="It may belong to another organisation." />
          )
        ) : (
          <BranchDetail key={selected.id} branch={selected} stats={statsById.get(selected.id)} />
        )}
      </SidePanel>
    </div>
  );
}

function NewBranchDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [alertMin, setAlertMin] = useState('120');
  const [error, setError] = useState<string | null>(null);

  const create = useAction(
    () =>
      api.createBranch({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        address: address.trim() || undefined,
        phone: phone ? `+256${phone}` : undefined,
        ready_alert_minutes: Number(alertMin) || 120,
      }),
    {
      invalidate: [['branches']],
      success: `${name.trim()} added`,
      onSuccess: (r: any) => {
        close();
        if (r?.id) onCreated(r.id);
      },
    },
  );

  function close() {
    setName('');
    setCode('');
    setAddress('');
    setPhone('');
    setAlertMin('120');
    setError(null);
    onClose();
  }

  const submit = () => {
    if (!name.trim() || !code.trim()) return setError('A branch needs a name and a short code.');
    if (phone && phone.length !== 9) return setError('Enter the full 9-digit phone number, or leave it blank.');
    setError(null);
    create.mutate();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="New branch"
      sub="Customers pick it by name; the code appears on receipts and the branch QR."
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button onClick={submit} loading={create.isPending}>
            Create branch
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <Field label="Name" className="col-span-2">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ntinda Bay" autoFocus />
          </Field>
          <Field label="Code" hint="Up to 10 letters">
            <Input value={code} maxLength={10} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="NTD" />
          </Field>
        </div>
        <Field label="Address">
          <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, area, city" />
        </Field>
        <Field label="Branch phone" hint="Optional">
          <PhoneInput value={phone} onChange={setPhone} />
        </Field>
        <Field label="Ready alert (minutes)" hint="Warn when a washed car has waited this long to be collected.">
          <Input type="number" min={1} value={alertMin} onChange={(e) => setAlertMin(e.target.value)} className="max-w-32 tnum" />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Dialog>
  );
}

function BranchDetail({ branch, stats }: { branch: any; stats?: any }) {
  const [name, setName] = useState<string>(branch.name || '');
  const [address, setAddress] = useState<string>(branch.address || '');
  const [phone, setPhone] = useState<string>(branch.phone ? ugLocalDigits(branch.phone) : '');
  const [alertMin, setAlertMin] = useState<string>(String(branch.ready_alert_minutes ?? 120));
  const [pct, setPct] = useState<string>(String(num(branch.worker_commission_bp) / 100));
  const [error, setError] = useState<string | null>(null);

  const staff = useApi<any[]>(['staff'], api.listStaff);
  const people = ((staff.data || []) as any[])
    .filter((s) => s.branch_id === branch.id)
    .sort(
      (a, b) =>
        (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) ||
        (a.role === 'manager' ? 0 : 1) - (b.role === 'manager' ? 0 : 1) ||
        String(a.full_name).localeCompare(b.full_name),
    );

  const save = useAction(
    () =>
      api.updateBranch(branch.id, {
        name: name.trim(),
        address: address.trim(),
        phone: phone ? `+256${phone}` : branch.phone ? '' : undefined,
        ready_alert_minutes: Number(alertMin),
        worker_commission_pct: Number(pct),
      }),
    { invalidate: [['branches']], success: 'Branch saved' },
  );

  const submit = () => {
    const p = Number(pct);
    const m = Number(alertMin);
    if (!name.trim()) return setError('The branch needs a name.');
    if (!Number.isFinite(p) || p < 0 || p > 100) return setError('Attendant cut must be between 0 and 100%.');
    if (!Number.isInteger(m) || m < 1) return setError('Ready alert must be at least 1 minute.');
    if (phone && phone.length !== 9) return setError('Enter the full 9-digit phone number, or clear it.');
    setError(null);
    save.mutate();
  };

  return (
    <div>
      <PanelSection title="Last 30 days">
        <div className="grid grid-cols-3 gap-3">
          <Mini label="Washes" value={count(stats?.washes)} />
          <Mini label="Takings" value={ugx(stats?.gross_ugx)} />
          <Mini label="Avg ticket" value={ugx(stats?.avg_ticket)} />
          <Mini label="Cancelled" value={count(stats?.cancellations)} />
          <Mini label="Refunds" value={count(stats?.reversals)} />
          <Mini
            label="Cash short"
            value={num(stats?.total_variance) ? ugx(stats?.total_variance) : '—'}
            warn={num(stats?.total_variance) > 0}
          />
        </div>
      </PanelSection>

      <PanelSection title="Settings">
        <div className="space-y-4">
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Address">
            <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, area, city" />
          </Field>
          <Field label="Branch phone">
            <PhoneInput value={phone} onChange={setPhone} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Attendant cut (%)" hint="Share of each paid wash the attendant earns">
              <Input type="number" min={0} max={100} step={0.1} value={pct} onChange={(e) => setPct(e.target.value)} className="tnum" />
            </Field>
            <Field label="Ready alert (minutes)" hint="Flag cars waiting this long">
              <Input type="number" min={1} value={alertMin} onChange={(e) => setAlertMin(e.target.value)} className="tnum" />
            </Field>
          </div>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex justify-end">
            <Button onClick={submit} loading={save.isPending}>
              Save changes
            </Button>
          </div>
        </div>
      </PanelSection>

      <PanelSection title={`Staff (${people.length})`}>
        {staff.isLoading ? (
          <Skeleton className="h-24" />
        ) : people.length === 0 ? (
          <div className="rounded-xl bg-ink-25 px-4 py-6 text-center text-sm text-ink-500">Nobody works here yet.</div>
        ) : (
          <div className="divide-y divide-line-soft rounded-xl border border-line-soft">
            {people.map((s) => (
              <div key={s.id} className="flex items-center gap-3 px-3 py-2.5">
                <Avatar name={s.full_name} size={32} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-ink-900">{s.full_name}</div>
                  <div className="text-[12px] text-ink-500">{phoneDisplay(s.phone)}</div>
                </div>
                {s.status === 'active' ? (
                  <Chip tone={STAFF_ROLE_TONE[s.role] || 'neutral'}>{STAFF_ROLE_LABEL[s.role] || s.role}</Chip>
                ) : (
                  <Chip tone="error">Suspended</Chip>
                )}
              </div>
            ))}
          </div>
        )}
      </PanelSection>

      <PanelSection title="Details">
        <InfoRow label="Code">{branch.code}</InfoRow>
        <InfoRow label="Status">{branch.status === 'active' ? 'Open' : 'Closed'}</InfoRow>
        <InfoRow label="Location">
          {branch.latitude && branch.longitude ? `${num(branch.latitude).toFixed(4)}, ${num(branch.longitude).toFixed(4)}` : 'Not set'}
        </InfoRow>
      </PanelSection>
    </div>
  );
}

function Mini({ label, value, warn }: { label: string; value: React.ReactNode; warn?: boolean }) {
  return (
    <div className="rounded-xl bg-ink-25 px-3 py-2.5">
      <div className="text-[12px] text-ink-500">{label}</div>
      <div className={`tnum mt-0.5 text-[15px] font-bold ${warn ? 'text-error-text' : 'text-ink-900'}`}>{value}</div>
    </div>
  );
}
