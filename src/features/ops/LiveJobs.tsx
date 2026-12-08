'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, ChevronDown, Clock, Droplets, Gavel, MapPin, Phone, User } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { minutes, num, timeOnly, ugx } from '@/lib/format';
import { BranchSelect, useBranches } from '@/components/filters';
import { Card, Chip, EmptyState, ErrorState, PageHeader, SearchInput, Skeleton, cx } from '@/components/ui';
import { WashPanel } from './WashPanel';
import { minutesBetween, useNow, type Scope } from './shared';

const POLL = 8_000;
/** Washing longer than this is "long" — the same line the stale report draws. */
const LONG_WASH_MIN = 30;
/** A booking nobody has picked up for this long is worth a look. */
const LONG_WAIT_MIN = 15;
/** Fallback when a branch has no ready_alert_minutes. */
const DEFAULT_READY_ALERT = 120;

type Col = 'requested' | 'in_progress' | 'ready';

const COLUMNS: Array<{ key: Col; title: string; sub: string; icon: React.ReactNode; tone: 'info' | 'warning' | 'primary' }> = [
  { key: 'requested', title: 'Booked', sub: 'Waiting for a worker', icon: <CalendarClock className="size-4" />, tone: 'info' },
  { key: 'in_progress', title: 'Washing', sub: 'Being washed now', icon: <Droplets className="size-4" />, tone: 'warning' },
  { key: 'ready', title: 'Ready', sub: 'Washed, waiting to pay', icon: <CheckCircle2 className="size-4" />, tone: 'primary' },
];

/**
 * The live board: every car booked, washing or ready, refreshed every 8
 * seconds, with cars waiting too long on a strip above. Click a car for its
 * details and the reverse / correct / resolve actions.
 */
