'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Car, Pencil, Plus, Sparkles, Star } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction, useApi } from '@/lib/query';
import { count } from '@/lib/format';
import { BranchSelect, useBranches } from '@/components/filters';
import {
  Button,
  Card,
  CardHeader,
  Chip,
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
  cx,
  toast,
} from '@/components/ui';
import { ScopeChip, type Scope } from './common';

type Kind = 'vc' | 'svc';
type Editing = { kind: Kind; item: any | null } | null;

/**
 * Car types and wash types side by side. Each is either shared by the whole
 * organisation or private to one branch; managers see both but can only
 * change their own branch's (server rule, mirrored here so they are never
 * offered a control that will simply fail).
 */
export function CataloguePage({ scope }: { scope: Scope }) {
  const { actor } = useAuth();
  const qc = useQueryClient();
  const isOrg = scope === 'org';
  const myBranch: string | undefined = actor?.branch_id || undefined;
  const [branch, setBranch] = useState('');
  const [editing, setEditing] = useState<Editing>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const filter = isOrg ? branch || undefined : myBranch;
  const vcs = useApi<any[]>(['vehicle-classes', filter || ''], () => api.listVehicleClasses(filter));
  const svcs = useApi<any[]>(['services', filter || ''], () => api.listServices(filter));

  const canEdit = (item: any) => isOrg || (!!item.branch_id && item.branch_id === myBranch);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['vehicle-classes'] });
    qc.invalidateQueries({ queryKey: ['services'] });
    qc.invalidateQueries({ queryKey: ['price-matrix'] });
    qc.invalidateQueries({ queryKey: ['points-client'] });
    qc.invalidateQueries({ queryKey: ['points-worker'] });
  };

  /** One-field PATCH with a per-row spinner and a toast on failure. */
  const patch = async (key: string, fn: () => Promise<any>, ok?: string) => {
    setBusy(key);
    try {
      await fn();
      refresh();
      if (ok) toast(ok);
    } catch (e: any) {
      toast(e?.message || 'That did not work. Try again.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const sortedVcs = [...((vcs.data || []) as any[])].sort(
    (a, b) => a.sort_order - b.sort_order || String(a.name).localeCompare(b.name),
  );
  const services = [...((svcs.data || []) as any[])].sort(
    (a, b) => Number(b.active) - Number(a.active) || String(a.name).localeCompare(b.name),
  );

  /** Move a car type one place up/down by swapping order numbers with its neighbour. */
  const move = (i: number, dir: -1 | 1) => {
    const a = sortedVcs[i];
    const b = sortedVcs[i + dir];
    if (!a || !b) return;
    if (!canEdit(a) || !canEdit(b)) {
      toast('Shared car types set the order around yours. Ask the owner to reorder those.', 'error');
      return;
    }
    let updates: Array<[string, number]>;
    if (a.sort_order !== b.sort_order) {
      updates = [
        [a.id, b.sort_order],
        [b.id, a.sort_order],
      ];
    } else {
      // Tied numbers: renumber the whole list in its new order.
      const next = [...sortedVcs];
      next.splice(i, 1);
      next.splice(i + dir, 0, a);
      updates = next.map((v, k) => [v.id, k + 1] as [string, number]).filter(([id, n]) => {
        const v = sortedVcs.find((x) => x.id === id);
        return v && v.sort_order !== n && canEdit(v);
      });
    }
    patch(a.id, () => Promise.all(updates.map(([id, n]) => api.updateVehicleClass(id, { sort_order: n }))));
  };

  return (
    <div>
      <PageHeader
        title="Catalogue"
        sub={
          isOrg
            ? 'The car types you price against and the washes you sell'
            : `${actor?.branch_name || 'Your branch'} · shared types come from the owner; you can add your own`
        }
        actions={
          isOrg ? (
            <div className="w-56">
              <BranchSelect value={branch} onChange={setBranch} allLabel="Every branch" className="w-full" />
            </div>
          ) : undefined
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Car types */}
        <Card className="self-start">
          <CardHeader
            title="Car types"
            sub={vcs.data ? `${count(sortedVcs.filter((v) => v.active).length)} available · ordered as staff see them` : undefined}
            action={
              <Button size="sm" variant="tonal" icon={<Plus className="size-4" />} onClick={() => setEditing({ kind: 'vc', item: null })}>
                Add car type
              </Button>
            }
          />
          {vcs.isLoading ? (
            <ListSkeleton />
          ) : vcs.error ? (
            <ErrorState error={vcs.error} onRetry={vcs.refetch} />
          ) : sortedVcs.length === 0 ? (
            <EmptyState icon={<Car className="size-6" />} title="No car types yet" sub="Add the vehicle classes you price against." />
          ) : (
            <ul className="px-2 pb-3">
              {sortedVcs.map((v, i) => {
                const editable = canEdit(v);
                return (
                  <li key={v.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-ink-25">
                    <span
                      className={cx(
                        'flex size-7 shrink-0 items-center justify-center rounded-lg text-[12px] font-bold tnum',
                        v.active ? 'bg-soft text-soft-text' : 'bg-ink-50 text-ink-500',
                      )}
                    >
                      {v.sort_order}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className={cx('truncate font-semibold', v.active ? 'text-ink-900' : 'text-ink-500 line-through')}>{v.name}</div>
                      <div className="mt-0.5">
                        <ScopeChip branchId={v.branch_id} branchName={v.branch_name} mine={!isOrg && v.branch_id === myBranch} />
                      </div>
                    </div>
                    <div className="flex items-center">
                      <IconButton label="Move up" disabled={i === 0 || busy === v.id || !editable} onClick={() => move(i, -1)} className="disabled:opacity-30">
                        <ArrowUp className="size-4" />
                      </IconButton>
                      <IconButton
                        label="Move down"
                        disabled={i === sortedVcs.length - 1 || busy === v.id || !editable}
                        onClick={() => move(i, 1)}
                        className="disabled:opacity-30"
                      >
                        <ArrowDown className="size-4" />
                      </IconButton>
                      <IconButton label="Rename" disabled={!editable} onClick={() => setEditing({ kind: 'vc', item: v })} className="disabled:opacity-30">
                        <Pencil className="size-4" />
                      </IconButton>
                    </div>
                    <AvailToggle
                      on={v.active}
                      disabled={busy === v.id || !editable}
                      label={`${v.name} available`}
                      onChange={(next) =>
                        patch(v.id, () => api.updateVehicleClass(v.id, { active: next }), `${v.name} ${next ? 'is available again' : 'hidden'}`)
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* Wash types */}
        <Card className="self-start">
          <CardHeader
            title="Wash types"
            sub={svcs.data ? `${count(services.filter((s) => s.active).length)} available` : undefined}
            action={
              <Button size="sm" variant="tonal" icon={<Plus className="size-4" />} onClick={() => setEditing({ kind: 'svc', item: null })}>
                Add wash type
              </Button>
            }
          />
          {svcs.isLoading ? (
            <ListSkeleton />
          ) : svcs.error ? (
            <ErrorState error={svcs.error} onRetry={svcs.refetch} />
          ) : services.length === 0 ? (
            <EmptyState icon={<Sparkles className="size-6" />} title="No wash types yet" sub="Add the services you offer." />
          ) : (
            <ul className="px-2 pb-3">
              {services.map((s) => {
                const editable = canEdit(s);
                return (
                  <li key={s.id} className="rounded-xl px-3 py-2.5 hover:bg-ink-25">
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <div className={cx('truncate font-semibold', s.active ? 'text-ink-900' : 'text-ink-500 line-through')}>{s.name}</div>
                        {s.description && <div className="truncate text-[12px] text-ink-500">{s.description}</div>}
                      </div>
                      <IconButton label="Rename" disabled={!editable} onClick={() => setEditing({ kind: 'svc', item: s })} className="disabled:opacity-30">
                        <Pencil className="size-4" />
                      </IconButton>
                      <AvailToggle
                        on={s.active}
                        disabled={busy === s.id || !editable}
                        label={`${s.name} available`}
                        onChange={(next) =>
                          patch(s.id, () => api.updateService(s.id, { active: next }), `${s.name} ${next ? 'is available again' : 'hidden'}`)
                        }
                      />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <ScopeChip branchId={s.branch_id} branchName={s.branch_name} mine={!isOrg && s.branch_id === myBranch} />
                      {s.is_default ? (
                        <Chip tone="warning">
                          <Star className="size-3 fill-current" /> Default wash
                        </Chip>
                      ) : (
                        <button
                          type="button"
                          disabled={busy === s.id || !editable || !s.active}
                          onClick={() => patch(s.id, () => api.updateService(s.id, { is_default: true }), `${s.name} is now the default`)}
                          className="rounded-full bg-ink-50 px-2.5 py-0.5 text-[12px] font-semibold text-ink-600 transition hover:bg-soft hover:text-soft-text disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                        >
                          Make default
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy === s.id || !editable}
                        onClick={() => patch(s.id, () => api.updateService(s.id, { earns_point: !s.earns_point }))}
                        title={s.earns_point ? 'Click to stop this wash earning customer points' : 'Click to let this wash earn customer points'}
                        className={cx(
                          'rounded-full px-2.5 py-0.5 text-[12px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer',
                          s.earns_point ? 'bg-tint-success text-tint-success-text' : 'bg-ink-50 text-ink-600 hover:bg-soft',
                        )}
                      >
                        {s.earns_point ? `Earns ${count(s.client_points_awarded)} pts` : 'No points'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="border-t border-line-soft px-5 py-3 text-[12px] text-ink-500">
            The default wash is picked when a car is booked without choosing one. How many points each wash gives is set in Points
            &amp; loyalty.
            {!isOrg && ' Items for all branches belong to the owner; only they can change those.'}
          </p>
        </Card>
      </div>

      <EditDialog
        key={editing ? `${editing.kind}-${editing.item?.id || 'new'}` : 'closed'}
        editing={editing}
        onClose={() => setEditing(null)}
        scope={scope}
        defaultBranch={isOrg ? branch : myBranch || ''}
        nextSortOrder={sortedVcs.reduce((m, v) => Math.max(m, v.sort_order), 0) + 1}
        onDone={refresh}
      />
    </div>
  );
}

function AvailToggle({ on, disabled, label, onChange }: { on: boolean; disabled?: boolean; label: string; onChange: (v: boolean) => void }) {
  return (
    <div className="flex w-[108px] shrink-0 items-center justify-end gap-2">
      <span className={cx('text-[12px] font-semibold', on ? 'text-success-text' : 'text-ink-500')}>{on ? 'Available' : 'Hidden'}</span>
      <Toggle checked={on} onChange={onChange} disabled={disabled} label={label} />
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-2 px-5 pb-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Skeleton key={i} className="h-12" />
      ))}
    </div>
  );
}

function EditDialog({
  editing,
  onClose,
  scope,
  defaultBranch,
  nextSortOrder,
  onDone,
}: {
  editing: Editing;
  onClose: () => void;
  scope: Scope;
  defaultBranch: string;
  nextSortOrder: number;
  onDone: () => void;
}) {
  const { actor } = useAuth();
  const isOrg = scope === 'org';
  const branches = useBranches();
  const item = editing?.item;
  const isVc = editing?.kind === 'vc';
  const [name, setName] = useState<string>(item?.name || '');
  const [description, setDescription] = useState<string>(item?.description || '');
  const [sortOrder, setSortOrder] = useState<string>(String(item?.sort_order ?? nextSortOrder));
  const [isDefault, setIsDefault] = useState(false);
  const [earns, setEarns] = useState(true);
  const [target, setTarget] = useState<string>(defaultBranch);
  const [error, setError] = useState<string | null>(null);

  const save = useAction(
    async () => {
      const n = name.trim();
      if (isVc) {
        if (item) return api.updateVehicleClass(item.id, { name: n !== item.name ? n : undefined, sort_order: Number(sortOrder) });
        return api.createVehicleClass({ name: n, sort_order: Number(sortOrder), branch_id: isOrg ? target || null : undefined });
      }
      if (item) {
        return api.updateService(item.id, {
          name: n !== item.name ? n : undefined,
          description: description.trim() !== (item.description || '') ? description.trim() : undefined,
        });
      }
      return api.createService({
        name: n,
        description: description.trim() || undefined,
        is_default: isDefault,
        earns_point: earns,
        branch_id: isOrg ? target || null : undefined,
      });
    },
    {
      success: item ? 'Saved' : `${name.trim()} added`,
      onSuccess: () => {
        onDone();
        onClose();
      },
    },
  );

  const submit = () => {
    if (!name.trim()) return setError('Enter a name.');
    if (isVc && (!Number.isInteger(Number(sortOrder)) || Number(sortOrder) < 0)) return setError('Order must be 0 or more.');
    const unchanged =
      item &&
      name.trim() === item.name &&
      (isVc ? Number(sortOrder) === item.sort_order : description.trim() === (item.description || ''));
    if (unchanged) return onClose();
    setError(null);
    save.mutate();
  };

  const what = isVc ? 'car type' : 'wash type';
  return (
    <Dialog
      open={!!editing}
      onClose={onClose}
      title={item ? `Edit ${what}` : `New ${what}`}
      sub={isVc ? 'A vehicle class you price against' : 'A service customers can buy'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={save.isPending}>
            {item ? 'Save' : 'Create'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={isVc ? 'e.g. Motorbike' : 'e.g. Wax polish'} autoFocus />
        </Field>
        {isVc ? (
          <Field label="Order" hint="Lower numbers show first in the staff app">
            <Input type="number" min={0} value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} className="max-w-28 tnum" />
          </Field>
        ) : (
          <Field label="Description" hint="Optional — shown to staff when they pick it">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} className="min-h-16" />
          </Field>
        )}
        {!item && !isVc && (
          <div className="space-y-3 rounded-xl bg-ink-25 p-4">
            <label className="flex items-center justify-between gap-3 text-sm font-semibold text-ink-800">
              Earns customer points
              <Toggle checked={earns} onChange={setEarns} label="Earns customer points" />
            </label>
            <label className="flex items-center justify-between gap-3 text-sm font-semibold text-ink-800">
              Make this the default wash
              <Toggle checked={isDefault} onChange={setIsDefault} label="Default wash" />
            </label>
          </div>
        )}
        {!item && (
          <Field label="Offered at" hint={isOrg ? 'All branches, or just one' : undefined}>
            {isOrg ? (
              <Select value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">All branches</option>
                {((branches.data || []) as any[]).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} only
                  </option>
                ))}
              </Select>
            ) : (
              <div className="flex h-10 items-center rounded-xl bg-ink-50 px-3 text-sm text-ink-600">
                {actor?.branch_name || 'Your branch'} only
              </div>
            )}
          </Field>
        )}
        {!item && <Notice tone="info">Set its prices on the Prices page once it is added.</Notice>}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Dialog>
  );
}
