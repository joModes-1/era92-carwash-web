'use client';

/**
 * The desktop UI kit. Every page builds from these so the whole console reads
 * as one product, using only the theme tokens in globals.css.
 */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Inbox, Loader2, Search, X } from 'lucide-react';
import { avatarHue, initials, type Tone } from '@/lib/format';

export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(' ');
}

/* ─── Buttons ─────────────────────────────────────────────────────────── */

type BtnVariant = 'primary' | 'secondary' | 'tonal' | 'ghost' | 'danger' | 'success';
type BtnSize = 'sm' | 'md' | 'lg';

const BTN_VARIANT: Record<BtnVariant, string> = {
  primary: 'bg-grad-button text-white shadow-btn hover:brightness-110',
  secondary: 'bg-card text-ink-800 border border-line hover:bg-ink-25',
  tonal: 'bg-soft text-soft-text hover:brightness-95',
  ghost: 'text-ink-600 hover:bg-ink-50',
  danger: 'bg-error text-white hover:brightness-110',
  success: 'bg-success text-white hover:brightness-110',
};
const BTN_SIZE: Record<BtnSize, string> = {
  sm: 'h-8 px-3 text-[13px] rounded-lg gap-1.5',
  md: 'h-10 px-4 text-sm rounded-xl gap-2',
  lg: 'h-12 px-5 text-[15px] rounded-xl gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  className,
  children,
  disabled,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: BtnVariant;
  size?: BtnSize;
  loading?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center font-semibold whitespace-nowrap transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer',
        BTN_VARIANT[variant],
        BTN_SIZE[size],
        className,
      )}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      {...rest}
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex size-9 items-center justify-center rounded-full text-ink-600 hover:bg-soft hover:text-soft-text transition cursor-pointer',
        className,
      )}
    >
      {children}
    </button>
  );
}

/* ─── Surfaces ────────────────────────────────────────────────────────── */

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={cx('rounded-[18px] bg-card shadow-card', className)}>
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  sub,
  action,
  className,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cx('flex flex-wrap items-start justify-between gap-x-3 gap-y-2 px-5 pt-5 pb-3', className)}>
      <div className="min-w-0">
        <h3 className="text-[15px] font-bold text-ink-900">{title}</h3>
        {sub && <p className="mt-0.5 text-[13px] text-ink-500">{sub}</p>}
      </div>
      {action && <div className="max-w-full shrink-0">{action}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  sub,
  actions,
}: {
  title: React.ReactNode;
  sub?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-ink-900">{title}</h1>
        {sub && <p className="mt-1 text-sm text-ink-500">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const TINT: Record<Tone, { bg: string; fg: string; text: string }> = {
  primary: { bg: 'bg-tint-primary', fg: 'text-tint-primary-fg', text: 'text-tint-primary-text' },
  info: { bg: 'bg-tint-info', fg: 'text-tint-info-fg', text: 'text-tint-info-text' },
  warning: { bg: 'bg-tint-warning', fg: 'text-tint-warning-fg', text: 'text-tint-warning-text' },
  success: { bg: 'bg-tint-success', fg: 'text-tint-success-fg', text: 'text-tint-success-text' },
  error: { bg: 'bg-tint-error', fg: 'text-tint-error-fg', text: 'text-tint-error-text' },
  neutral: { bg: 'bg-ink-50', fg: 'text-ink-500', text: 'text-ink-600' },
};

export function tintClasses(tone: Tone) {
  return TINT[tone];
}

/** A KPI tile: icon chip, label, big figure, optional hint line. */
export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'primary',
  className,
  onClick,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: Tone;
  className?: string;
  onClick?: () => void;
}) {
  const t = TINT[tone];
  return (
    <Card
      className={cx('@container p-4 sm:p-5', onClick && 'cursor-pointer hover:-translate-y-0.5 transition', className)}
      onClick={onClick}
    >
      <div className="flex items-center gap-3">
        {icon && <div className={cx('flex size-10 shrink-0 items-center justify-center rounded-xl', t.bg, t.fg)}>{icon}</div>}
        <div className="text-[13px] font-semibold leading-tight text-ink-600">{label}</div>
      </div>
      {/* The figure scales with the tile's own width, so "UGX 350,000" stays on one line from a phone to a wide screen. */}
      <div className="tnum mt-3 text-[17px] font-bold leading-none tracking-tight text-ink-900 @[150px]:text-[20px] @[190px]:text-[24px] @[230px]:text-[26px]">
        {value}
      </div>
      {hint && <div className="mt-2 text-[12px] text-ink-500">{hint}</div>}
    </Card>
  );
}

