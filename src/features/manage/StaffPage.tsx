'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useMemo, useState } from 'react';
import { UserPlus, Users } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction, useApi } from '@/lib/query';
import { ago, dateTime, num, phoneDisplay, ugLocalDigits, ugx } from '@/lib/format';
import { BranchSelect, useBranches } from '@/components/filters';
import {
  Avatar,
  Button,
  Card,
  Chip,
  ConfirmDialog,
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
  Segmented,
  Select,
  SidePanel,
  Skeleton,
  Toggle,
} from '@/components/ui';
import { InfoRow, PanelSection, STAFF_ROLE_LABEL, STAFF_ROLE_TONE, type Scope } from './common';

type Role = 'orgadmin' | 'manager' | 'worker';

/** "Sarah Nakato" → "sarah.nakato"; the internal handle shown in reports. */
function deriveUsername(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .join('.');
}

/**
 * Staff list for an org admin (everyone) or a manager (their branch; they can
 * only add attendants and cannot change role or branch — the server says so).
 */
export function StaffPage({ scope }: { scope: Scope }) {
  const { actor } = useAuth();
  const isOrg = scope === 'org';
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<'' | Role>('');
  const [branch, setBranch] = useState('');
  const [showSuspended, setShowSuspended] = useState(false);
  const [adding, setAdding] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const staff = useApi<any[]>(['staff'], api.listStaff);
  const wallets = useApi(['wallets', ''], () => api.listWallets());
  const holds = useMemo(
    () => new Map<string, number>(((wallets.data?.staff || []) as any[]).map((w) => [w.staff_id, num(w.owes_ugx)])),
    [wallets.data],
  );

  const all = (staff.data || []) as any[];
  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, '');
  const rows = all
    .filter((s) => showSuspended || s.status === 'active')
    .filter((s) => !role || s.role === role)
    .filter((s) => !branch || s.branch_id === branch)
    .filter(
      (s) =>
        !q ||
        `${s.full_name} ${s.username || ''}`.toLowerCase().includes(q) ||
        (digits.length >= 3 && String(s.phone || '').replace(/\D/g, '').includes(digits)),
    )
    .sort(
      (a, b) =>
        (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) ||
        rank(a.role) - rank(b.role) ||
        String(a.full_name).localeCompare(b.full_name),
    );
  const activeCount = all.filter((s) => s.status === 'active').length;
  const suspendedCount = all.length - activeCount;
  const selected = all.find((s) => s.id === selectedId) || null;

  return (
    <div>
      <PageHeader
        title="Staff"
        sub={
          staff.data
            ? `${activeCount} active${suspendedCount ? ` · ${suspendedCount} suspended` : ''}${
                !isOrg && actor?.branch_name ? ` · ${actor.branch_name}` : ''
              }`
            : undefined
        }
        actions={
          <Button icon={<UserPlus className="size-4" />} onClick={() => setAdding(true)}>
            Add staff
          </Button>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-line-soft px-5 py-4">
          <SearchInput value={query} onChange={setQuery} placeholder="Search by name or phone" className="w-72" />
          <div className="w-44">
            <Select value={role} onChange={(e) => setRole(e.target.value as '' | Role)}>
              <option value="">All roles</option>
              {isOrg && <option value="orgadmin">Owners</option>}
              <option value="manager">Branch managers</option>
              <option value="worker">Attendants</option>
            </Select>
          </div>
          {isOrg && (
            <div className="w-52">
              <BranchSelect value={branch} onChange={setBranch} className="w-full" />
            </div>
          )}
          <label className="ml-auto flex items-center gap-2 text-[13px] font-semibold text-ink-700">
            <Toggle checked={showSuspended} onChange={setShowSuspended} label="Show suspended staff" />
            Show suspended{suspendedCount ? ` (${suspendedCount})` : ''}
          </label>
        </div>

        {staff.isLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : staff.error ? (
          <ErrorState error={staff.error} onRetry={staff.refetch} />
        ) : (
          <DataTable
            rows={rows}
            rowKey={(r) => r.id}
            onRowClick={(r) => setSelectedId(r.id)}
            empty={
              <EmptyState
                icon={<Users className="size-6" />}
                title={all.length ? 'Nobody matches' : 'No staff yet'}
                sub={all.length ? 'Try another name, phone, role or branch.' : 'Add your first team member to get started.'}
              />
            }
            columns={[
              {
                key: 'name',
                header: 'Name',
                sort: (r) => String(r.full_name).toLowerCase(),
                render: (r) => (
                  <div className="flex items-center gap-3">
                    <Avatar name={r.full_name} size={32} />
                    <div className="min-w-0">
                      <div className={r.status === 'active' ? 'font-semibold' : 'font-semibold text-ink-500'}>{r.full_name}</div>
                      <div className="text-[12px] text-ink-500">@{r.username}</div>
                    </div>
                  </div>
                ),
              },
              {
                key: 'role',
                header: 'Role',
                sort: (r) => rank(r.role),
                render: (r) => <Chip tone={STAFF_ROLE_TONE[r.role] || 'neutral'}>{STAFF_ROLE_LABEL[r.role] || r.role}</Chip>,
              },
              ...(isOrg
                ? [
                    {
                      key: 'branch',
                      header: 'Branch',
                      sort: (r: any) => String(r.branch_name || ''),
                      render: (r: any) => r.branch_name || <span className="text-ink-500">Head office</span>,
                    },
                  ]
                : []),
              {
                key: 'phone',
                header: 'Phone',
                render: (r) =>
                  r.phone ? <span className="tnum">{phoneDisplay(r.phone)}</span> : <span className="text-error-text">No phone</span>,
              },
              {
                key: 'held',
                header: 'Cash held',
                align: 'right',
                sort: (r) => holds.get(r.id) || 0,
                render: (r) => (holds.get(r.id) ? ugx(holds.get(r.id)) : <span className="text-ink-500">—</span>),
              },
              {
                key: 'status',
                header: 'Status',
                render: (r) => (
                  <Chip tone={r.status === 'active' ? 'success' : 'error'} dot>
                    {r.status === 'active' ? 'Active' : 'Suspended'}
                  </Chip>
                ),
              },
              {
                key: 'login',
                header: 'Last sign-in',
                align: 'right',
                sort: (r) => (r.last_login_at ? new Date(r.last_login_at).getTime() : 0),
                render: (r) => <span className="text-ink-600">{r.last_login_at ? ago(r.last_login_at) : 'Never'}</span>,
              },
            ]}
          />
        )}
      </Card>

      <AddStaffDialog open={adding} onClose={() => setAdding(false)} scope={scope} existing={all} defaultBranch={branch} />

      <SidePanel
        open={!!selected}
        onClose={() => setSelectedId(null)}
        title={selected?.full_name || ''}
        sub={selected ? `@${selected.username} · ${STAFF_ROLE_LABEL[selected.role] || selected.role}` : undefined}
      >
        {selected && <StaffDetail key={selected.id} member={selected} scope={scope} held={holds.get(selected.id) || 0} />}
      </SidePanel>
    </div>
  );
}

