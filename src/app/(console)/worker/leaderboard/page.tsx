'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { Medal, Trophy } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/query';
import { count, num } from '@/lib/format';
import { Avatar, Card, EmptyState, ErrorState, PageHeader, Segmented, Skeleton, cx } from '@/components/ui';

type Period = 'week' | 'month' | 'all';

// Gold, silver, bronze from the theme's tints — each medal also carries its rank number.
const MEDAL = ['text-tint-warning-fg', 'text-ink-400', 'text-accent-text'];
const PERIOD_WORD: Record<Period, string> = { week: 'this week', month: 'this month', all: 'all time' };

/** The branch's workers ranked by points, with this worker picked out. */
export default function WorkerLeaderboard() {
  const { actor } = useAuth();
  const [period, setPeriod] = useState<Period>('week');
  const board = useApi(['worker', 'leaderboard', period], () => api.leaderboard(period));
  const rows = (board.data || []) as any[];
  const me = rows.find((r) => r.id === actor?.id);
  const top = Math.max(1, ...rows.map((r) => num(r.points)));

  return (
    <div>
      <PageHeader
        title="Leaderboard"
        sub={`${actor?.branch_name || 'Your branch'} · ranked by points earned ${PERIOD_WORD[period]}`}
        actions={
          <Segmented
            value={period}
            onChange={setPeriod}
            options={[
              { value: 'week', label: 'This week' },
              { value: 'month', label: 'This month' },
              { value: 'all', label: 'All time' },
            ]}
          />
        }
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <div className="bg-grad-strip rounded-[22px] p-6 text-white shadow-card">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-white/75">
            <Trophy className="size-4" /> Your rank {PERIOD_WORD[period]}
          </div>
          {board.isLoading ? (
            <Skeleton className="mt-3 h-12 w-24 bg-white/20" />
          ) : me ? (
            <>
              <div className="tnum mt-2 text-[48px] font-bold leading-none">#{me.rank}</div>
              <div className="tnum mt-2 text-[14px] text-white/85">
                {count(me.points)} points · {count(me.washes)} cars · of {rows.length} on the board
              </div>
              {me.rank > 1 && (
                <div className="mt-4 rounded-xl bg-white/10 px-4 py-3 text-[13px] text-white/90">
                  {(() => {
                    const ahead = rows[me.rank - 2];
                    const gap = num(ahead?.points) - num(me.points);
                    return gap > 0 ? `${count(gap)} points to pass ${ahead.full_name}` : `Level with ${ahead?.full_name} — one more car moves you up`;
                  })()}
                </div>
              )}
            </>
          ) : (
            <div className="mt-2 text-[15px] font-semibold">Wash a car to get on the board.</div>
          )}
        </div>

        <Card className="lg:col-span-2">
          {board.isLoading ? (
            <div className="space-y-2 p-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-14" />
              ))}
            </div>
          ) : board.error ? (
            <ErrorState error={board.error} onRetry={board.refetch} />
          ) : !rows.length ? (
            <EmptyState title="Nobody on the board yet" />
          ) : (
            <ol className="divide-y divide-line-soft">
              {rows.map((r) => {
                const isMe = r.id === actor?.id;
                const medal = r.rank <= 3 && num(r.points) > 0;
                return (
                  <li key={r.id} className={cx('flex items-center gap-4 px-5 py-3', isMe && 'bg-soft')}>
                    <span className="flex w-12 items-center gap-1">
                      {medal ? <Medal className={cx('size-5', MEDAL[r.rank - 1])} aria-label={`Rank ${r.rank} medal`} /> : <span className="size-5" />}
                      <span className="tnum text-[15px] font-bold text-ink-800">{r.rank}</span>
                    </span>
                    <Avatar name={r.full_name} size={36} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[14px] font-semibold text-ink-900">{r.full_name}</span>
                        {isMe && <span className="rounded-full bg-violet-500 px-2 py-0.5 text-[11px] font-bold text-white">You</span>}
                      </span>
                      <span className="mt-1 block h-1.5 max-w-xs rounded-full bg-soft-track">
                        <span className="bg-grad-action block h-1.5 rounded-full" style={{ width: `${(num(r.points) / top) * 100}%` }} />
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="tnum block text-[15px] font-bold text-ink-900">{count(r.points)} pts</span>
                      <span className="tnum block text-[12px] text-ink-500">{count(r.washes)} cars</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}