/** A status pill: always words, never colour alone. */
export function Chip({
  tone = 'neutral',
  children,
  className,
  dot,
}: {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
  dot?: boolean;
}) {
  const t = TINT[tone];
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-semibold whitespace-nowrap',
        t.bg,
        t.text,
        className,
      )}
    >
      {dot && <span className={cx('size-1.5 rounded-full bg-current')} />}
      {children}
    </span>
  );
}

export function Avatar({ name, size = 36 }: { name?: string | null; size?: number }) {
  const hue = avatarHue(name);
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-bold"
      style={{ width: size, height: size, background: hue.bg, color: hue.fg, fontSize: size * 0.36 }}
    >
      {initials(name)}
    </span>
  );
}

/* ─── States ──────────────────────────────────────────────────────────── */

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx('size-5 animate-spin text-violet-500', className)} />;
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-sm text-ink-500">
      <Spinner /> {label}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('animate-pulse rounded-lg bg-ink-100', className)} />;
}

export function EmptyState({
  title,
  sub,
  icon,
  action,
}: {
  title: string;
  sub?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="flex size-12 items-center justify-center rounded-2xl bg-soft text-soft-text">
        {icon || <Inbox className="size-6" />}
      </div>
      <div className="mt-3 text-[15px] font-semibold text-ink-800">{title}</div>
      {sub && <div className="mt-1 max-w-sm text-[13px] text-ink-500">{sub}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = (error as { message?: string } | null)?.message || 'Something went wrong.';
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex size-12 items-center justify-center rounded-2xl bg-error-soft text-error-text">
        <AlertTriangle className="size-6" />
      </div>
      <div className="mt-3 text-[15px] font-semibold text-ink-800">Couldn&apos;t load this</div>
      <div className="mt-1 max-w-md text-[13px] text-ink-500">{msg}</div>
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: Tone; children: React.ReactNode }) {
  const t = TINT[tone];
  return <div className={cx('rounded-xl px-4 py-3 text-[13px] font-medium', t.bg, t.text)}>{children}</div>;
}

/* ─── Forms ───────────────────────────────────────────────────────────── */

export function Field({
  label,
  hint,
  error,
  children,
  className,
}: {
  label?: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cx('block', className)}>
      {label && <span className="mb-1.5 block text-[13px] font-semibold text-ink-700">{label}</span>}
      {children}
      {error ? (
        <span className="mt-1 block text-[12px] font-medium text-error-text">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[12px] text-ink-500">{hint}</span>
      ) : null}
    </label>
  );
}

const inputCls =
  'w-full h-10 rounded-xl border border-line bg-card px-3 text-sm text-ink-900 placeholder:text-ink-400 outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100 transition';

// The big version, for the sign-in screens: taller and 18px, so nothing there reads small.
const inputLargeCls =
  'w-full h-14 rounded-xl border border-line bg-card px-4 text-[18px] font-semibold text-ink-900 placeholder:text-ink-500 outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-100 transition';

export function Input({
  className,
  large,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & { large?: boolean }) {
  return <input {...rest} className={cx(large ? inputLargeCls : inputCls, className)} />;
}

export function Textarea({ className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...rest} className={cx(inputCls, 'h-auto min-h-24 py-2', className)} />;
}

export function Select({
  className,
  children,
  ...rest
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...rest} className={cx(inputCls, 'select-chevron cursor-pointer pr-9', className)}>
      {children}
    </select>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = 'Search',
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cx('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pl-9" />
    </div>
  );
}

/** "+256" prefix and 9 local digits, like the phone app. */
export function PhoneInput({
  value,
  onChange,
  autoFocus,
  large,
}: {
  value: string;
  onChange: (digits: string) => void;
  autoFocus?: boolean;
  /** Bigger box and 20px digits, for the sign-in screen. */
  large?: boolean;
}) {
  const size = large ? 'text-[20px]' : 'text-[15px]';
  return (
    <div className={cx('flex items-center rounded-xl border border-line bg-card focus-within:border-violet-400 focus-within:ring-4 focus-within:ring-violet-100 transition', large ? 'h-14' : 'h-12')}>
      <span className={cx('pl-4 pr-2 font-semibold text-ink-700 tnum', size)}>+256</span>
      <span className="h-6 w-px bg-line" />
      <input
        value={value}
        autoFocus={autoFocus}
        inputMode="numeric"
        placeholder="700 000 000"
        onChange={(e) => {
          let d = e.target.value.replace(/\D/g, '');
          if (d.length > 9 && d.startsWith('256')) d = d.slice(3);
          if (d.startsWith('0')) d = d.slice(1);
          onChange(d.slice(0, 9));
        }}
        className={cx('h-full min-w-0 flex-1 bg-transparent px-3 font-semibold tracking-wide text-ink-900 outline-none tnum placeholder:text-ink-500', size)}
      />
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition cursor-pointer disabled:opacity-50',
        checked ? 'bg-violet-500' : 'bg-ink-300',
      )}
    >
      <span className={cx('inline-block size-5 rounded-full bg-white shadow transition', checked ? 'translate-x-5.5' : 'translate-x-0.5')} />
    </button>
  );
}

