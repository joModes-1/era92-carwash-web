/** Shared formatting: money, numbers, dates (Kampala time), phones, statuses. */

const TZ = 'Africa/Kampala';

export function num(v: unknown): number {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
}

/** "UGX 15,000" — money is always written this way (STAFF-UI-SPEC). */
export function ugx(v: unknown): string {
  return `UGX ${Math.round(num(v)).toLocaleString('en-US')}`;
}

/** "UGX 1.2M" / "UGX 450K" for tight spots like chart axes and tiles. */
export function ugxShort(v: unknown): string {
  const n = num(v);
  const a = Math.abs(n);
  if (a >= 1_000_000) return `UGX ${(n / 1_000_000).toFixed(a >= 10_000_000 ? 0 : 1)}M`;
  if (a >= 1_000) return `UGX ${Math.round(n / 1_000)}K`;
  return `UGX ${Math.round(n)}`;
}

export function count(v: unknown): string {
  return Math.round(num(v)).toLocaleString('en-US');
}

export function pct(v: unknown, digits = 0): string {
  return `${num(v).toFixed(digits)}%`;
}

/** Today's date in Kampala as YYYY-MM-DD (report dates). */
export function todayKampala(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: TZ });
}

export function daysAgoKampala(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toLocaleDateString('en-CA', { timeZone: TZ });
}

export function shortDate(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: TZ });
}

export function dateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ });
}

export function timeOnly(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
}

/** "5 min ago", "3 h ago", "2 days ago". */
export function ago(iso?: string | null): string {
  if (!iso) return '—';
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return '—';
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

/** Minutes as "45 min" / "3 h 10 min" / "4 days". */
export function minutes(v: unknown): string {
  const m = Math.round(num(v));
  if (m < 60) return `${m} min`;
  if (m < 60 * 48) return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
  return `${Math.round(m / 1440)} days`;
}

export const UG_LOCAL_DIGITS = 9;

/** The 9 local digits of a Ugandan number, whatever prefix was typed. */
export function ugLocalDigits(input: string): string {
  let d = input.replace(/\D/g, '');
  if (d.length > UG_LOCAL_DIGITS && d.startsWith('256')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return d.slice(0, UG_LOCAL_DIGITS);
}

/** "+256 700 200 001" style display. */
export function phoneDisplay(p?: string | null): string {
  if (!p) return '—';
  const d = ugLocalDigits(p);
  if (d.length !== 9) return p;
  return `0${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
}

const WASH_LABELS: Record<string, string> = {
  requested: 'Booked',
  in_progress: 'Washing',
  ready: 'Ready',
  settled: 'Paid',
  cancelled: 'Cancelled',
  disputed: 'Under review',
  reversed: 'Refunded',
};

export function washStatusLabel(status?: string | null): string {
  if (!status) return '';
  return WASH_LABELS[status] ?? titleCase(status);
}

export type Tone = 'primary' | 'info' | 'warning' | 'success' | 'error' | 'neutral';

export function washStatusTone(status?: string | null): Tone {
  switch (status) {
    case 'requested':
      return 'info';
    case 'in_progress':
      return 'warning';
    case 'ready':
      return 'primary';
    case 'settled':
      return 'success';
    case 'cancelled':
    case 'reversed':
      return 'neutral';
    case 'disputed':
      return 'error';
    default:
      return 'neutral';
  }
}

export function titleCase(s?: string | null): string {
  if (!s) return '';
  return s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

export function initials(name?: string | null): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || '?';
}

const AVATARS = [
  { bg: '#EFE4FF', fg: '#6B1FC9' },
  { bg: '#E3EAFF', fg: '#283B8F' },
  { bg: '#FFE9D6', fg: '#A84B0A' },
  { bg: '#FCE1F7', fg: '#A8008A' },
  { bg: '#DDF4EA', fg: '#0B7A52' },
];

/** A person keeps their avatar colour (same hash as mobile theme avatarHue). */
export function avatarHue(name?: string | null) {
  let h = 0;
  for (const ch of name || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATARS[h % AVATARS.length];
}