export function LiveJobs({ scope }: { scope: Scope }) {
  const [branch, setBranch] = useState('');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [showAttention, setShowAttention] = useState(false);
  const now = useNow(15_000);
  const b = scope === 'org' ? branch || undefined : undefined;

  const requested = useApi(['washes', 'requested', b], () => api.listWashes({ status: 'requested', branch_id: b }), { poll: POLL });
  const washing = useApi(['washes', 'in_progress', b], () => api.listWashes({ status: 'in_progress', branch_id: b }), { poll: POLL });
  const ready = useApi(['washes', 'ready', b], () => api.listWashes({ status: 'ready', branch_id: b }), { poll: POLL });
  const disputed = useApi(['washes', 'disputed', b], () => api.listWashes({ status: 'disputed', branch_id: b }), { poll: POLL });
  const stale = useApi(['stale'], api.stale, { poll: POLL });
  const branches = useBranches();

  const alertFor = useMemo(() => {
    const m = new Map<string, number>();
    for (const br of (branches.data || []) as any[]) m.set(br.id, num(br.ready_alert_minutes) || DEFAULT_READY_ALERT);
    return m;
  }, [branches.data]);

  const match = (w: any) => {
    if (!q.trim()) return true;
    const s = q.trim().toLowerCase();
    return [w.plate, w.job_no, w.started_by_name, w.client_name].some((v) => String(v || '').toLowerCase().includes(s));
  };

  // The car that has waited longest goes first: that is the one to look at.
  const longest = (col: Col) => (x: any, y: any) => minutesBetween(sinceOf(col, y), now) - minutesBetween(sinceOf(col, x), now);
  const lists: Record<Col, any[]> = {
    requested: ((requested.data || []) as any[]).filter(match).sort(longest('requested')),
    in_progress: ((washing.data || []) as any[]).filter(match).sort(longest('in_progress')),
    ready: ((ready.data || []) as any[]).filter(match).sort(longest('ready')),
  };
  const queries = { requested, in_progress: washing, ready };

  const here = (r: any) => !b || r.branch_id === b;
  const staleReady = ((stale.data?.stale_ready || []) as any[]).filter(here);
  const staleWashing = ((stale.data?.long_in_progress || []) as any[]).filter(here);
  const disputes = ((disputed.data || []) as any[]).filter(match);
  const attention = staleReady.length + staleWashing.length + disputes.length;

  const updated = Math.max(requested.dataUpdatedAt, washing.dataUpdatedAt, ready.dataUpdatedAt);

  return (
    <div>
      <PageHeader
        title="Live jobs"
        sub={
          <span className="inline-flex items-center gap-2">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-success" />
            </span>
            Refreshes every 8 seconds{updated ? ` · updated ${timeOnly(new Date(updated).toISOString())}` : ''}
          </span>
        }
        actions={
          <>
            <div className="w-56"><SearchInput value={q} onChange={setQ} placeholder="Plate, job or name" /></div>
            {scope === 'org' && <div className="w-48"><BranchSelect value={branch} onChange={setBranch} className="w-full" /></div>}
          </>
        }
      />

      {/* Needs attention: one line; the cars themselves only when asked for */}
      {attention > 0 && (
        <Card className="mb-5 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowAttention((v) => !v)}
            aria-expanded={showAttention}
            className="flex w-full cursor-pointer items-center gap-3 px-5 py-3.5 text-left"
          >
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-tint-error text-tint-error-fg">
              <AlertTriangle className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold text-ink-900">Needs attention · {attention}</span>
              <span className="block truncate text-[12px] text-ink-600">
                {[
                  staleReady.length && `${staleReady.length} ready but not collected`,
                  staleWashing.length && `${staleWashing.length} washing over ${LONG_WASH_MIN} min`,
                  disputes.length && `${disputes.length} disputed`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-1 text-[13px] font-semibold text-violet-700">
              {showAttention ? 'Hide' : 'Show'}
              <ChevronDown className={cx('size-4 transition', showAttention && 'rotate-180')} />
            </span>
          </button>
          {showAttention && (
            <div className="scroll-thin grid grid-cols-1 max-h-[300px] gap-3 overflow-y-auto border-t border-line-soft p-4 sm:grid-cols-2 lg:grid-cols-3">
            {disputes.map((w) => (
              <StaleTile
                key={`d-${w.id}`}
                onClick={() => setOpenId(w.id)}
                title={w.plate || w.job_no}
                job={w.job_no}
                chip={<Chip tone="error">Disputed</Chip>}
                line={`${w.vehicle_class_name} · ${ugx(w.amount_ugx || w.quoted_amount_ugx)}`}
                branch={scope === 'org' ? w.branch_name : undefined}
                worker={w.started_by_name}
                icon={<Gavel className="size-3.5" />}
              />
            ))}
            {staleReady.map((w) => (
              <StaleTile
                key={`r-${w.id}`}
                onClick={() => setOpenId(w.id)}
                title={w.plate || w.job_no}
                job={w.job_no}
                chip={<Chip tone="error">Ready {minutes(w.minutes_ready)}</Chip>}
                line={`${w.vehicle_class_name} · washed, not paid`}
                branch={scope === 'org' ? w.branch_name : undefined}
                worker={w.worker_name}
                phone={w.worker_phone}
              />
            ))}
            {staleWashing.map((w) => (
              <StaleTile
                key={`w-${w.id}`}
                onClick={() => setOpenId(w.id)}
                title={w.plate || w.job_no}
                job={w.job_no}
                chip={<Chip tone="warning">Washing {minutes(w.minutes_open)}</Chip>}
                line={`${w.vehicle_class_name} · started ${timeOnly(w.started_at)}`}
                branch={scope === 'org' ? w.branch_name : undefined}
                worker={w.worker_name}
                phone={w.worker_phone}
              />
            ))}
            </div>
          )}
        </Card>
      )}

      {/* Board */}
      <div className="grid grid-cols-1 gap-5 lg:h-[calc(100vh-16rem)] lg:min-h-[420px] lg:grid-cols-3">
        {COLUMNS.map((c) => {
          const qy = queries[c.key];
          const rows = lists[c.key];
          return (
            <section key={c.key} className="flex min-h-[320px] min-w-0 flex-col rounded-[18px] bg-ink-25 p-3 lg:min-h-0">
              <div className="mb-3 flex items-center justify-between px-2 pt-1">
                <div className="flex items-center gap-2">
                  <Chip tone={c.tone}>
                    {c.icon}
                    {c.title}
                  </Chip>
                  <span className="text-[12px] text-ink-500">{c.sub}</span>
                </div>
                <span className="tnum rounded-full bg-card px-2.5 py-0.5 text-[13px] font-bold text-ink-800 shadow-sm">
                  {qy.isLoading ? '…' : rows.length}
                </span>
              </div>
              <div className="scroll-thin flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-1">
                {qy.isLoading ? (
                  Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[84px] rounded-xl" />)
                ) : qy.error ? (
                  <Card>
                    <ErrorState error={qy.error} onRetry={qy.refetch} />
                  </Card>
                ) : rows.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-line">
                    <EmptyState
                      title={c.key === 'requested' ? 'Nobody waiting' : c.key === 'in_progress' ? 'No cars washing' : 'No cars waiting to pay'}
                      sub={c.key === 'requested' ? 'Bookings show up the moment a customer scans in.' : undefined}
                    />
                  </div>
                ) : (
                  rows.map((w) => (
                    <JobCard
                      key={w.id}
                      w={w}
                      col={c.key}
                      now={now}
                      showBranch={scope === 'org'}
                      readyAlert={alertFor.get(w.branch_id) || DEFAULT_READY_ALERT}
                      onClick={() => setOpenId(w.id)}
                    />
                  ))
                )}
                {rows.length >= 50 && (
                  <div className="px-2 text-[12px] text-ink-500">Showing the latest 50. Pick a branch to narrow it down.</div>
                )}
              </div>
            </section>
          );
        })}
      </div>

      <WashPanel washId={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

/** When the car entered its current stage. */
function sinceOf(col: Col, w: any) {
  return col === 'requested' ? w.created_at : col === 'in_progress' ? w.started_at : w.wash_done_at;
}

function JobCard({
  w,
  col,
  now,
  showBranch,
  readyAlert,
  onClick,
}: {
  w: any;
  col: Col;
  now: number;
  showBranch: boolean;
  readyAlert: number;
  onClick: () => void;
}) {
  const m = minutesBetween(sinceOf(col, w), now);
  const limit = col === 'requested' ? LONG_WAIT_MIN : col === 'in_progress' ? LONG_WASH_MIN : readyAlert;
  // Past its limit is amber; a whole day past is red. Red stays rare, so it still means something.
  const level: 'ok' | 'late' | 'stuck' = m > 24 * 60 && m > limit ? 'stuck' : m > limit ? 'late' : 'ok';
  const who = col === 'requested' ? w.started_by_name || 'Not assigned yet' : w.started_by_name || '—';

  return (
    <button
      type="button"
      onClick={onClick}
      className="relative w-full shrink-0 cursor-pointer overflow-hidden rounded-xl bg-card px-3.5 py-3 text-left shadow-card transition hover:-translate-y-0.5"
    >
      {level !== 'ok' && <span className={cx('absolute inset-y-0 left-0 w-1', level === 'stuck' ? 'bg-error' : 'bg-warning')} />}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-[15px] font-bold tracking-wide text-ink-900">{w.plate || 'No plate'}</span>
          <span className="shrink-0 text-[11px] font-semibold text-ink-500">{w.job_no}</span>
        </div>
        <Chip tone={level === 'stuck' ? 'error' : level === 'late' ? 'warning' : 'neutral'}>
          <Clock className="size-3" />
          {minutes(m)}
        </Chip>
      </div>
      <div className="mt-1 flex items-baseline justify-between gap-2 text-[13px]">
        <span className="truncate font-medium text-ink-700">{[w.vehicle_class_name, w.service_name].filter(Boolean).join(' · ')}</span>
        <span className="tnum shrink-0 font-semibold text-ink-900">{ugx(w.amount_ugx || w.quoted_amount_ugx)}</span>
      </div>
      <div className="mt-1.5 flex min-w-0 items-center gap-x-3 text-[12px] text-ink-600">
        <span className="inline-flex min-w-0 items-center gap-1">
          <User className="size-3.5 shrink-0" />
          <span className="truncate">{who}</span>
        </span>
        {showBranch && (
          <span className="inline-flex min-w-0 items-center gap-1">
            <MapPin className="size-3.5 shrink-0" />
            <span className="truncate">{w.branch_name}</span>
          </span>
        )}
      </div>
    </button>
  );
}

function StaleTile({
  title,
  job,
  chip,
  line,
  branch,
  worker,
  phone,
  icon,
  onClick,
}: {
  title: string;
  job: string;
  chip: React.ReactNode;
  line: string;
  branch?: string;
  worker?: string;
  phone?: string | null;
  icon?: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => e.key === 'Enter' && onClick()}
      className="w-full min-w-0 cursor-pointer rounded-2xl border border-line bg-card p-3.5 transition hover:bg-ink-25"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 truncate text-[15px] font-bold text-ink-900">
            {icon}
            {title}
          </div>
          <div className="text-[11px] font-semibold text-ink-500">{job}</div>
        </div>
        {chip}
      </div>
      <div className="mt-2 truncate text-[12px] text-ink-600">{line}</div>
      <div className="mt-2 flex items-center gap-3 text-[12px] text-ink-600">
        {worker && (
          <span className="inline-flex min-w-0 items-center gap-1 truncate">
            <User className="size-3.5 shrink-0" />
            {worker}
          </span>
        )}
        {branch && (
          <span className="inline-flex min-w-0 items-center gap-1 truncate">
            <MapPin className="size-3.5 shrink-0" />
            {branch}
          </span>
        )}
        {phone && (
          <a
            href={`tel:${phone}`}
            onClick={(e) => e.stopPropagation()}
            className="ml-auto inline-flex items-center gap-1 font-semibold text-violet-600 hover:underline"
          >
            <Phone className="size-3.5" />
            Call
          </a>
        )}
      </div>
    </div>
  );
}
