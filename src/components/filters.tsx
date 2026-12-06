'use client';

import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { api } from '@/lib/api';
import { daysAgoKampala, todayKampala } from '@/lib/format';
import { useApi } from '@/lib/query';
import { Select, Segmented } from './ui';

export interface Range {
  from: string;
  to: string;
  preset: '7' | '30' | '90' | 'custom';
}

export function useRange(defaultDays: '7' | '30' | '90' = '30') {
  const [range, setRange] = useState<Range>({
    from: daysAgoKampala(Number(defaultDays) - 1),
    to: todayKampala(),
    preset: defaultDays,
  });
  return [range, setRange] as const;
}

/** Preset period (7/30/90 days) or a custom from–to. */
export function RangePicker({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented
        value={value.preset}
        onChange={(p) =>
          p === 'custom'
            ? onChange({ ...value, preset: 'custom' })
            : onChange({ from: daysAgoKampala(Number(p) - 1), to: todayKampala(), preset: p })
        }
        options={[
          { value: '7', label: '7 days' },
          { value: '30', label: '30 days' },
          { value: '90', label: '90 days' },
          { value: 'custom', label: 'Custom' },
        ]}
      />
      {value.preset === 'custom' && (
        <div className="flex items-center gap-2 rounded-xl border border-line bg-card px-3 h-10 text-sm">
          <CalendarDays className="size-4 text-ink-400" />
          <input
            type="date"
            value={value.from}
            max={value.to}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
            className="bg-transparent outline-none tnum"
          />
          <span className="text-ink-400">–</span>
          <input
            type="date"
            value={value.to}
            min={value.from}
            max={todayKampala()}
            onChange={(e) => onChange({ ...value, to: e.target.value })}
            className="bg-transparent outline-none tnum"
          />
        </div>
      )}
    </div>
  );
}

/** One date (daily report). */
export function DatePicker({ value, onChange }: { value: string; onChange: (d: string) => void }) {
  return (
    <div className="flex h-10 items-center gap-2 rounded-xl border border-line bg-card px-3 text-sm">
      <CalendarDays className="size-4 text-ink-400" />
      <input
        type="date"
        value={value}
        max={todayKampala()}
        onChange={(e) => onChange(e.target.value)}
        className="bg-transparent outline-none tnum"
      />
    </div>
  );
}

/** All branches the signed-in org admin/manager can see. */
export function useBranches() {
  return useApi<any[]>(['branches'], api.listBranches);
}

export function BranchSelect({
  value,
  onChange,
  allLabel = 'All branches',
  className,
}: {
  value: string;
  onChange: (id: string) => void;
  allLabel?: string | null;
  className?: string;
}) {
  const { data } = useBranches();
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} className={className ?? 'w-48'}>
      {allLabel !== null && <option value="">{allLabel}</option>}
      {(data || [])
        .filter((b) => b.status !== 'inactive')
        .map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
    </Select>
  );
}