/** Segmented control (period pickers, tabs within a card). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
}: {
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string }>;
  size?: 'sm' | 'md';
}) {
  return (
    <div className="scroll-thin inline-flex max-w-full overflow-x-auto rounded-xl bg-ink-50 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cx(
            'shrink-0 whitespace-nowrap rounded-lg font-semibold transition cursor-pointer',
            size === 'sm' ? 'px-2.5 py-1 text-[12px]' : 'px-3.5 py-1.5 text-[13px]',
            value === o.value ? 'bg-card text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-800',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Underlined tabs across the top of a page section. */
export function Tabs<T extends string>({
  value,
  onChange,
  tabs,
}: {
  value: T;
  onChange: (v: T) => void;
  tabs: Array<{ value: T; label: string; count?: number }>;
}) {
  return (
    <div className="mb-5 border-b border-line">
    <div className="scroll-thin -mb-px flex gap-1 overflow-x-auto">
      {tabs.map((t) => (
        <button
          key={t.value}
          onClick={() => onChange(t.value)}
          className={cx(
            'shrink-0 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold transition cursor-pointer',
            value === t.value ? 'border-violet-500 text-violet-600' : 'border-transparent text-ink-500 hover:text-ink-800',
          )}
        >
          {t.label}
          {t.count !== undefined && (
            <span className="ml-2 rounded-full bg-ink-50 px-2 py-0.5 text-[11px] text-ink-600 tnum">{t.count}</span>
          )}
        </button>
      ))}
    </div>
    </div>
  );
}

/* ─── Overlays ────────────────────────────────────────────────────────── */

function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
}

export function Dialog({
  open,
  onClose,
  title,
  sub,
  children,
  footer,
  width = 520,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  sub?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
}) {
  useEscape(open, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink-950/55" onClick={onClose} />
      <div className="relative max-h-[90vh] w-full overflow-hidden rounded-[22px] bg-card shadow-pop flex flex-col" style={{ maxWidth: width }}>
        <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-2">
          <div>
            <h2 className="text-lg font-bold text-ink-900">{title}</h2>
            {sub && <p className="mt-1 text-[13px] text-ink-500">{sub}</p>}
          </div>
          <IconButton label="Close" onClick={onClose}>
            <X className="size-5" />
          </IconButton>
        </div>
        <div className="scroll-thin overflow-y-auto px-6 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line-soft px-6 py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/** A panel that slides in from the right: details without leaving the list. */
export function SidePanel({
  open,
  onClose,
  title,
  sub,
  children,
  footer,
  width = 480,
}: {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  sub?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: number;
}) {
  useEscape(open, onClose);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-ink-950/40" onClick={onClose} />
      <aside className="absolute right-0 top-0 flex h-full w-full flex-col bg-card shadow-pop" style={{ maxWidth: width }}>
        <div className="flex items-start justify-between gap-4 border-b border-line-soft px-6 py-5">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-ink-900">{title}</h2>
            {sub && <div className="mt-1 text-[13px] text-ink-500">{sub}</div>}
          </div>
          <IconButton label="Close" onClick={onClose}>
            <X className="size-5" />
          </IconButton>
        </div>
        <div className="scroll-thin flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line-soft px-6 py-4">{footer}</div>}
      </aside>
    </div>,
    document.body,
  );
}

/** Confirm-before-acting dialog for anything hard to undo. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  body,
  confirmLabel = 'Confirm',
  danger,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  body?: React.ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      width={440}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {body && <div className="text-sm text-ink-600">{body}</div>}
    </Dialog>
  );
}

/* ─── Toasts ──────────────────────────────────────────────────────────── */

type ToastItem = { id: number; text: string; tone: Tone };
let pushToast: ((t: Omit<ToastItem, 'id'>) => void) | null = null;

