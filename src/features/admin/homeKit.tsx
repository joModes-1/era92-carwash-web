'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- report rows come untyped from the API, as on the other console pages */

import Link from 'next/link';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cx } from '@/components/ui';

/**
 * The phone app's admin building blocks (mobile/src/components/admin/kit.tsx),
 * redrawn for the web so the owner's Home looks the same on both: soft white
 * cards with a violet shadow, colour-tinted tiles with the icon on a white
 * chip, status pills, gradient bars and the gradient button. Same sizes,
 * same colours (the `tint-*` and `soft` theme tokens), same wording.
 */

export type TintTone = 'primary' | 'info' | 'warning' | 'success' | 'error' | 'neutral';
export type PillTone = 'bad' | 'warn' | 'ok' | 'info' | 'blue' | 'neutral';

const TINT: Record<TintTone, { bg: string; fg: string; text: string }> = {
  primary: { bg: 'bg-tint-primary', fg: 'text-tint-primary-fg', text: 'text-tint-primary-text' },
  info: { bg: 'bg-tint-info', fg: 'text-tint-info-fg', text: 'text-tint-info-text' },
  warning: { bg: 'bg-tint-warning', fg: 'text-tint-warning-fg', text: 'text-tint-warning-text' },
  success: { bg: 'bg-tint-success', fg: 'text-tint-success-fg', text: 'text-tint-success-text' },
  error: { bg: 'bg-tint-error', fg: 'text-tint-error-fg', text: 'text-tint-error-text' },
  neutral: { bg: 'bg-ink-50', fg: 'text-ink-500', text: 'text-ink-600' },
};
const PILL: Record<PillTone, TintTone> = {
  bad: 'error', warn: 'warning', ok: 'success', info: 'primary', blue: 'info', neutral: 'neutral',
};

/** The app's brand gradient: violet into navy, across (or down, for chart columns). */
export const BRAND = 'linear-gradient(99.29deg, #AC00FF 3.92%, #283B8F 77.06%)';
const BRAND_DOWN = 'linear-gradient(180deg, #AC00FF 0%, #283B8F 100%)';

export function SoftCard({ children, className, flush }: { children: React.ReactNode; className?: string; flush?: boolean }) {
  return <div className={cx('rounded-[22px] bg-card shadow-card', flush ? 'px-4 py-1' : 'p-4', className)}>{children}</div>;
}

/** A group heading ("Needs attention") with an optional pill on the right. */
export function Section({ title, right }: { title: string; right?: React.ReactNode }) {
  return (
    <div className="mx-0.5 mb-3 mt-1 flex items-center justify-between">
      <h2 className="text-[16px] font-bold text-ink-900">{title}</h2>
      {right}
    </div>
  );
}

export function Pill({ tone = 'info', label }: { tone?: PillTone; label: string }) {
  const t = TINT[PILL[tone]];
  return (
    <span className={cx('inline-flex shrink-0 items-center rounded-[10px] px-2.5 py-1 text-[12px] font-bold', t.bg, t.text)}>
      {label}
    </span>
  );
}

/**
 * A tinted figure: icon on a white chip and label, the number large, a supporting line.
 * Without an icon the label is the small grey one, and `small` is the app's Stat size.
 */