function rank(role: string) {
  return role === 'orgadmin' ? 0 : role === 'manager' ? 1 : 2;
}

function AddStaffDialog({
  open,
  onClose,
  scope,
  existing,
  defaultBranch,
}: {
  open: boolean;
  onClose: () => void;
  scope: Scope;
  existing: any[];
  defaultBranch: string;
}) {
  const { actor } = useAuth();
  const isOrg = scope === 'org';
  const branches = useBranches();
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('worker');
  const [branchId, setBranchId] = useState('');
  const [error, setError] = useState<string | null>(null);

  // The handle follows the name until someone types their own; a clash with
  // an existing handle gets the last digits of the phone appended.
  const taken = new Set(existing.map((s) => String(s.username).toLowerCase()));
  let autoName = deriveUsername(fullName);
  if (autoName && taken.has(autoName)) autoName = `${autoName}${phone.slice(-3) || existing.length}`;
  const handle = usernameEdited ? username : autoName;
  const chosenBranch = isOrg ? branchId || defaultBranch : actor?.branch_id || '';

  function reset() {
    setFullName('');
    setUsername('');
    setUsernameEdited(false);
    setPhone('');
    setEmail('');
    setRole('worker');
    setBranchId('');
    setError(null);
  }
  const close = () => {
    reset();
    onClose();
  };

  const create = useAction(
    () =>
      api.createStaff({
        full_name: fullName.trim(),
        username: handle.trim(),
        email: email.trim() || undefined,
        phone: `+256${phone}`,
        role,
        branch_id: role === 'orgadmin' ? undefined : chosenBranch,
      }),
    {
      invalidate: [['staff'], ['branches']],
      success: (r: any) => `${fullName.trim()} added — they sign in with ${r?.phone_display || phoneDisplay(`+256${phone}`)}`,
      onSuccess: () => close(),
    },
  );

  const submit = () => {
    if (!fullName.trim()) return setError('Enter their full name.');
    if (!handle.trim()) return setError('Enter a username.');
    if (phone.length !== 9) return setError('A phone number is required — it is how they sign in.');
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) return setError('That email does not look right. Leave it blank if unsure.');
    if (role !== 'orgadmin' && !chosenBranch) return setError('Choose the branch they work at.');
    setError(null);
    create.mutate();
  };

  const roleOptions: Array<{ value: Role; label: string }> = isOrg
    ? [
        { value: 'worker', label: 'Attendant' },
        { value: 'manager', label: 'Branch manager' },
        { value: 'orgadmin', label: 'Owner' },
      ]
    : [{ value: 'worker', label: 'Attendant' }];

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Add staff"
      sub="They sign in with their phone and a one-time code. No password to share."
      footer={
        <>
          <Button variant="secondary" onClick={close}>
            Cancel
          </Button>
          <Button onClick={submit} loading={create.isPending}>
            Create staff
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Full name">
          <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Sarah Nakato" autoFocus />
        </Field>
        <Field label="Phone number" hint="Used to sign in, and to call about cash and jobs.">
          <PhoneInput value={phone} onChange={setPhone} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Username" hint="Their handle in reports and activity">
            <Input
              value={handle}
              onChange={(e) => {
                setUsernameEdited(true);
                setUsername(e.target.value.replace(/\s/g, '').toLowerCase());
              }}
              placeholder="sarah.nakato"
            />
          </Field>
          <Field label="Email" hint="Optional — nothing is sent to it">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="sarah@example.com" />
          </Field>
        </div>
        <Field label="Role">
          {roleOptions.length > 1 ? (
            <Segmented value={role} onChange={setRole} options={roleOptions} />
          ) : (
            <div className="flex h-10 items-center rounded-xl bg-ink-50 px-3 text-sm text-ink-600">Attendant</div>
          )}
        </Field>
        {role !== 'orgadmin' && (
          <Field label="Branch">
            {isOrg ? (
              <Select value={chosenBranch} onChange={(e) => setBranchId(e.target.value)}>
                <option value="">Choose a branch…</option>
                {((branches.data || []) as any[])
                  .filter((b) => b.status !== 'inactive')
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
              </Select>
            ) : (
              <div className="flex h-10 items-center rounded-xl bg-ink-50 px-3 text-sm text-ink-600">
                {actor?.branch_name || 'Your branch'}
              </div>
            )}
          </Field>
        )}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Dialog>
  );
}

