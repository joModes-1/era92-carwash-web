'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Clock, Loader2, Banknote, Plus } from 'lucide-react';
import { cx } from '@/components/ui';
import { Logo } from '@/components/shell/AppShell';
import { artFor } from '@/features/client/art';

/**
 * Web copies of the phone app's worker home pieces
 * (mobile/src/screens/worker/WorkerHomeParts.tsx, WorkerCar.tsx,
 * WorkerOffer.tsx, CountdownRing.tsx and components/ui/SlideToConfirm.tsx):
 * same words, same colours, same order. Cars are drawn with the app's own
 * renders, never a generic icon.
 */

/** The app's colors.gradient (violet → brand blue) at 135°. */
export const GRAD = 'linear-gradient(135deg, #8B3FE8 0%, #2B3F9E 100%)';
/** The app's slider track (colors.gradientButton at 100°). */
const SLIDE_GRAD = 'linear-gradient(100deg, #AC00FF 5%, #283B8F 75%)';
/** The job-offer colours (theme `offer`). */
const O = { ring: '#F59E0B', pill: '#FFEBC2', pillText: '#9A5A00', plateBg: '#FFF4CF', plateInk: '#1B1233', closedRing: '#9A9FB0', closedTrack: '#E6E8EF', closedCard: '#ECEEF3' };

export const money = (n: any) => Math.round(Number(n || 0)).toLocaleString('en-US');
export const carsText = (n: number) => `${n} ${n === 1 ? 'car' : 'cars'}`;
export const hhmm = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
/** "Saloon · Body wash" */
export const carLine = (w: any) => [w?.vehicle_class_name, w?.service_name].filter(Boolean).join(' · ');

/** How a finished car was paid, as the home's cash / mobile money split counts it. */
export const methodGroup = (m?: string): 'cash' | 'mobile' | 'other' =>
  m === 'cash' ? 'cash' : m === 'mtn' || m === 'airtel' ? 'mobile' : 'other';

const CARD = 'border border-line-soft bg-card shadow-[0_1px_2px_rgba(27,18,51,0.05)]';

/* ─── The car picture ─────────────────────────────────────────────────── */

export function CarArt({ car, className, faded }: { car?: any; className?: string; faded?: boolean }) {
  const art = artFor([car?.vehicle_class_name, car?.service_name].filter(Boolean).join(' '));
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={art.src}
      alt=""
      draggable={false}
      className={cx('object-contain', art.flip && '-scale-x-100', faded && 'opacity-35', className)}
    />
  );
}

function CarTile({ car }: { car: any }) {
  return (
    <span className="flex size-12 shrink-0 items-center justify-center rounded-[15px] bg-violet-50">
      <CarArt car={car} className="h-[34px] w-10" />
    </span>
  );
}

/* ─── Today ───────────────────────────────────────────────────────────── */

