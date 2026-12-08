'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { Check, History, Plus, RotateCcw, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction, useApi } from '@/lib/query';
import { ago, dateTime, num, ugx } from '@/lib/format';
import { BranchSelect } from '@/components/filters';
import {
  Button,
  Card,
  CardHeader,
  Chip,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  IconButton,
  Notice,
  PageHeader,
  SidePanel,
  Skeleton,
  cx,
} from '@/components/ui';
import { digitsOnly, useBranchNames, type Scope } from './common';

type Cell = { service: any; vc: any; m: any | undefined };

/**
 * The price grid: wash types down, car types across. With no branch picked an
 * org admin edits the org-wide default; with a branch picked (always, for a
 * manager) a cell edits that branch's override and can be reset back to the
 * org price. A type private to the branch has no org price to override, so
 * its price is written as the type's own (org-scope) row — the server rule.
 */
export function PricesPage({ scope }: { scope: Scope }) {
  const { actor } = useAuth();
  const isOrg = scope === 'org';
  const [picked, setPicked] = useState('');
  const branch = isOrg ? picked : actor?.branch_id || '';
  const branchNames = useBranchNames();
  const [editing, setEditing] = useState<string | null>(null);
  const [value, setValue] = useState('');
  const [resetting, setResetting] = useState<Cell | null>(null);
  const [history, setHistory] = useState(false);

  const matrix = useApi(['price-matrix', branch], () => api.getPriceMatrix(branch || undefined));
  const services = ((matrix.data?.services || []) as any[]).slice().sort((a, b) => String(a.name).localeCompare(b.name));
  const vcs = ((matrix.data?.vehicle_classes || []) as any[]).slice().sort((a, b) => a.sort_order - b.sort_order);
  const cells = new Map<string, any>(((matrix.data?.matrix || []) as any[]).map((m) => [`${m.service_id}|${m.vehicle_class_id}`, m]));
  const svcById = new Map(services.map((s) => [s.id, s]));
  const vcById = new Map(vcs.map((v) => [v.id, v]));

  // A combo of two different branches' private types can never be sold, so
  // it is not "missing" a price.
  const sellable = (s: any, v: any) => !(s?.branch_id && v?.branch_id && s.branch_id !== v.branch_id);
  const missing = ((matrix.data?.missing || []) as any[]).filter((x) => sellable(svcById.get(x.service_id), vcById.get(x.vehicle_class_id)));

  const ownType = (s: any, v: any) => !!branch && s.branch_id === branch && v.branch_id === branch;

  const save = useAction(
    ({ s, v, price }: { s: any; v: any; price: number }) => {
      const body = { service_id: s.id, vehicle_class_id: v.id, price_ugx: price };
      return branch && !ownType(s, v) ? api.setBranchPrice(branch, body) : api.setOrgPrice(body);
    },
    {
      invalidate: [['price-matrix'], ['price-history']],
      success: 'Price saved',
      onSuccess: () => setEditing(null),
    },
  );

  // The matrix carries no price-row ids, so to remove an override we upsert
  // it at its current value (the PUT returns the row and its id) and then
  // delete that id. The org price applies again straight after.
  const reset = useAction(
    async (c: Cell) => {
      const row = await api.setBranchPrice(branch, {
        service_id: c.service.id,
        vehicle_class_id: c.vc.id,
        price_ugx: num(c.m?.branch_price_ugx ?? c.m?.effective_price_ugx),
      });
      return api.deleteBranchPrice(branch, row.id);
    },
    {
      invalidate: [['price-matrix'], ['price-history']],
      success: 'Back on the org price',
      onSuccess: () => setResetting(null),
    },
  );

  const start = (key: string, current?: number) => {
    setEditing(key);
    setValue(current != null ? String(current) : '');
  };
  const commit = (s: any, v: any) => {
    if (value.trim() === '') return;
    save.mutate({ s, v, price: Number(value) });
  };

  const overrides = ((matrix.data?.matrix || []) as any[]).filter((m) => m.source === 'branch_override').length;
  const branchLabel = branch ? branchNames.get(branch) || actor?.branch_name || 'This branch' : null;

  return (
    <div>
      <PageHeader
        title="Prices"
        sub={
          branch
            ? `${branchLabel}: ${overrides} branch price${overrides === 1 ? '' : 's'}, the rest follow the org price`
            : 'Org-wide prices. Every branch uses these unless it sets its own.'
        }
        actions={
          <>
            {isOrg && (
              <div className="w-60">
                <BranchSelect
                  value={picked}
                  onChange={(id) => {
                    setPicked(id);
                    setEditing(null);
                  }}
                  allLabel="All branches (org price)"
                  className="w-full"
                />
              </div>
            )}
            <Button variant="secondary" icon={<History className="size-4" />} onClick={() => setHistory(true)}>
              Price history
            </Button>
          </>
        }
      />

      {missing.length > 0 && (
        <div className="mb-5">
          <Notice tone="warning">
            <span className="font-bold">
              {missing.length} combination{missing.length === 1 ? ' has' : 's have'} no price
            </span>
            {' — staff cannot start these washes: '}
            {missing
              .slice(0, 8)
              .map((x) => `${svcById.get(x.service_id)?.name || 'Wash'} × ${vcById.get(x.vehicle_class_id)?.name || 'Car'}`)
              .join(', ')}
            {missing.length > 8 ? ` and ${missing.length - 8} more` : ''}.
          </Notice>
        </div>
      )}

      <Card>
        <CardHeader
          title={branch ? `${branchLabel} prices` : 'Org prices'}
          sub="Click a price to change it. Press Enter to save, Esc to cancel."
          action={
            branch ? (
              <div className="flex items-center gap-2 text-[12px] text-ink-500">
                <Chip tone="primary">Branch price</Chip>
                <Chip tone="neutral">Org price</Chip>
              </div>
            ) : undefined
          }
        />
        {matrix.isLoading ? (
          <div className="space-y-2 px-5 pb-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : matrix.error ? (
          <ErrorState error={matrix.error} onRetry={matrix.refetch} />
        ) : !services.length || !vcs.length ? (
          <EmptyState title="Nothing to price yet" sub="Add car types and wash types on the Catalogue page first." />
        ) : (
          <div className="scroll-thin overflow-auto pb-2 pr-3">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 min-w-[160px] border-b border-line bg-card px-4 py-3 text-left text-[12px] font-semibold text-ink-500 shadow-[inset_-1px_0_0_var(--color-line)]">
                    Wash type
                  </th>
                  {vcs.map((v) => (
                    <th key={v.id} className="min-w-[142px] border-b border-line px-3 py-3 text-right text-[12px] font-semibold text-ink-500">
                      <div className="text-ink-800">{v.name}</div>
                      {v.branch_id && <div className="font-medium text-ink-500">{branchNames.get(v.branch_id) || 'Branch'} only</div>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {services.map((s) => (
                  <tr key={s.id} className="border-b border-line-soft last:border-0">
                    <td className="sticky left-0 z-10 bg-card px-4 py-2.5 shadow-[inset_-1px_0_0_var(--color-line)]">
                      <div className="font-semibold text-ink-900">{s.name}</div>
                      <div className="text-[12px] text-ink-500">
                        {[s.is_default ? 'Default wash' : '', s.branch_id ? `${branchNames.get(s.branch_id) || 'Branch'} only` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </td>
                    {vcs.map((v) => {
                      const key = `${s.id}|${v.id}`;
                      const m = cells.get(key);
                      if (!sellable(s, v)) {
                        return (
                          <td key={key} className="px-3 py-2.5 text-right text-[12px] text-ink-500">
                            Not offered together
                          </td>
                        );
                      }
                      const isOverride = m?.source === 'branch_override';
                      const own = ownType(s, v);
                      return (
                        <td key={key} className="px-2 py-1.5 text-right align-top">
                          {editing === key ? (
                            <div className="flex flex-col items-end gap-1.5">
                              <input
                                autoFocus
                                inputMode="numeric"
                                value={value ? Number(value).toLocaleString('en-US') : ''}
                                onChange={(e) => setValue(digitsOnly(e.target.value))}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commit(s, v);
                                  if (e.key === 'Escape') setEditing(null);
                                }}
                                placeholder="UGX"
                                className="tnum h-9 w-full rounded-lg border border-violet-400 bg-card px-2 text-right text-sm font-semibold text-ink-900 outline-none ring-4 ring-violet-100"
                              />
                              <div className="flex gap-1">
                                <IconButton label="Save price" onClick={() => commit(s, v)} disabled={save.isPending} className="size-8">
                                  <Check className="size-4" />
                                </IconButton>
                                <IconButton label="Cancel" onClick={() => setEditing(null)} className="size-8">
                                  <X className="size-4" />
                                </IconButton>
                              </div>
                            </div>
                          ) : (
                            <div className="group flex flex-col items-end">
                              <button
                                type="button"
                                onClick={() => start(key, m?.effective_price_ugx)}
                                title={m?.updated_by ? `Last changed by ${m.updated_by} ${ago(m.updated_at)}` : undefined}
                                aria-label={m ? undefined : `Set the ${s.name} price for ${v.name}`}
                                className={cx(
                                  'w-full rounded-lg px-2 py-1.5 text-right transition cursor-pointer',
                                  m ? 'hover:bg-soft' : 'flex h-9 items-center justify-center gap-1.5 border border-dashed border-warning text-warning-text hover:bg-warning-soft',
                                )}
                              >
                                {m ? (
                                  <span className="tnum font-semibold text-ink-900">{ugx(m.effective_price_ugx)}</span>
                                ) : (
                                  <>
                                    <Plus className="size-3.5" />
                                    <span className="text-[13px] font-semibold">Set price</span>
                                  </>
                                )}
                                {m && branch && (
                                  <span className="mt-0.5 flex justify-end">
                                    {own ? (
                                      <Chip tone="primary" className="!text-[11px]">
                                        Branch type
                                      </Chip>
                                    ) : isOverride ? (
                                      <Chip tone="primary" className="!text-[11px]">
                                        Branch price
                                      </Chip>
                                    ) : (
                                      <Chip tone="neutral" className="!text-[11px]">
                                        Org price
                                      </Chip>
                                    )}
                                  </span>
                                )}
                              </button>
                              {isOverride && (
                                <button
                                  type="button"
                                  onClick={() => setResetting({ service: s, vc: v, m })}
                                  className="mt-0.5 inline-flex items-center gap-1 whitespace-nowrap pr-2 text-[11px] font-semibold text-violet-600 hover:underline cursor-pointer"
                                >
                                  <RotateCcw className="size-3" />
                                  {m.org_price_ugx != null ? `Reset to ${ugx(m.org_price_ugx)}` : 'Remove branch price'}
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-3 text-[12px] text-ink-500">
        A price change applies to new washes only; cars already booked keep the price they were booked at.
      </p>

      <ConfirmDialog
        open={!!resetting}
        onClose={() => setResetting(null)}
        onConfirm={() => resetting && reset.mutate(resetting)}
        loading={reset.isPending}
        title="Reset to the org price?"
        confirmLabel="Reset"
        body={
          resetting && (
            <>
              {resetting.service.name} for a {resetting.vc.name} at {branchLabel} goes from{' '}
              <b>{ugx(resetting.m?.branch_price_ugx)}</b> back to{' '}
              {resetting.m?.org_price_ugx != null ? <b>{ugx(resetting.m.org_price_ugx)}</b> : 'no price (there is no org price yet)'}, and
              will follow any future org price change.
            </>
          )
        }
      />

      <SidePanel open={history} onClose={() => setHistory(false)} title="Price history" sub="The last 100 price changes" width={520}>
        {history && <PriceHistory branchNames={branchNames} />}
      </SidePanel>
    </div>
  );
}

function PriceHistory({ branchNames }: { branchNames: Map<string, string> }) {
  const h = useApi<any[]>(['price-history'], () => api.getPriceHistory());
  if (h.isLoading) return <Skeleton className="h-60" />;
  if (h.error) return <ErrorState error={h.error} onRetry={h.refetch} />;
  const rows = (h.data || []) as any[];
  if (!rows.length) return <EmptyState title="No price changes yet" />;
  return (
    <ol className="space-y-1">
      {rows.map((r) => {
        const before = r.before?.price_ugx;
        const after = r.after?.price_ugx;
        const where = r.after?.branch_id ? branchNames.get(r.after.branch_id) || 'A branch' : null;
        const up = before != null && after != null && num(after) > num(before);
        const down = before != null && after != null && num(after) < num(before);
        return (
          <li key={r.id} className="rounded-xl px-3 py-3 hover:bg-ink-25">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-ink-900">
                  {before != null ? (
                    <>
                      <span className="tnum text-ink-500 line-through">{ugx(before)}</span>
                      <span className="mx-1.5 text-ink-500">→</span>
                    </>
                  ) : null}
                  <span className="tnum">{ugx(after)}</span>
                </div>
                <div className="mt-0.5 text-[12px] text-ink-500">
                  {r.actor_name || 'Someone'} · {dateTime(r.created_at)}
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Chip tone={where ? 'primary' : 'neutral'}>{where ? `${where} price` : 'Org price'}</Chip>
                {before == null ? (
                  <span className="text-[11px] font-semibold text-ink-500">New price</span>
                ) : up ? (
                  <span className="text-[11px] font-semibold text-error-text">Up {ugx(num(after) - num(before))}</span>
                ) : down ? (
                  <span className="text-[11px] font-semibold text-success-text">Down {ugx(num(before) - num(after))}</span>
                ) : (
                  <span className="text-[11px] font-semibold text-ink-500">No change</span>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
