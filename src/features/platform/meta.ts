/**
 * Shared words and helpers for the platform admin console and the shared
 * "Report a problem" pages — the same labels the phone app uses
 * (mobile/src/screens/sysadmin/*, mobile/src/screens/shared/ReportIssueScreen).
 */
import type { Tone } from '@/lib/format';

export const BILLING_META: Record<string, { label: string; tone: Tone; explain: string }> = {
  trial: { label: 'Trial', tone: 'info', explain: 'Evaluating the software — not yet paying.' },
  active: { label: 'Paying', tone: 'success', explain: 'Subscription is current.' },
  past_due: { label: 'Past due', tone: 'error', explain: 'Their renewal date has passed with no payment recorded.' },
  cancelled: { label: 'Cancelled', tone: 'neutral', explain: 'No longer subscribed.' },
};

export function billingMeta(status?: string | null) {
  return BILLING_META[status || 'trial'] || BILLING_META.trial;
}

export const ORG_STATUS: Record<string, { label: string; tone: Tone }> = {
  active: { label: 'Active', tone: 'success' },
  suspended: { label: 'Suspended', tone: 'error' },
};

export function orgStatus(status?: string | null) {
  return ORG_STATUS[status || 'active'] || { label: status || 'Unknown', tone: 'neutral' as Tone };
}

export const PAY_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'mobile_money', label: 'Mobile money' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'card', label: 'Card' },
  { value: 'other', label: 'Other' },
] as const;

export function methodLabel(m?: string | null) {
  return PAY_METHODS.find((x) => x.value === m)?.label || m || '—';
}

export const CYCLES = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
] as const;

export const CYCLE_MONTHS: Record<string, number> = { monthly: 1, quarterly: 3, yearly: 12 };

export function cycleLabel(c?: string | null) {
  return CYCLES.find((x) => x.value === c)?.label || '—';
}

/** Auto-derive a URL-safe slug so the platform admin does not have to invent one. */
export function slugify(name: string) {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

/** "2026-10-01" from a date or timestamp. */
export function dateOnly(d: unknown): string {
  return d ? String(d).slice(0, 10) : '';
}

export function addMonths(isoDate: string, n: number) {
  const d = new Date(isoDate + 'T00:00:00Z');
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

/** "1 Oct 2026" for a calendar date (due dates, periods). */
export function dayLabel(d: unknown): string {
  const s = dateOnly(d);
  if (!s) return '—';
  const x = new Date(s + 'T12:00:00Z');
  if (isNaN(x.getTime())) return s;
  return x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Renewal wording from a signed days_to_due (negative = overdue). */
export function dueLabel(days: unknown): { label: string; tone: Tone } {
  if (days === null || days === undefined || days === '') return { label: 'No renewal date', tone: 'neutral' };
  const d = Number(days);
  if (d < 0) return { label: `${Math.abs(d)} day${Math.abs(d) === 1 ? '' : 's'} overdue`, tone: 'error' };
  if (d === 0) return { label: 'Due today', tone: 'warning' };
  if (d <= 7) return { label: `Due in ${d} day${d === 1 ? '' : 's'}`, tone: 'warning' };
  return { label: `Due in ${d} days`, tone: 'neutral' };
}

/** Flagged past due, or its renewal date has gone by (cancelled never counts). */
export function isOverdue(o: { billing_status?: string | null; days_to_due?: unknown }) {
  if (o.billing_status === 'cancelled') return false;
  if (o.billing_status === 'past_due') return true;
  return o.days_to_due !== null && o.days_to_due !== undefined && Number(o.days_to_due) < 0;
}

/* ─── Support / issues ─────────────────────────────────────────────── */

export const ISSUE_CATEGORIES = [
  { value: 'cannot_do_my_job', label: 'Blocking my work' },
  { value: 'bug', label: 'Something is broken' },
  { value: 'wrong_data', label: 'Wrong numbers' },
  { value: 'account_access', label: 'Cannot sign in' },
  { value: 'suggestion', label: 'Suggestion' },
  { value: 'other', label: 'Other' },
] as const;

/** Customers get their own wording and none of the staff-only options. */
export const CLIENT_ISSUE_CATEGORIES = [
  { value: 'bug', label: 'Something in the app is broken' },
  { value: 'wrong_data', label: 'Wrong price, payment or points' },
  { value: 'suggestion', label: 'Suggestion' },
  { value: 'other', label: 'Something else' },
] as const;

export type IssueCategory = (typeof ISSUE_CATEGORIES)[number]['value'];

export function categoryLabel(c?: string | null) {
  return ISSUE_CATEGORIES.find((x) => x.value === c)?.label || c || '—';
}

export const ISSUE_SEVERITIES = [
  { value: 'low', label: 'Minor', tone: 'neutral' },
  { value: 'normal', label: 'Normal', tone: 'info' },
  { value: 'high', label: 'Urgent', tone: 'warning' },
  { value: 'blocking', label: 'Cannot work', tone: 'error' },
] as const;

export type IssueSeverity = (typeof ISSUE_SEVERITIES)[number]['value'];

export function severityMeta(s?: string | null): { label: string; tone: Tone } {
  const m = ISSUE_SEVERITIES.find((x) => x.value === s);
  return m ? { label: m.label, tone: m.tone } : { label: s || '—', tone: 'neutral' };
}

export const ISSUE_STATUS: Record<string, { label: string; tone: Tone }> = {
  open: { label: 'Open', tone: 'warning' },
  in_progress: { label: 'Being looked at', tone: 'info' },
  resolved: { label: 'Fixed', tone: 'success' },
  closed: { label: 'Closed', tone: 'neutral' },
};

export type IssueStatus = 'open' | 'in_progress' | 'resolved' | 'closed';

export function issueStatus(s?: string | null) {
  return ISSUE_STATUS[s || 'open'] || { label: s || '—', tone: 'neutral' as Tone };
}

export const ROLE_WORD: Record<string, string> = {
  sysadmin: 'Platform admin',
  orgadmin: 'Owner',
  manager: 'Manager',
  worker: 'Attendant',
  client: 'Customer',
};
