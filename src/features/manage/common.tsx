'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

/**
 * Bits shared by the management pages (branches, staff, catalogue, prices,
 * points, customers, support). Org admins see the whole organisation; managers
 * are pinned to their own branch server-side, so the UI mirrors that with a
 * `scope` prop rather than guessing from the URL.
 */

import { useMemo } from 'react';
import { useBranches } from '@/components/filters';
import { Chip } from '@/components/ui';
import type { Tone } from '@/lib/format';

export type Scope = 'org' | 'branch';

/** Whole numbers typed into a field; anything else reads as 0. */
export function toInt(s: string | number | null | undefined): number {
  const n = parseInt(String(s ?? '').replace(/[^\d-]/g, ''), 10);
  return Number.isFinite(n) ? n : 0;
}

/** Digits only, for amount fields ("15,000" → "15000"). */
export function digitsOnly(s: string): string {
  return s.replace(/\D/g, '');
}

/** branch id → name, from the branches the caller can see. */
export function useBranchNames() {
  const { data } = useBranches();
  return useMemo(() => new Map<string, string>((data || []).map((b: any) => [b.id, b.name])), [data]);
}

export const STAFF_ROLE_LABEL: Record<string, string> = {
  orgadmin: 'Owner',
  manager: 'Branch manager',
  worker: 'Attendant',
};

export const STAFF_ROLE_TONE: Record<string, Tone> = {
  orgadmin: 'primary',
  manager: 'info',
  worker: 'neutral',
};

/** "Whole organisation" vs "<Branch> only" for a catalogue row. */
export function ScopeChip({ branchId, branchName, mine }: { branchId: string | null; branchName?: string | null; mine?: boolean }) {
  if (!branchId) return <Chip tone="neutral">All branches</Chip>;
  return <Chip tone="primary">{mine ? 'Your branch' : `${branchName || 'Branch'} only`}</Chip>;
}

/** A label + value line used in side panels. */
export function InfoRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-line-soft py-2.5 text-sm last:border-0">
      <span className="shrink-0 text-ink-500">{label}</span>
      <span className="min-w-0 text-right font-semibold text-ink-800">{children}</span>
    </div>
  );
}

/** Section title inside a side panel. */
export function PanelSection({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-[13px] font-bold uppercase tracking-wide text-ink-500">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}