function StaffDetail({ member, scope, held }: { member: any; scope: Scope; held: number }) {
  const { actor } = useAuth();
  const isOrg = scope === 'org';
  const branches = useBranches();
  const [fullName, setFullName] = useState<string>(member.full_name || '');
  const [phone, setPhone] = useState<string>(member.phone ? ugLocalDigits(member.phone) : '');
  const [email, setEmail] = useState<string>(member.email || '');
  const [role, setRole] = useState<Role>(member.role);
  const [branchId, setBranchId] = useState<string>(member.branch_id || '');
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const isSelf = actor?.id === member.id;
  const active = member.status === 'active';

  const save = useAction(
    () => {
      // PATCH /staff/:id takes full_name, email, phone, role, branch_id; it
      // rejects an empty email, and role/branch are org-admin only.
      const body: Record<string, any> = {};
      if (fullName.trim() !== member.full_name) body.full_name = fullName.trim();
      if (`+256${phone}` !== member.phone) body.phone = `+256${phone}`;
      if (email.trim() && email.trim() !== (member.email || '')) body.email = email.trim();
      if (isOrg && role !== member.role) body.role = role;
      if (isOrg && role !== 'orgadmin' && branchId && branchId !== member.branch_id) body.branch_id = branchId;
      return api.updateStaff(member.id, body);
    },
    { invalidate: [['staff'], ['branches']], success: 'Saved' },
  );

  const toggle = useAction(() => (active ? api.suspendStaff(member.id) : api.activateStaff(member.id)), {
    invalidate: [['staff'], ['branches']],
    success: active ? `${member.full_name} suspended` : `${member.full_name} can sign in again`,
    onSuccess: () => setConfirming(false),
  });

  const dirty =
    fullName.trim() !== member.full_name ||
    `+256${phone}` !== member.phone ||
    (email.trim() !== '' && email.trim() !== (member.email || '')) ||
    (isOrg && role !== member.role) ||
    (isOrg && role !== 'orgadmin' && branchId !== (member.branch_id || ''));

  const submit = () => {
    if (!fullName.trim()) return setError('Enter their full name.');
    if (phone.length !== 9) return setError('Enter the full 9-digit phone number.');
    if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) return setError('That email does not look right.');
    if (isOrg && role === 'orgadmin' && member.role !== 'orgadmin') {
      return setError('An owner has no branch. Make owners from "Add staff" instead.');
    }
    if (isOrg && role !== 'orgadmin' && !branchId) return setError('Choose the branch they work at.');
    setError(null);
    save.mutate();
  };

  return (
    <div>
      <PanelSection title="Status">
        <div className="flex items-center justify-between gap-3 rounded-xl bg-ink-25 px-4 py-3">
          <div>
            <Chip tone={active ? 'success' : 'error'} dot>
              {active ? 'Active' : 'Suspended'}
            </Chip>
            <div className="mt-1.5 text-[12px] text-ink-500">
              {active ? 'Can sign in and take cars.' : 'Cannot sign in, open a shift or wash a car.'}
            </div>
          </div>
          {!isSelf && (
            <Button variant={active ? 'secondary' : 'success'} size="sm" onClick={() => setConfirming(true)}>
              {active ? 'Suspend' : 'Activate'}
            </Button>
          )}
        </div>
      </PanelSection>

      <PanelSection title="Details">
        <div className="space-y-4">
          <Field label="Full name">
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </Field>
          <Field label="Phone number" hint="Changing it changes the number they sign in with.">
            <PhoneInput value={phone} onChange={setPhone} />
          </Field>
          <Field label="Email" hint="Optional contact only">
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
          </Field>
          {isOrg && !isSelf && (
            <>
              <Field label="Role">
                <Select value={role} onChange={(e) => setRole(e.target.value as Role)}>
                  <option value="worker">Attendant</option>
                  <option value="manager">Branch manager</option>
                  {member.role === 'orgadmin' && <option value="orgadmin">Owner</option>}
                </Select>
              </Field>
              {role !== 'orgadmin' && (
                <Field label="Branch">
                  <Select value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                    <option value="">Choose a branch…</option>
                    {((branches.data || []) as any[]).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
            </>
          )}
          {!isOrg && (
            <p className="text-[12px] text-ink-500">Only the owner can change someone&apos;s role or branch.</p>
          )}
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex justify-end">
            <Button onClick={submit} loading={save.isPending} disabled={!dirty}>
              Save changes
            </Button>
          </div>
        </div>
      </PanelSection>

      <PanelSection title="Account">
        <InfoRow label="Username">@{member.username}</InfoRow>
        <InfoRow label="Branch">{member.branch_name || 'Head office'}</InfoRow>
        <InfoRow label="Cash held">{held ? ugx(held) : 'None'}</InfoRow>
        <InfoRow label="Last sign-in">{member.last_login_at ? dateTime(member.last_login_at) : 'Never'}</InfoRow>
        <InfoRow label="Added">{dateTime(member.created_at)}</InfoRow>
      </PanelSection>

      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => toggle.mutate()}
        loading={toggle.isPending}
        danger={active}
        title={active ? `Suspend ${member.full_name}?` : `Activate ${member.full_name}?`}
        confirmLabel={active ? 'Suspend' : 'Activate'}
        body={
          active
            ? `They won't be able to sign in, open a shift or take cars until activated again. Nothing is deleted.${
                held ? ` They still hold ${ugx(held)} in cash — collect it first.` : ''
              }`
            : 'They will be able to sign in with their phone again.'
        }
      />
    </div>
  );
}