export function Tile({
  icon, tone, label, value, sub, subClass, href, small, valueClass,
}: {
  icon?: React.ReactNode; tone: TintTone; label: string; value: string; sub?: string; subClass?: string; href?: string;
  small?: boolean; valueClass?: string;
}) {
  const t = TINT[tone];
  const body = (
    <>
      <div className="flex items-center gap-2">
        {icon ? <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-white', t.fg)}>{icon}</span> : null}
        <span className={cx('truncate', icon ? 'text-[14px] font-semibold text-ink-900' : 'text-[12px] font-medium text-ink-500')}>{label}</span>
      </div>
      <div
        className={cx(
          'mb-0.5 truncate font-extrabold tabular-nums',
          small ? 'mt-1.5 text-[28px] leading-[34px]' : 'mt-2.5 text-[34px] leading-[40px]',
          valueClass || 'text-ink-900',
        )}
      >
        {value}
      </div>
      {sub ? <div className={cx('truncate text-[12px] font-medium leading-4', subClass || 'text-ink-500')}>{sub}</div> : null}
    </>
  );
  const cls = cx('block rounded-[22px] p-3.5', t.bg, href && 'transition hover:brightness-[0.97]');
  return href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** A row inside a flush card: leading slot, title and a small line, trailing slot, chevron. */
export function Row({
  leading, title, sub, trailing, href, onClick, last, chevron, children,
}: {
  leading?: React.ReactNode; title: string; sub?: string; trailing?: React.ReactNode; href?: string; onClick?: () => void;
  last?: boolean; chevron?: boolean; children?: React.ReactNode;
}) {
  const body = (
    <>
      {leading}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold leading-5 text-ink-900">{title}</span>
        {sub ? <span className="mt-[3px] line-clamp-2 block whitespace-pre-line text-[12px] font-medium leading-[17px] text-ink-500">{sub}</span> : null}
        {children}
      </span>
      {trailing}
      {chevron ? <ChevronRight className="size-4 shrink-0 text-ink-500" /> : null}
    </>
  );
  const cls = cx('flex min-h-11 w-full items-center gap-3 py-3 text-left', !last && 'border-b border-line-soft');
  if (href) return <Link href={href} className={cx(cls, 'transition hover:opacity-75')}>{body}</Link>;
  if (onClick) return <button type="button" onClick={onClick} className={cx(cls, 'transition hover:opacity-75')}>{body}</button>;
  return <div className={cls}>{body}</div>;
}

/** A round icon on a tint — the leading mark of a row. */
export function IconChip({ icon, tone = 'primary', square }: { icon: React.ReactNode; tone?: TintTone; square?: boolean }) {
  const t = TINT[tone];
  return (
    <span className={cx('flex shrink-0 items-center justify-center', square ? 'size-11 rounded-[14px]' : 'size-10 rounded-full', t.bg, t.fg)}>
      {icon}
    </span>
  );
}

/** The gradient button. */
export function BrandButton({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-3 h-[50px] w-full rounded-[25px] text-[15px] font-bold text-white shadow-btn transition hover:brightness-110"
      style={{ backgroundImage: BRAND }}
    >
      {children}
    </button>
  );
}

/** The soft violet chip with a caret, holding a plain select so it works with mouse and keyboard. */
export function BranchChip({
  value, onChange, branches,
}: {
  value: string; onChange: (id: string) => void; branches: { id: string; name: string }[];
}) {
  const name = branches.find((b) => b.id === value)?.name || 'All branches';
  return (
    <label className="relative inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-[22px] bg-soft px-4 text-[14px] font-semibold text-soft-text">
      {name}
      <ChevronDown className="size-3.5" />
      <select
        aria-label="Branch"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        <option value="">All branches</option>
        {branches.map((b) => (
          <option key={b.id} value={b.id}>{b.name}</option>
        ))}
      </select>
    </label>
  );
}

/** Rounded gradient columns with a label under each; an empty column is a short tint. */
export function BarChart({ values, labels, height = 96 }: { values: number[]; labels: string[]; height?: number }) {
  const max = Math.max(...values, 1);
  return (
    <div>
      <div className="mt-4 flex items-end gap-1.5" style={{ height }}>
        {values.map((v, i) => (
          <div key={i} className="flex h-full flex-1 flex-col justify-end" title={`${labels[i]}: ${v}`}>
            {v > 0 ? (
              <div className="w-full rounded-[10px]" style={{ height: `${Math.max(6, (v / max) * 100)}%`, backgroundImage: BRAND_DOWN }} />
            ) : (
              <div className="h-1.5 rounded-[3px] bg-soft-track" />
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5">
        {labels.map((l, i) => (
          <span key={i} className="flex-1 truncate text-center text-[11px] font-medium text-ink-500">{l}</span>
        ))}
      </div>
    </div>
  );
}

/** One bar split into parts, e.g. cash against mobile money. */
export function SplitBar({ parts }: { parts: { value: number; color: string }[] }) {
  const total = parts.reduce((t, p) => t + p.value, 0);
  return (
    <div className="my-3 flex h-2.5 gap-[3px] overflow-hidden rounded-[5px]">
      {total > 0 ? (
        parts.filter((p) => p.value > 0).map((p, i) => (
          <div key={i} className="rounded-[5px]" style={{ flex: p.value, backgroundColor: p.color }} />
        ))
      ) : (
        <div className="flex-1 bg-soft-track" />
      )}
    </div>
  );
}

/** A small tinted figure box — "Cash 381K" beside "Mobile money 238K". */
export function Met({ tone, label, value }: { tone: TintTone; label: string; value: string }) {
  const t = TINT[tone];
  return (
    <div className={cx('flex-1 rounded-[14px] px-3 py-2.5', t.bg, t.text)}>
      <div className="truncate text-[12px] font-semibold">{label}</div>
      <div className="mt-1 truncate text-[16px] font-extrabold tabular-nums">{value}</div>
    </div>
  );
}

/** The gradient banner: a white icon on glass, then whatever goes beside it ("TOP WASHER"). */
export function Banner({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3.5 rounded-[22px] p-[18px] text-white" style={{ backgroundImage: BRAND }}>
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white/20">{icon}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/** The soft violet note with an info mark. */
export function Note({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5 rounded-2xl bg-soft-note px-3.5 py-3 text-[13px] font-medium leading-[18px] text-soft-note-text">
      <span className="mt-px shrink-0">{icon}</span>
      <span>{children}</span>
    </div>
  );
}

/** A label over a figure on a pale violet — "Expected UGX 270,000". */
export function KeyFig({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 flex-1 rounded-[14px] bg-[#F6EEFB] px-3 py-2.5">
      <div className="text-[12px] font-medium leading-4 text-ink-500">{label}</div>
      <div className="mt-0.5 truncate text-[15px] font-bold tabular-nums text-ink-900">{value}</div>
    </div>
  );
}

/** One choice of a few, drawn as the app's chips: soft violet, filled with the brand gradient when on. */
export function Seg<T extends string>({
  options, value, onChange,
}: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <div className="flex gap-2 overflow-x-auto" role="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={cx(
              'h-11 shrink-0 rounded-[22px] px-4 text-[14px] font-semibold transition',
              on ? 'text-white' : 'bg-soft text-soft-text hover:brightness-[0.97]',
            )}
            style={on ? { backgroundImage: BRAND } : undefined}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** A rounded progress bar filled with the brand gradient. */
export function ProgressBar({ fraction, className }: { fraction: number; className?: string }) {
  const pct = Math.max(0, Math.min(1, fraction)) * 100;
  return (
    <div className={cx('h-2.5 overflow-hidden rounded-[5px] bg-soft-track', className)}>
      {pct > 0 ? <div className="h-full rounded-[5px]" style={{ width: `${pct}%`, backgroundImage: BRAND }} /> : null}
    </div>
  );
}

/** The app's small in-card button: gradient when primary, soft violet otherwise. Pass href for a link (Call). */
export function SmallButton({
  children, onClick, href, primary, icon,
}: {
  children: React.ReactNode; onClick?: () => void; href?: string; primary?: boolean; icon?: React.ReactNode;
}) {
  const cls = cx(
    'flex h-10 flex-1 items-center justify-center gap-2 rounded-[20px] px-3.5 text-[13px] font-bold transition',
    primary ? 'text-white shadow-btn hover:brightness-110' : 'bg-soft text-soft-text hover:brightness-[0.97]',
  );
  const style = primary ? { backgroundImage: BRAND } : undefined;
  return href ? (
    <a href={href} className={cls} style={style}>{icon}{children}</a>
  ) : (
    <button type="button" onClick={onClick} className={cls} style={style}>{icon}{children}</button>
  );
}

// ── Formatting, as the app's adminData.ts ──

/** 3,210,000 → "3.2M", 640,000 → "640K", 900 → "900". */
export function compact(n: number) {
  const v = Math.abs(n);
  if (v >= 1_000_000) return `${(n / 1_000_000).toFixed(v >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (v >= 1_000) return `${Math.round(n / 1000)}K`;
  return `${Math.round(n)}`;
}

/** Minutes → "3h 10m" / "45 min" / "44 days". */
export function duration(minutes: number) {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h >= 48) return `${Math.floor(h / 24)} days`;
  return `${h}h${m % 60 ? ` ${m % 60}m` : ''}`;
}

const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
export const minutesSince = (iso?: string | null) => (iso ? (Date.now() - new Date(iso).getTime()) / 60000 : 0);
/** An ISO time → "16:40". */
export const clock = (iso?: string | null) => (iso ? hhmm(new Date(iso)) : '');

/** "since yesterday 16:40", "since Thu, Nov 12", "4 hours" — how long cash has been held. */
export function sinceText(iso?: string | null) {
  if (!iso) return 'never handed in';
  const d = new Date(iso);
  const mins = minutesSince(iso);
  if (mins < 60) return `${Math.max(1, Math.round(mins))} min`;
  if (mins < 24 * 60 && d.getDate() === new Date().getDate()) return `${Math.round(mins / 60)} hours`;
  if (mins < 48 * 60) return `since yesterday ${hhmm(d)}`;
  return `since ${d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}`;
}

export const weekday = (iso: string) =>
  new Date(iso + (iso.length === 10 ? 'T00:00:00' : '')).toLocaleDateString(undefined, { weekday: 'long' });

/** 7 → "7a", 13 → "1p": the design's hour labels. */
export function hourLabel(h: number) {
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return `${twelve}${h < 12 ? 'a' : 'p'}`;
}

const CASH_OVERDUE_HOURS = 24;

// ── Alerts, as the app's alerts.ts ──

export type AlertKind = 'stuck' | 'cash' | 'variance' | 'review';
export type AlertItem = {
  key: string; kind: AlertKind; branch?: string; tone: PillTone; pill: string; title: string; sub: string; href: string;
};
const ALERT_ORDER: AlertKind[] = ['stuck', 'cash', 'variance', 'review'];

/** Every alert, most urgent first within each kind; each links to the web page that deals with it. */
export function buildAlerts(
  src: { stale?: any; wallets?: any; variance?: any; exceptions?: any[] },
  inBranch: (name?: string) => boolean,
): AlertItem[] {
  const out: AlertItem[] = [];
  const mins = (w: any) => Number(w.minutes_open || w.minutes_ready || 0);

  [...(src.stale?.long_in_progress || []), ...(src.stale?.stale_ready || [])]
    .filter((w: any) => inBranch(w.branch_name))
    .sort((a: any, b: any) => mins(b) - mins(a))
    .forEach((w: any, i: number) => out.push({
      key: `stuck-${w.id || w.job_no || i}`, kind: 'stuck', branch: w.branch_name, tone: 'bad', pill: 'Stuck', href: '/admin/live/',
      title: `${w.plate || w.job_no} idle ${duration(mins(w))}`,
      sub: [w.branch_name, w.minutes_ready ? 'washed, not paid' : w.vehicle_class_name].filter(Boolean).join(' · '),
    }));

  ((src.wallets?.staff || []) as any[])
    .filter((w) => Number(w.owes_ugx || 0) > 0 && inBranch(w.branch_name))
    .filter((w) => !w.last_handover_at || minutesSince(w.last_handover_at) >= CASH_OVERDUE_HOURS * 60)
    .sort((a, b) => Number(b.owes_ugx) - Number(a.owes_ugx))
    .forEach((w) => out.push({
      key: `cash-${w.staff_id}`, kind: 'cash', branch: w.branch_name, tone: 'warn', pill: 'Cash', href: '/admin/cash/',
      title: `${w.full_name} holds ${compact(Number(w.owes_ugx))}`,
      sub: `${w.branch_name} · ${sinceText(w.last_handover_at)}`,
    }));

  ((src.variance?.shifts || []) as any[])
    .filter((s) => Number(s.variance_ugx) < 0 && inBranch(s.branch_name))
    .sort((a, b) => Number(a.variance_ugx) - Number(b.variance_ugx))
    .forEach((s, i) => out.push({
      key: `variance-${s.shift_id || s.id || i}`, kind: 'variance', branch: s.branch_name, tone: 'warn', pill: 'Variance', href: '/admin/cash/',
      title: `${s.branch_name} short by ${compact(Math.abs(Number(s.variance_ugx)))}`,
      sub: `Handover from ${weekday(String(s.date).slice(0, 10))} · ${s.worker_name}`,
    }));

  (src.exceptions || [])
    .filter((x: any) => (x.exception_type === 'unverified' || x.exception_type === 'dispute') && !x.review_outcome && inBranch(x.branch_name))
    .forEach((x: any, i: number) => out.push({
      key: `review-${x.exception_type}-${x.id || x.job_no || i}`, kind: 'review', branch: x.branch_name, tone: 'info', pill: 'Review',
      href: '/admin/exceptions/',
      title: `${x.job_no} ${x.exception_type === 'dispute' ? 'disputed' : 'payment not confirmed'}`,
      sub: [x.branch_name, x.starter_name].filter(Boolean).join(' · '),
    }));

  return out;
}

/** The Home's short list: the most urgent alert of each kind. */
export function topOfEachKind(all: AlertItem[]): AlertItem[] {
  return ALERT_ORDER.map((k) => all.find((a) => a.kind === k)).filter(Boolean) as AlertItem[];
}
