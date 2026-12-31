'use client';

import Link from 'next/link';
import { Check, CheckCircle2, ChevronDown, ChevronRight, Car, Gift, LoaderCircle, QrCode, Star } from 'lucide-react';
import { cx } from '@/components/ui';
import { artFor } from './art';

/**
 * The pieces of the client's home, copied from the phone app
 * (mobile/src/screens/client/HomeParts.tsx) — same sizes, colours and words.
 * Wide screens only add layout around them (see app/(console)/client/page.tsx).
 */

/** The app's points pill (pink → orange), opening the points page. */
export function PointsPill({ points }: { points: number }) {
  return (
    <Link
      href="/client/points/"
      className="flex items-center gap-[5px] rounded-full px-3 py-[7px]"
      style={{ backgroundImage: 'linear-gradient(90deg, #DC00B3 35%, #FF6800 100%)' }}
    >
      <span className="flex size-4 items-center justify-center rounded-full bg-white">
        <Star className="size-[9px] fill-[#AC00FF] text-[#AC00FF]" />
      </span>
      <span className="tnum text-[12px] font-extrabold text-white">{points} Points</span>
    </Link>
  );
}

/**
 * The branch line and points pill for wide screens, where the sidebar replaces the app's top bar. At phone
 * width the shell's top bar (AppShell) is the app's bar and carries both, so this row is lg only.
 */
export function HomeTopBar({ branch, points, onBranch }: { branch: string; points: number; onBranch: () => void }) {
  return (
    <div className="hidden items-center gap-2 pb-3 lg:flex">
      <button onClick={onBranch} className="flex min-w-0 flex-1 cursor-pointer items-center gap-1 text-left">
        <span className="truncate text-[11px] font-medium text-ink-400">{branch}</span>
        <ChevronDown className="size-3 shrink-0 text-ink-400" />
      </button>
      <PointsPill points={points} />
    </div>
  );
}

const STAR_GRAD = 'linear-gradient(135deg, #AC00FF, #283B8F)';

/** "Points by wash" — the pale violet strip with the coloured amount. */
export function RewardsBanner({ headline, amount, href }: { headline: string; amount?: string; href: string }) {
  const at = amount ? headline.indexOf(amount) : -1;
  const parts = at >= 0 ? [headline.slice(0, at).trimEnd(), headline.slice(at)] : null;
  return (
    <Link
      href={href}
      className="flex items-center gap-3 overflow-hidden rounded-2xl border border-[#C9A3F5] px-4 py-3 transition active:opacity-85"
      style={{ backgroundImage: 'linear-gradient(90deg, #F3E8FF, #F7EEFC, #FCF6F3)' }}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="flex size-[18px] items-center justify-center rounded-full" style={{ backgroundImage: STAR_GRAD }}>
            <Star className="size-[11px] fill-white text-white" />
          </span>
          <span className="truncate text-[14px] font-medium leading-[18px] text-ink-900">Points by wash</span>
        </div>
        {parts ? (
          <div className="mt-0.5 flex items-baseline gap-[5px] text-[18px] tracking-tight">
            {parts[0] ? <span className="truncate font-medium text-ink-900">{parts[0]}</span> : null}
            <span
              className="truncate bg-clip-text font-black text-transparent"
              style={{ backgroundImage: 'linear-gradient(90deg, #B72AFB, #FF721D)' }}
            >
              {parts[1]}
            </span>
          </div>
        ) : (
          <div className="mt-0.5 truncate text-[18px] font-black tracking-tight text-ink-900">{headline}</div>
        )}
      </div>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white">
        <ChevronRight className="size-[15px] text-ink-900" strokeWidth={2.5} />
      </span>
    </Link>
  );
}

const STAGES = ['Booked', 'In Progress', 'Finished'];