export function TodayHero({ total, cash, mobile }: { total: number; cash: number; mobile: number }) {
  return (
    <div
      className="rounded-[24px] p-[18px] text-white shadow-[0_10px_24px_rgba(139,63,232,0.28)]"
      style={{ backgroundImage: GRAD }}
      aria-label={`Today ${money(total)} Uganda shillings. Cash ${money(cash)}. Mobile money ${money(mobile)}.`}
    >
      <div className="text-[12px] font-extrabold tracking-[1.2px] text-white/90">TODAY</div>
      <div className="tnum mt-1 truncate text-[40px] font-extrabold leading-[46px] tracking-[-1px]">UGX {money(total)}</div>
      <div className="mt-3.5 flex gap-2.5">
        {[
          ['Cash', cash],
          ['Mobile money', mobile],
        ].map(([label, v]) => (
          <div key={label as string} className="flex-1 rounded-2xl border border-white/20 bg-white/15 px-3.5 py-[9px]">
            <div className="text-[12px] font-bold text-white/90">{label}</div>
            <div className="tnum truncate text-[20px] font-extrabold leading-[26px]">{money(v)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** "This week   15 cars  >" */
export function WeekRow({ washes, href }: { washes: number; href: string }) {
  return (
    <Link
      href={href}
      className={cx(CARD, 'flex h-[58px] items-center justify-between rounded-[24px] px-[18px] transition hover:bg-violet-50/40')}
      aria-label={`This week, ${carsText(washes)}. Open the leaderboard`}
    >
      <span className="text-[15px] font-bold text-ink-900">This week</span>
      <span className="flex items-center gap-1.5">
        <span className="tnum text-[17px] font-extrabold text-ink-900">{carsText(washes)}</span>
        <ChevronRight className="size-4 text-ink-400" />
      </span>
    </Link>
  );
}

/**
 * The cash still to hand in (red, with a minus, until a manager confirms it)
 * and the commission earned today (green). Both open My account.
 */
export function MoneyBoxes({ owes, earned, href }: { owes: number; earned: number; href: string }) {
  const debt = owes > 0;
  return (
    <div className="flex gap-3">
      <Link
        href={href}
        className={cx(
          'flex min-h-[88px] flex-[1.5] flex-col justify-between gap-1.5 rounded-[22px] border px-4 py-3.5 transition hover:brightness-[0.98]',
          debt ? 'border-[#F7C3CA] bg-error-soft' : 'border-line bg-card',
        )}
        aria-label={debt ? `Cash to hand in, ${money(owes)} shillings` : 'Cash, all handed in'}
      >
        <span className="flex items-center justify-between gap-1.5">
          <span className={cx('truncate text-[13px] font-bold', debt ? 'text-error-text' : 'text-ink-500')}>My debt · hand in</span>
          <ChevronRight className={cx('size-3.5 shrink-0', debt ? 'text-error' : 'text-ink-400')} />
        </span>
        <span className={cx('tnum truncate text-[26px] font-extrabold leading-8 tracking-[-0.5px]', debt ? 'text-error-text' : 'text-ink-900')}>
          {debt ? `−${money(owes)}` : '0'}
        </span>
      </Link>
      <Link
        href={href}
        className="flex min-h-[88px] flex-1 flex-col justify-between gap-1.5 rounded-[22px] border border-[#B7E8D2] bg-success-soft px-4 py-3.5 transition hover:brightness-[0.98]"
        aria-label={`My money, ${money(earned)} shillings`}
      >
        <span className="truncate text-[13px] font-bold text-success-text">My money</span>
        <span className="tnum truncate text-[26px] font-extrabold leading-8 tracking-[-0.5px] text-success-text">
          {earned > 0 ? `+${money(earned)}` : '0'}
        </span>
      </Link>
    </div>
  );
}

/** The walk-in button: a car without the app. */
export function WalkInRow({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[66px] w-full items-center gap-3 rounded-[22px] border border-violet-200 bg-card px-4 text-left shadow-[0_1px_2px_rgba(27,18,51,0.05)] transition hover:bg-violet-50/40"
      aria-label="Walk-in customer, a car without the app"
    >
      <span className="flex size-[42px] shrink-0 items-center justify-center rounded-[14px] text-white" style={{ backgroundImage: GRAD }}>
        <Plus className="size-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-extrabold text-ink-900">Walk-in customer</span>
        <span className="mt-0.5 block text-[12.5px] font-medium text-ink-500">Car without the app</span>
      </span>
      <ChevronRight className="size-4 text-ink-400" />
    </button>
  );
}

export function OffDutyCard({ onGoOnDuty, busy }: { onGoOnDuty: () => void; busy?: boolean }) {
  return (
    <div className={cx(CARD, 'flex items-center gap-3 rounded-[22px] p-4')}>
      <div className="min-w-0 flex-1">
        <div className="text-[16px] font-extrabold text-ink-900">You&apos;re off duty</div>
        <div className="mt-0.5 text-[12.5px] font-medium text-ink-500">New bookings won&apos;t reach you.</div>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={onGoOnDuty}
        className="rounded-[14px] bg-success px-4 py-[11px] text-[14px] font-bold text-white transition hover:brightness-110 disabled:opacity-60"
      >
        Go on duty
      </button>
    </div>
  );
}

/* ─── Sections ────────────────────────────────────────────────────────── */

export function SectionTitle({ title, meta, pill, link }: {
  title: string; meta?: string; pill?: { text: string; tone: 'info' | 'neutral' }; link?: { text: string; href: string };
}) {
  return (
    <div className="mt-1.5 flex items-center justify-between">
      <h2 className="text-[19px] font-extrabold tracking-[-0.3px] text-ink-900">{title}</h2>
      {pill ? (
        <span className={cx('rounded-xl px-3 py-[5px] text-[12px] font-bold', pill.tone === 'info' ? 'bg-info-soft text-info-text' : 'bg-ink-50 text-ink-500')}>
          {pill.text}
        </span>
      ) : link ? (
        <Link href={link.href} className="text-[14px] font-bold text-violet-600 hover:underline">{link.text}</Link>
      ) : meta ? (
        <span className="text-[13px] font-semibold text-ink-500">{meta}</span>
      ) : null}
    </div>
  );
}

function StatusPill({ ready }: { ready: boolean }) {
  return (
    <span className={cx('flex items-center gap-1.5 rounded-xl px-3 py-[5px] text-[12px] font-bold', ready ? 'bg-success-soft text-success-text' : 'bg-info-soft text-info-text')}>
      <span className={cx('size-[7px] rounded-full', ready ? 'bg-success' : 'bg-info')} />
      {ready ? 'Ready' : 'Washing'}
    </span>
  );
}

/** The cars the worker is on. A row opens that car's page. */
export function WashingNow({ list, minutesOf, onOpen }: { list: any[]; minutesOf: (car: any) => number | null; onOpen: (car: any) => void }) {
  return (
    <div className="space-y-2.5">
      <SectionTitle title="Washing now" pill={{ text: list.length ? carsText(list.length) : '0', tone: list.length ? 'info' : 'neutral' }} />
      {list.length === 0 ? (
        <div className="flex items-center gap-3.5 rounded-[22px] border-2 border-dashed border-ink-300 px-[18px] py-4">
          <span className="flex size-[52px] shrink-0 items-center justify-center rounded-2xl border-2 border-dashed border-ink-300">
            <CarArt faded className="h-7 w-10" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-extrabold text-ink-900">No car being washed</div>
            <div className="mt-[3px] text-[13px] font-medium text-ink-500">A car you take shows up here.</div>
          </div>
        </div>
      ) : (
        <div className="rounded-[24px] border border-[#C3D9F7] bg-card px-4 py-0.5 shadow-[0_1px_2px_rgba(27,18,51,0.05)]">
          {list.map((car, i) => {
            const ready = car.stage === 'ready';
            const min = minutesOf(car);
            return (
              <button
                key={car.id}
                type="button"
                onClick={() => onOpen(car)}
                className={cx('flex min-h-[68px] w-full items-center gap-3 text-left', i < list.length - 1 && 'border-b border-line-soft')}
                aria-label={`${car.plate || 'Car'}, ${ready ? 'ready, collect payment' : 'washing'}. Open`}
              >
                <CarTile car={car} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[16px] font-extrabold tracking-[0.2px] text-ink-900">{car.plate || car.job_no || 'No plate'}</div>
                  <div className="mt-[3px] line-clamp-2 text-[12.5px] font-medium text-ink-500">
                    {[carLine(car), car.started_at ? `started ${hhmm(car.started_at)}` : ''].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-[5px]">
                  {min != null ? <span className={cx('tnum text-[15px] font-extrabold', car.stale ? 'text-error' : 'text-ink-900')}>{min} min</span> : null}
                  <StatusPill ready={ready} />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const METHOD: Record<string, { label: string; cls: string }> = {
  cash: { label: 'Cash', cls: 'bg-warning-soft text-warning-text' },
  mtn: { label: 'Mobile money', cls: 'bg-info-soft text-info-text' },
  airtel: { label: 'Mobile money', cls: 'bg-info-soft text-info-text' },
  points: { label: 'Points', cls: 'bg-violet-50 text-violet-600' },
};

/** The cars finished today, newest first, each with what it paid and how. */
export function DoneToday({ rows, seeAllHref }: { rows: any[]; seeAllHref: string }) {
  const sorted = [...rows].sort((a, b) => new Date(b.settled_at).getTime() - new Date(a.settled_at).getTime());
  return (
    <div className="space-y-2.5">
      {sorted.length ? <SectionTitle title="Done today" link={{ text: 'See all', href: seeAllHref }} /> : <SectionTitle title="Done today" meta="0 cars" />}
      {sorted.length === 0 ? (
        <div className="flex flex-col items-center gap-1 rounded-[22px] border-2 border-dashed border-ink-300 px-[18px] py-6 text-center">
          <div className="text-[15px] font-extrabold text-ink-900">No washes yet today</div>
          <div className="mt-[3px] text-[13px] font-medium text-ink-500">Finished cars are listed here, newest first.</div>
        </div>
      ) : (
        <div className={cx(CARD, 'rounded-[24px] px-4 py-0.5')}>
          {sorted.map((r, i) => {
            const m = METHOD[r.payment_method];
            return (
              <div key={r.id} className={cx('flex min-h-[68px] items-center gap-3', i < sorted.length - 1 && 'border-b border-line-soft')}>
                <CarTile car={r} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[16px] font-extrabold tracking-[0.2px] text-ink-900">{r.plate || r.job_no}</div>
                  <div className="mt-[3px] line-clamp-2 text-[12.5px] font-medium text-ink-500">{[carLine(r), hhmm(r.settled_at)].filter(Boolean).join(' · ')}</div>
                </div>
                <div className="flex flex-col items-end gap-[5px]">
                  <span className="tnum text-[15px] font-extrabold text-ink-900">UGX {money(r.amount_ugx)}</span>
                  {m ? <span className={cx('rounded-xl px-3 py-[5px] text-[12px] font-bold', m.cls)}>{m.label}</span> : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ─── Countdown ring and the new-booking popup ────────────────────────── */

export function CountdownRing({ left, total, size, stroke, color, track, children }: {
  left: number; total: number; size: number; stroke: number; color: string; track: string; children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="absolute inset-0 -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: 'stroke-dashoffset 1s linear' }}
        />
      </svg>
      <span className="relative flex flex-col items-center">{children}</span>
    </span>
  );
}

/** Rises from the bottom when a booking comes in: tap it for the request page. */
export function NewRequestBar({ wash, count, left, total, onOpen }: { wash: any; count: number; left: number; total: number; onOpen: () => void }) {
  const secs = Math.max(0, left);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-[26px] px-4 py-3.5 text-left text-white shadow-[0_16px_40px_rgba(27,18,51,0.28)]"
      style={{ backgroundImage: GRAD }}
      aria-label={`${count > 1 ? `${count} new bookings` : 'New booking'}, ${carLine(wash)}, ${secs} seconds left. Tap to view`}
    >
      <span className="flex size-[50px] shrink-0 items-center justify-center rounded-2xl bg-white/20">
        <CarArt car={wash} className="h-[30px] w-[42px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[17px] font-extrabold tracking-[-0.2px]">{count > 1 ? `${count} new bookings` : 'New booking'}</span>
        <span className="mt-0.5 block truncate text-[13px] font-medium text-white/90">{[wash.vehicle_class_name, 'Tap to view'].filter(Boolean).join(' · ')}</span>
      </span>
      <CountdownRing left={left} total={total} size={52} stroke={5} color={O.ring} track="rgba(255,255,255,0.22)">
        <span className="tnum text-[14px] font-extrabold">{secs}s</span>
      </CountdownRing>
    </button>
  );
}

/* ─── Slide to confirm ────────────────────────────────────────────────── */

const KNOB = 52;
const INSET = 4;

/**
 * The app's slider: drag the knob to the end, or press and hold anywhere on
 * it for 1.2 s. Enter or Space does the same from the keyboard.
 */
export function SlideToConfirm({ label, onConfirm, tone = 'brand', loading, outlined }: {
  label: string; onConfirm: () => void; tone?: 'brand' | 'success'; loading?: boolean; outlined?: boolean;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [x, setX] = useState(0);
  const [maxPx, setMaxPx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [fired, setFired] = useState(false);
  const [hold, setHold] = useState(0);
  const drag = useRef<{ start: number; max: number } | null>(null);
  const holdTimer = useRef<number | null>(null);
  const holdTicks = useRef(0);

  const stopHold = () => {
    if (holdTimer.current) window.clearInterval(holdTimer.current);
    holdTimer.current = null;
    holdTicks.current = 0;
    setHold(0);
  };
  useEffect(() => () => {
    if (holdTimer.current) window.clearInterval(holdTimer.current);
  }, []);

  const fire = () => {
    stopHold();
    drag.current = null;
    setDragging(false);
    if (loading) return;
    // The knob stays at the end while the action runs, then slides back.
    setFired(true);
    window.setTimeout(() => setFired(false), 1500);
    onConfirm();
  };

  const onDown = (e: React.PointerEvent) => {
    if (loading) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const max = Math.max(0, (trackRef.current?.clientWidth || 0) - KNOB - INSET * 2);
    drag.current = { start: e.clientX, max };
    setMaxPx(max);
    setX(0);
    setDragging(true);
    holdTicks.current = 0;
    holdTimer.current = window.setInterval(() => {
      holdTicks.current += 1;
      const p = Math.min(1, (holdTicks.current * 30) / 1200);
      setHold(p);
      if (p >= 1) fire();
    }, 30);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = Math.max(0, Math.min(d.max, e.clientX - d.start));
    if (dx > 6 && holdTimer.current) stopHold();
    setX(dx);
  };
  const onUp = () => {
    const d = drag.current;
    if (!d) return;
    if (d.max > 0 && x >= d.max * 0.85) fire();
    else {
      drag.current = null;
      stopHold();
      setDragging(false);
    }
  };

  const shown = dragging ? x : fired || loading ? maxPx : 0;
  const knobColor = tone === 'success' ? 'text-success' : 'text-violet-500';
  return (
    <div>
      <div
        ref={trackRef}
        role="button"
        tabIndex={0}
        aria-label={label.replace(/^slide (to |when )?/i, '').replace(/^./, (c) => c.toUpperCase())}
        aria-busy={loading || undefined}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fire();
          }
        }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        className={cx(
          'relative flex h-[60px] touch-none select-none items-center overflow-hidden rounded-2xl outline-none focus-visible:ring-4 focus-visible:ring-violet-200',
          outlined && 'border-2 border-violet-500',
          tone === 'success' && 'bg-success',
          loading ? 'cursor-progress' : 'cursor-grab active:cursor-grabbing',
        )}
        style={tone === 'brand' ? { backgroundImage: SLIDE_GRAD } : undefined}
      >
        <span className="pointer-events-none absolute inset-y-0 left-0 bg-white/20" style={{ width: `${hold * 100}%` }} />
        <span
          className="pointer-events-none w-full truncate pl-[52px] pr-4 text-center text-[17px] font-semibold text-white"
          style={{ opacity: maxPx ? Math.max(0, 1 - shown / (maxPx * 0.6)) : 1 }}
        >
          {label}
        </span>
        <span
          className="pointer-events-none absolute flex items-center justify-center rounded-xl bg-white"
          style={{ left: INSET, top: INSET, width: KNOB, height: KNOB, transform: `translateX(${shown}px)`, transition: dragging ? 'none' : 'transform 0.2s' }}
        >
          {loading ? <Loader2 className={cx('size-5 animate-spin', knobColor)} /> : <ArrowRight className={cx('size-[18px]', knobColor)} />}
        </span>
      </div>
      <p className="mt-1.5 text-center text-[13px] text-ink-400">or press and hold</p>
    </div>
  );
}


/* ─── Pages: the car, the request, the one that got away ──────────────── */

export function PlateBox({ text, muted, big, compact }: { text: string; muted?: boolean; big?: boolean; compact?: boolean }) {
  return (
    <span
      className={cx(
        'inline-block rounded-lg border-2 font-extrabold',
        compact ? 'px-2.5 py-0.5 text-[17px] leading-[22px] tracking-[1px]' : big ? 'px-5 py-1.5 text-[34px] leading-10 tracking-[2px]' : 'px-[18px] py-1 text-[28px] leading-[34px] tracking-[2px]',
      )}
      style={muted ? { borderColor: O.closedRing, color: O.closedRing } : { borderColor: O.plateInk, background: O.plateBg, color: O.plateInk }}
    >
      {text}
    </span>
  );
}

/** One line of a details card: a label, its value, and an optional little badge. */
export function DetailRow({ label, value, pill, badge, good, last }: {
  label: string; value: string; pill?: boolean; badge?: { text: string; tone: 'primary' | 'warning' }; good?: boolean; last?: boolean;
}) {
  return (
    <div className={cx('flex min-h-[54px] items-center justify-between gap-3', !last && 'border-b border-line-soft')}>
      <span className="text-[14px] font-semibold text-ink-500">{label}</span>
      {pill ? (
        <span className="rounded-[10px] bg-tint-primary px-[9px] py-1 text-[12px] font-bold text-tint-primary-text">{value}</span>
      ) : (
        <span className="flex min-w-0 items-center gap-2">
          <span className={cx('tnum truncate text-[16px] font-extrabold', good ? 'text-success-text' : 'text-ink-900')}>{value}</span>
          {badge ? (
            <span className={cx('rounded-[10px] px-[9px] py-1 text-[12px] font-bold', badge.tone === 'warning' ? 'bg-warning-soft text-warning-text' : 'bg-violet-50 text-violet-600')}>
              {badge.text}
            </span>
          ) : null}
        </span>
      )}
    </div>
  );
}

export function PageHead({ title, onBack, right }: { title: string; onBack: () => void; right?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 pb-2 pt-3.5">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back"
        className="flex size-[46px] shrink-0 items-center justify-center rounded-full border border-line bg-card text-ink-900 transition hover:bg-violet-50"
      >
        <ChevronLeft className="size-5" />
      </button>
      <h1 className="min-w-0 flex-1 truncate text-[24px] font-extrabold tracking-[-0.4px] text-ink-900">{title}</h1>
      {right}
    </div>
  );
}

export function CarPanel({ car, right }: { car: any; right?: React.ReactNode }) {
  return (
    <div className={cx(CARD, 'space-y-3.5 rounded-[28px] p-3.5')}>
      <div className="flex h-[176px] items-center justify-center overflow-hidden rounded-[20px]" style={{ backgroundImage: 'linear-gradient(135deg, #ECF3FD, #F3EBFF)' }}>
        <CarArt car={car} className="h-[130px] w-[220px]" />
      </div>
      <div className="flex items-center gap-3 px-1 pb-0.5">
        {car.plate ? <PlateBox text={car.plate} compact /> : <span className="text-[13px] font-medium text-ink-400">No plate given</span>}
        {right ? <span className="flex-1" /> : <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink-500">{carLine(car)}</span>}
        {right}
      </div>
    </div>
  );
}

const DETAILS = cx(CARD, 'rounded-[24px] px-[18px] py-0.5');

/** One car the worker is on: its stage, what it pays, and the one action for its stage. */
export function CarPage({ car, minutes, stale, amountDue, paidOnline, payLine, commissionPct, busy, onBack, onFinish, onTakePayment, onClose }: {
  car: any; minutes: number | null; stale: boolean; amountDue: number; paidOnline: boolean; payLine: string; commissionPct: number;
  busy: boolean; onBack: () => void; onFinish: () => void; onTakePayment: () => void; onClose: () => void;
}) {
  const ready = car.stage === 'ready';
  const pts = Number(car.worker_points_to_award || 0);
  const price = Number(car.quoted_amount_ugx || 0);
  const earn = commissionPct > 0 ? Math.floor((price * commissionPct) / 100) : 0;
  const named: string = car.client_name && !(car.walk_in && car.client_name === 'Customer') ? car.client_name : '';
  const customer = named || (car.walk_in ? 'Walk-in' : 'Client');
  const title = !ready ? 'Washing' : amountDue > 0 ? 'Collect payment' : 'Close this car';
  const timerCls = stale ? 'bg-error-soft text-error-text' : ready ? 'bg-success-soft text-success-text' : 'bg-info-soft text-info-text';

  return (
    <PageFrame
      head={
        <PageHead
          title={title}
          onBack={onBack}
          right={minutes != null ? <span className={cx('tnum rounded-[18px] px-3.5 py-2 text-[15px] font-extrabold', timerCls)}>{minutes} min</span> : undefined}
        />
      }
      dock={
        !ready ? (
          <SlideToConfirm label="Slide to finish washing" loading={busy} onConfirm={onFinish} />
        ) : amountDue > 0 ? (
          <button
            type="button"
            onClick={onTakePayment}
            className="flex h-[56px] w-full items-center justify-center gap-2 rounded-[28px] text-[16px] font-bold text-white shadow-btn transition hover:brightness-110"
            style={{ backgroundImage: 'linear-gradient(204.34deg, #AC00FF 5.6%, #283B8F 35.35%)' }}
          >
            <Banknote className="size-5" /> Take payment · UGX {money(amountDue)}
          </button>
        ) : (
          <SlideToConfirm tone="success" label="Slide to close this car" loading={busy} onConfirm={onClose} />
        )
      }
    >
      <CarPanel car={car} right={<StatusPill ready={ready} />} />
      {ready ? (
        <div className="flex flex-col items-center gap-0.5 rounded-[22px] bg-success-soft px-4 py-3.5 text-center">
          <span className="text-[12px] font-bold text-success-text">{amountDue > 0 ? 'Collect' : paidOnline ? 'Paid online' : 'Nothing to collect'}</span>
          {amountDue > 0 ? <span className="tnum text-[30px] font-extrabold leading-9 text-ink-900">UGX {money(amountDue)}</span> : null}
          <span className="text-[13px] font-medium text-success-text">{payLine}</span>
        </div>
      ) : null}
      <div className={DETAILS}>
        <DetailRow label="Car type" value={car.vehicle_class_name || '—'} />
        <DetailRow label="Wash" value={car.service_name || '—'} />
        {car.vehicle_color ? <DetailRow label="Colour" value={car.vehicle_color} /> : null}
        <DetailRow label="Started" value={hhmm(car.started_at) || '—'} />
        <DetailRow label="Price" value={car.is_redemption ? 'Free wash' : `UGX ${money(price)}`} />
        {paidOnline ? <DetailRow label="Payment" value="Paid online" /> : null}
        {earn > 0 ? <DetailRow label="You earn" value={`UGX ${money(earn)}`} good /> : null}
        {pts > 0 ? <DetailRow label="Points" value={`+${pts} points`} pill /> : null}
        <DetailRow label="Customer" value={customer} badge={car.walk_in ? { text: 'No app', tone: 'warning' } : { text: 'App', tone: 'primary' }} last={!car.client_phone} />
        {car.client_phone ? <DetailRow label="Phone" value={car.client_phone} last /> : null}
      </div>
    </PageFrame>
  );
}

const mmss = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;

/** The request page: the car, what it pays, and a slide to take it (or Pass). */
export function OfferPage({ wash, left, canTake, why, commissionPct, taking, onTake, onPass }: {
  wash: any; left: number; canTake: boolean; why?: string; commissionPct: number; taking: boolean; onTake: () => void; onPass: () => void;
}) {
  const secs = Math.max(0, left);
  const pts = Number(wash.worker_points_to_award || 0);
  const price = Number(wash.quoted_amount_ugx || 0);
  const earn = commissionPct > 0 ? Math.floor((price * commissionPct) / 100) : 0;
  return (
    <PageFrame
      head={
        <PageHead
          title="Booking request"
          onBack={onPass}
          right={<span className="tnum rounded-[18px] px-3.5 py-2 text-[16px] font-extrabold" style={{ background: O.pill, color: O.pillText }} aria-label={`${secs} seconds left`}>{mmss(secs)}</span>}
        />
      }
      dock={
        <>
          {canTake ? (
            <SlideToConfirm label="Slide to take this car" onConfirm={onTake} loading={taking} outlined />
          ) : (
            <div className="rounded-[18px] bg-ink-50 px-3.5 py-[18px] text-center text-[14px] font-semibold text-ink-500">{why || 'Not your turn yet'}</div>
          )}
          <button type="button" onClick={onPass} className="mt-1 flex min-h-11 w-full items-center justify-center text-[15px] font-bold text-ink-500 hover:text-ink-800">
            {canTake ? 'Pass' : 'Back'}
          </button>
        </>
      }
    >
      <CarPanel car={wash} />
      <div className={DETAILS}>
        <DetailRow label="Car type" value={wash.vehicle_class_name || '—'} />
        <DetailRow label="Wash" value={wash.service_name || '—'} />
        <DetailRow label="Price" value={wash.is_redemption ? (wash.promo_key ? 'Free · 2-for-1' : 'Free wash') : `UGX ${money(price)}`} />
        {earn > 0 ? <DetailRow label="You earn" value={`UGX ${money(earn)}`} good /> : null}
        {pts > 0 ? <DetailRow label="Points" value={`+${pts} points`} pill /> : null}
        <DetailRow label="Customer" value={wash.client_name || 'Client'} badge={{ text: 'App', tone: 'primary' }} last />
      </div>
    </PageFrame>
  );
}

/** What is left once a booking has gone to someone else. */
export function OfferClosed({ branch, wash, taken, stats, onBack }: {
  branch?: string; wash: any; taken: boolean; stats?: { offers_today: number; taken_today: number; avg_take_seconds: number | null } | null; onBack: () => void;
}) {
  return (
    <PageFrame
      head={
        <div className="flex items-center pb-1.5 pt-3.5">
          <div className="min-w-0 flex-1">
            <Logo className="h-4" />
            {branch ? <div className="mt-0.5 truncate text-[12px] font-medium text-ink-500">{branch}</div> : null}
          </div>
          <span className="rounded-xl px-3 py-[5px] text-[12px] font-bold text-ink-500" style={{ background: O.closedTrack }}>Closed</span>
        </div>
      }
      dock={
        <button type="button" onClick={onBack} className="h-[54px] w-full rounded-[27px] border border-line bg-card text-[15px] font-bold text-ink-900 transition hover:bg-violet-50">
          Back to home
        </button>
      }
    >
      <p className="pt-3 text-center text-[15px] font-bold text-ink-900">{taken ? 'Someone else took it' : 'Too slow this time'}</p>
      <div className="mt-1.5 flex justify-center">
        <CountdownRing left={0} total={1} size={206} stroke={13} color={O.closedRing} track={O.closedTrack}>
          <span className="tnum text-[64px] font-extrabold leading-[70px]" style={{ color: O.closedRing }}>0</span>
          <span className="text-[14px] font-medium text-ink-500">{taken ? 'taken' : "time's up"}</span>
        </CountdownRing>
      </div>
      <div className="flex flex-col items-center gap-2.5 rounded-[22px] px-4 py-[18px]" style={{ background: O.closedCard }}>
        {wash.plate ? <PlateBox text={wash.plate} muted big /> : null}
        <span className="text-[17px] font-bold" style={{ color: O.closedRing }}>{carLine(wash)}</span>
        <span className="rounded-[10px] bg-card px-2.5 py-1 text-[11px] font-semibold text-ink-500">Passed to the next worker</span>
      </div>
      <div className="flex items-center gap-3 rounded-[18px] bg-card p-3.5 shadow-card">
        <span className="flex size-[38px] shrink-0 items-center justify-center rounded-xl bg-tint-info text-tint-info-fg">
          <Clock className="size-[17px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-bold text-ink-900">Stay on this screen</div>
          <div className="mt-0.5 text-[12px] font-medium text-ink-500">The next booking comes to you.</div>
        </div>
      </div>
      {stats && stats.offers_today > 0 ? (
        <div className={DETAILS}>
          <DetailRow label="Offers taken today" value={`${stats.taken_today} of ${stats.offers_today}`} last={stats.avg_take_seconds == null} />
          {stats.avg_take_seconds != null ? <DetailRow label="Average time to take" value={`${stats.avg_take_seconds} seconds`} last /> : null}
        </div>
      ) : null}
    </PageFrame>
  );
}

/**
 * A page of its own in place of the home: its top line, its content, and the
 * one action docked at the bottom of the screen (as on the phone). Wider
 * screens keep it a phone-width column in the middle.
 */
function PageFrame({ head, dock, children }: { head: React.ReactNode; dock: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-7rem)] max-w-[560px] flex-col">
      {head}
      <div className="flex-1 space-y-3.5 pb-4 pt-1.5">{children}</div>
      <div className="sticky bottom-0 -mx-1 bg-gradient-to-t from-page from-70% to-transparent px-1 pb-4 pt-3">{dock}</div>
    </div>
  );
}