export function toast(text: string, tone: Tone = 'success') {
  pushToast?.({ text, tone });
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  const idRef = useRef(0);
  useEffect(() => {
    pushToast = (t) => {
      const id = ++idRef.current;
      setItems((xs) => [...xs, { ...t, id }]);
      setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 3800);
    };
    return () => {
      pushToast = null;
    };
  }, []);
  return (
    <div className="pointer-events-none fixed bottom-6 right-6 z-[60] flex flex-col gap-2">
      {items.map((t) => (
        <div
          key={t.id}
          className={cx(
            'pointer-events-auto rounded-xl px-4 py-3 text-sm font-semibold shadow-pop',
            t.tone === 'error' ? 'bg-error text-white' : 'bg-ink-900 text-white',
          )}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}

/* ─── Table ───────────────────────────────────────────────────────────── */

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  render: (row: T) => React.ReactNode;
  align?: 'left' | 'right' | 'center';
  width?: number | string;
  /** Value used for sorting when the header is clicked. */
  sort?: (row: T) => number | string;
}

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
  empty,
  dense,
  maxHeight,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T, i: number) => string;
  onRowClick?: (row: T) => void;
  empty?: React.ReactNode;
  dense?: boolean;
  maxHeight?: number;
}) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [asc, setAsc] = useState(false);
  const col = columns.find((c) => c.key === sortKey);
  const sorted =
    col?.sort != null
      ? [...rows].sort((a, b) => {
          const x = col.sort!(a);
          const y = col.sort!(b);
          const r = x < y ? -1 : x > y ? 1 : 0;
          return asc ? r : -r;
        })
      : rows;

  if (!rows.length) return <>{empty ?? <EmptyState title="Nothing here yet" />}</>;

  return (
    <>
    {/* Phones: one card per row (first column as the title, the rest as label/value pairs) instead of a table cut off at the screen edge. */}
    <div className="divide-y divide-line-soft md:hidden">
      {sorted.map((r, i) => (
        <div
          key={rowKey(r, i)}
          onClick={onRowClick ? () => onRowClick(r) : undefined}
          className={cx('px-4 py-3.5', onRowClick && 'cursor-pointer active:bg-ink-25')}
        >
          <div className="text-[14px] font-semibold text-ink-900">{columns[0].render(r)}</div>
          {columns.length > 1 && (
            <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2.5 text-[13px]">
              {columns.slice(1).map((c) => (
                <div key={c.key} className="min-w-0">
                  {c.header ? <dt className="text-[11px] font-semibold text-ink-500">{c.header}</dt> : null}
                  <dd className="mt-0.5 break-words text-ink-800">{c.render(r)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      ))}
    </div>
    <div className="scroll-thin hidden overflow-auto md:block" style={maxHeight ? { maxHeight } : undefined}>
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 z-10 bg-card">
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                style={{ width: c.width }}
                onClick={
                  c.sort
                    ? () => {
                        if (sortKey === c.key) setAsc(!asc);
                        else {
                          setSortKey(c.key);
                          setAsc(false);
                        }
                      }
                    : undefined
                }
                className={cx(
                  'border-b border-line px-4 py-3 text-[12px] font-semibold text-ink-500 whitespace-nowrap',
                  c.align === 'right' ? 'text-right' : c.align === 'center' ? 'text-center' : 'text-left',
                  c.sort && 'cursor-pointer select-none hover:text-ink-800',
                )}
              >
                {c.header}
                {sortKey === c.key && <span className="ml-1">{asc ? '↑' : '↓'}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r, i) => (
            <tr
              key={rowKey(r, i)}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={cx('border-b border-line-soft last:border-0', onRowClick && 'cursor-pointer hover:bg-ink-25')}
            >
              {columns.map((c) => (
                <td
                  key={c.key}
                  className={cx(
                    'px-4 text-ink-800',
                    dense ? 'py-2' : 'py-3',
                    c.align === 'right' ? 'text-right tnum' : c.align === 'center' ? 'text-center' : 'text-left',
                  )}
                >
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </>
  );
}

/** Horizontal ranked bars ("who washed most"). */
export function RankedBars({
  items,
  format = (v) => String(v),
  tone = 'primary',
}: {
  items: Array<{ label: string; value: number; sub?: string }>;
  format?: (v: number) => string;
  tone?: Tone;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <EmptyState title="No data for this period" />;
  return (
    <div className="space-y-3">
      {items.map((it) => (
        <div key={it.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-[13px]">
            <span className="truncate font-semibold text-ink-800">{it.label}</span>
            <span className="tnum shrink-0 font-semibold text-ink-700">{format(it.value)}</span>
          </div>
          <div className="h-2 rounded-full bg-soft-track">
            <div
              className={cx('h-2 rounded-full', tone === 'primary' ? 'bg-grad-action' : TINT[tone].fg.replace('text-', 'bg-'))}
              style={{ width: `${(it.value / max) * 100}%` }}
            />
          </div>
          {it.sub && <div className="mt-0.5 text-[11px] text-ink-500">{it.sub}</div>}
        </div>
      ))}
    </div>
  );
}