/** Booked → In Progress → Finished, with the car knob at the current stage. */
export function WashTracker({ status }: { status: string }) {
  const idx = status === 'ready' || status === 'settled' ? 2 : status === 'in_progress' ? 1 : 0;
  const pct = `${idx * 50}%`;
  return (
    <div>
      <div className="relative mx-[9px] flex h-[30px] items-center">
        <div className="absolute inset-x-0 h-3 rounded-full bg-[#E9E9F0]" />
        <div className="absolute left-0 h-3 rounded-full" style={{ width: pct, backgroundImage: 'linear-gradient(90deg, #6A00F4, #AC00FF)' }} />
        <div className="absolute -left-[9px] size-5 rounded-full border-4 border-[#6A00F4] bg-white" />
        <div className={cx('absolute -right-[9px] size-5 rounded-full border-4 bg-white', idx === 2 ? 'border-[#AC00FF]' : 'border-[#E9E9F0]')} />
        <div
          className="absolute -ml-[15px] flex size-[30px] items-center justify-center rounded-full bg-white shadow-[0_2px_6px_rgba(18,22,40,0.06)]"
          style={{ left: pct }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/art/scan-cars.png" alt="" className="h-4 w-[22px] -scale-x-100 object-contain" />
        </div>
      </div>
      <div className="mt-2 flex justify-between">
        {STAGES.map((label, i) => {
          const done = i < idx || (i === 2 && idx === 2);
          const current = i === idx && !done;
          const Icon = current ? LoaderCircle : CheckCircle2;
          return (
            <span key={label} className="flex items-center gap-1">
              <Icon className={cx('size-2.5', done || current ? 'text-violet-500' : 'text-[#E6E3F3]')} strokeWidth={3} />
              <span className="text-[11px] font-medium text-ink-500">{label}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** One service in the tile grid: the vehicle standing on a grey block, the name in a notch. */
export function ServiceTile({ name, pointsBadge, onClick }: { name: string; pointsBadge?: string; onClick: () => void }) {
  const art = artFor(name);
  // The app sizes the render at 80% of the block (times its own scale) in a 1.29:1 box.
  const w = 80 * (art.scale ?? 1);
  return (
    <button onClick={onClick} className="w-[43%] cursor-pointer pt-10 text-left" aria-label={name}>
      <div className="relative aspect-[3] w-full rounded-[18px] bg-[#E6E8F1]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={art.src}
          alt=""
          draggable={false}
          className={cx('absolute bottom-0 object-contain', art.flip && '-scale-x-100')}
          style={{
            width: `${w}%`,
            left: `${(100 - w) / 2}%`,
            aspectRatio: '1.29',
            // The van's file has empty space under its wheels; the app sinks it 9px.
            bottom: /heavy|truck|pickup/i.test(name) ? -9 : 0,
          }}
        />
        {pointsBadge ? (
          <span
            className="absolute -top-5 -right-2.5 z-[3] rounded-lg px-2.5 py-1 text-[12px] font-medium text-white"
            style={{ backgroundImage: 'linear-gradient(90deg, #AC00FF, #283B8F)' }}
          >
            {pointsBadge}
          </span>
        ) : null}
      </div>
      <div className="relative mx-auto -mt-[9px] w-fit max-w-full rounded-t-[10px] bg-page px-2.5 pt-1">
        <div className="truncate text-center text-[13px] font-medium text-ink-900">{name}</div>
      </div>
    </button>
  );
}

/** The orange "Scan to wash" bar — on the web it opens booking. */
export function ScanBar({ onClick, onManual }: { onClick: () => void; onManual: () => void }) {
  return (
    <div>
      <button
        onClick={onClick}
        className="relative flex h-[46px] w-full cursor-pointer items-center justify-between overflow-hidden rounded-2xl px-3 shadow-[0_2px_6px_rgba(18,22,40,0.06)] transition active:opacity-90"
        style={{ backgroundImage: 'linear-gradient(13deg, #AC00FF 3.9%, #FF721D 77.1%)' }}
      >
        <svg className="pointer-events-none absolute top-0 left-[22.5%]" width="180" height="46" viewBox="0 0 180 46" aria-hidden>
          {[0, 36, 72, 108].map((x) => (
            <path key={x} d={`M${x + 18.3245} 1H${x + 36}L${x + 18.3245} 45H${x}L${x + 18.3245} 1Z`} fill="#FF721D" fillOpacity={0.5} />
          ))}
          <path d="M162.325 0H180L162.325 46H144L162.325 0Z" fill="#FF721D" fillOpacity={0.5} />
        </svg>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/art/scan-cars.png" alt="" className="absolute -bottom-3.5 -left-9 h-16 w-[118px] -scale-x-100 object-contain" />
        <span className="relative flex-1 text-center text-[16px] font-black tracking-tight text-white">Scan to wash</span>
        <span className="relative flex size-[34px] items-center justify-center rounded-lg bg-white">
          <QrCode className="size-[19px] text-ink-900" />
        </span>
      </button>
      <button onClick={onManual} className="w-full cursor-pointer py-2 text-center text-[11px] font-medium text-ink-400">
        Or type the branch code
      </button>
    </div>
  );
}

const ROW = 'flex w-full items-center gap-3 rounded-xl bg-white p-3 text-left shadow-[0_1px_2px_rgba(18,22,40,0.04)]';

/** One wash in "Recent washes". */
export function RecentRow({
  name, title, subtitle, amount, tone, onClick,
}: {
  name: string;
  title: string;
  subtitle: string;
  amount: string;
  tone: 'brand' | 'accent';
  onClick?: () => void;
}) {
  const art = artFor(name);
  return (
    <button onClick={onClick} disabled={!onClick} className={cx(ROW, onClick ? 'cursor-pointer' : 'cursor-default')}>
      <span className="flex size-[34px] shrink-0 items-center justify-center rounded-lg bg-[#EDEFF5]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={art.src} alt="" className={cx('h-6 w-7 object-contain', art.flip && '-scale-x-100')} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12px] font-bold text-ink-900">{title}</span>
        <span className="mt-0.5 block truncate text-[10px] text-ink-400">{subtitle}</span>
      </span>
      <span className={cx('tnum text-[12px] font-extrabold', tone === 'accent' ? 'text-[#FF721D]' : 'text-violet-500')}>{amount}</span>
    </button>
  );
}

/** The "Your points" row under the list. */
export function PromptRow({ title, subtitle, href }: { title: string; subtitle: string; href: string }) {
  return (
    <Link href={href} className={ROW}>
      <span className="flex size-[34px] shrink-0 items-center justify-center rounded-lg bg-[#ECF3FD]">
        <Gift className="size-[13px] text-[#3B7DDD]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[12px] font-bold text-ink-900">{title}</span>
        <span className="mt-0.5 block truncate text-[10px] text-ink-400">{subtitle}</span>
      </span>
      <ChevronRight className="size-[11px] text-ink-400" strokeWidth={3} />
    </Link>
  );
}

/** The yellow "01" coin on the offer card. */
function O1Badge({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-label="1">
      <rect width="24" height="24" rx="12" fill="#FCDC02" />
      <path
        d="M8.456 18.16C7.496 18.16 6.63733 17.9093 5.88 17.408C5.13333 16.896 4.54667 16.192 4.12 15.296C3.69333 14.3893 3.48 13.3547 3.48 12.192C3.48 11.0293 3.69333 10.0107 4.12 9.136C4.54667 8.25067 5.13333 7.56267 5.88 7.072C6.63733 6.57067 7.496 6.32 8.456 6.32C9.42667 6.32 10.2853 6.57067 11.032 7.072C11.7787 7.56267 12.3653 8.25067 12.792 9.136C13.2187 10.0107 13.432 11.0293 13.432 12.192C13.432 13.3653 13.2187 14.4 12.792 15.296C12.3653 16.192 11.7733 16.896 11.016 17.408C10.2693 17.9093 9.416 18.16 8.456 18.16ZM8.456 16.112C9 16.112 9.448 15.9307 9.8 15.568C10.152 15.2053 10.4133 14.7253 10.584 14.128C10.7547 13.5307 10.84 12.88 10.84 12.176C10.84 11.472 10.7547 10.832 10.584 10.256C10.4133 9.68 10.152 9.22133 9.8 8.88C9.448 8.53867 9 8.368 8.456 8.368C7.912 8.368 7.464 8.544 7.112 8.896C6.76 9.23733 6.49867 9.696 6.328 10.272C6.15733 10.848 6.072 11.4827 6.072 12.176C6.072 12.8907 6.15733 13.5467 6.328 14.144C6.49867 14.7413 6.76 15.2213 7.112 15.584C7.47467 15.936 7.92267 16.112 8.456 16.112ZM16.8663 18V8.592L17.1383 8.832C16.9783 9.16267 16.7489 9.472 16.4503 9.76C16.1516 10.0373 15.7996 10.2773 15.3943 10.48C14.9996 10.672 14.5569 10.816 14.0663 10.912V8.512C14.4609 8.45867 14.8716 8.33067 15.2983 8.128C15.7249 7.91467 16.1089 7.664 16.4503 7.376C16.8023 7.07733 17.0529 6.77867 17.2023 6.48H19.2663V18H16.8663Z"
        fill="#AC00FF"
      />
    </svg>
  );
}

/** "Wash 2 cars for the price of 1" — the one-time offer; `used` keeps the colour, only the button changes. */
export function PromoCard({ used, onClick }: { used: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex w-full cursor-pointer items-center gap-3 overflow-hidden rounded-[22px] p-4 text-left transition active:opacity-90"
      style={{ backgroundImage: 'linear-gradient(135deg, #5A18A8, #1F2D7A)' }}
      aria-label={used ? 'Wash 2 cars offer, already used' : 'Wash 2 cars for the price of 1, grab offer'}
    >
      <div className="flex-1">
        <div className="text-[18px] font-black tracking-tight text-white">WASH 2 CARS</div>
        <div className="flex items-center gap-1.5 text-[18px] font-black tracking-tight text-white">
          For <O1Badge /> price
        </div>
        <span
          className={cx(
            'mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold text-white',
            used ? 'border border-white/45' : 'bg-white/[0.18]',
          )}
        >
          {used ? <Check className="size-2.5" strokeWidth={3} /> : null}
          {used ? 'Offer already used' : 'Grab offer'}
        </span>
      </div>
      <Car className="size-11 text-white/90" />
    </button>
  );
}
