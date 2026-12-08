'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

/**
 * The platform admin's forms for an organisation: create one, edit it, add an
 * org admin, set its subscription and record a payment. Each form mounts only
 * while open, so it starts fresh from the organisation every time.
 */

import { useState } from 'react';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/query';
import { ugx } from '@/lib/format';
import { Button, Dialog, Field, Input, Notice, PhoneInput, Select, Textarea, toast } from '@/components/ui';
import {
  BILLING_META,
  CYCLE_MONTHS,
  PAY_METHODS,
  addMonths,
  dateOnly,
  slugify,
} from './meta';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ORG_KEYS = [['platform-orgs'], ['platform-stats'], ['billing-summary']];

/* ─── New organisation ─────────────────────────────────────────────── */

export function NewOrgDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated?: (orgId: string) => void }) {
  if (!open) return null;
  return <NewOrgForm onClose={onClose} onCreated={onCreated} />;
}

function NewOrgForm({ onClose, onCreated }: { onClose: () => void; onCreated?: (orgId: string) => void }) {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const orgs = useApi<any[]>(['platform-orgs'], api.platformOrgs);

  const create = useAction(api.createOrg, {
    invalidate: ORG_KEYS,
    success: (r: any) => r?.message || 'Organisation created',
    onSuccess: (r: any) => {
      onClose();
      if (r?.org_id) onCreated?.(r.org_id);
    },
  });

  const submit = () => {
    if (!name.trim() || !slug.trim()) return setError('The organisation needs a name and a slug.');
    // The server answers a taken slug with a bare 500, so catch it here.
    if ((orgs.data || []).some((o) => String(o.slug).toLowerCase() === slug.trim().toLowerCase()))
      return setError(`The slug “${slug.trim()}” is already used by another organisation. Pick another.`);
    if (!adminName.trim()) return setError('The first org admin needs a name.');
    if (!EMAIL_RE.test(adminEmail.trim())) return setError('Enter a valid email for the org admin.');
    if (adminPhone.length !== 9) return setError('The org admin signs in with their phone and a one-time code, so a full number is required.');
    if (phone && phone.length !== 9) return setError('The business phone is not a full number. Complete it or leave it blank.');
    setError(null);
    create.mutate({
      name: name.trim(),
      slug: slug.trim(),
      contact_name: contactName.trim() || undefined,
      phone: phone ? `+256${phone}` : undefined,
      admin_name: adminName.trim(),
      admin_email: adminEmail.trim(),
      admin_phone: `+256${adminPhone}`,
    });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="New organisation"
      sub="Creates the business and its first org admin"
      width={600}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={create.isPending}>
            Create organisation
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Business name">
            <Input
              value={name}
              autoFocus
              placeholder="e.g. Shine Motors"
              onChange={(e) => {
                setName(e.target.value);
                if (!slugTouched) setSlug(slugify(e.target.value));
              }}
            />
          </Field>
          <Field label="Slug" hint="Short web name, lowercase. Filled in from the name.">
            <Input
              value={slug}
              placeholder="shine-motors"
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(slugify(e.target.value));
              }}
            />
          </Field>
          <Field label="Contact name">
            <Input value={contactName} placeholder="e.g. Shine Owner" onChange={(e) => setContactName(e.target.value)} />
          </Field>
          <Field label="Business phone (optional)">
            <PhoneInput value={phone} onChange={setPhone} />
          </Field>
        </div>

        <div className="border-t border-line-soft pt-4">
          <div className="mb-3 text-[13px] font-bold text-ink-800">First org admin</div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Full name">
              <Input value={adminName} placeholder="e.g. Jane Doe" onChange={(e) => setAdminName(e.target.value)} />
            </Field>
            <Field label="Email">
              <Input
                type="email"
                value={adminEmail}
                placeholder="jane@business.com"
                onChange={(e) => setAdminEmail(e.target.value)}
              />
            </Field>
            <Field label="Phone" hint="They sign in with this number and a code sent to it." className="sm:col-span-2">
              <PhoneInput value={adminPhone} onChange={setAdminPhone} />
            </Field>
          </div>
        </div>
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Dialog>
  );
}

/* ─── Add org admin ────────────────────────────────────────────────── */

export function AddAdminDialog({ org, onClose }: { org: { id: string; name: string } | null; onClose: () => void }) {
  if (!org) return null;
  return <AddAdminForm org={org} onClose={onClose} />;
}

function AddAdminForm({ org, onClose }: { org: { id: string; name: string }; onClose: () => void }) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const add = useAction((d: { full_name: string; email: string; phone: string }) => api.addOrgAdmin(org.id, d), {
    invalidate: [['platform-org', org.id], ['platform-orgs']],
    success: (r: any) => r?.message || 'Org admin added',
    onSuccess: onClose,
  });

  const submit = () => {
    if (!fullName.trim()) return setError('Enter their name.');
    if (!EMAIL_RE.test(email.trim())) return setError('Enter a valid email.');
    if (phone.length !== 9) return setError('They sign in with their phone and a one-time code, so a full number is required.');
    setError(null);
    add.mutate({ full_name: fullName.trim(), email: email.trim(), phone: `+256${phone}` });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Add org admin"
      sub={org.name}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={add.isPending}>
            Add admin
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Full name">
          <Input value={fullName} autoFocus placeholder="e.g. Jane Doe" onChange={(e) => setFullName(e.target.value)} />
        </Field>
        <Field label="Email">
          <Input type="email" value={email} placeholder="jane@business.com" onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Phone" hint="They sign in with this number and a code sent to it.">
          <PhoneInput value={phone} onChange={setPhone} />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Dialog>
  );
}

/* ─── Edit organisation ────────────────────────────────────────────── */

export function EditOrgDialog({ org, open, onClose }: { org: any; open: boolean; onClose: () => void }) {
  if (!open || !org) return null;
  return <EditOrgForm org={org} onClose={onClose} />;
}

function EditOrgForm({ org, onClose }: { org: any; onClose: () => void }) {
  const [name, setName] = useState(org.name || '');
  const [contactName, setContactName] = useState(org.contact_name || '');
  const save = useAction((d: { name?: string; contact_name?: string }) => api.updateOrg(org.id, d), {
    invalidate: [['platform-org', org.id], ['platform-orgs']],
    success: 'Organisation saved',
    onSuccess: onClose,
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title="Edit organisation"
      sub={`/${org.slug}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={save.isPending}
            disabled={!name.trim()}
            onClick={() => save.mutate({ name: name.trim(), contact_name: contactName.trim() })}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Business name">
          <Input value={name} autoFocus onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Contact name">
          <Input value={contactName} onChange={(e) => setContactName(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  );
}

/* ─── Subscription ─────────────────────────────────────────────────── */

export function SubscriptionDialog({ org, plans, open, onClose }: { org: any; plans: any[]; open: boolean; onClose: () => void }) {
  if (!open || !org) return null;
  return <SubscriptionForm org={org} plans={plans} onClose={onClose} />;
}

function SubscriptionForm({ org, plans, onClose }: { org: any; plans: any[]; onClose: () => void }) {
  const [planId, setPlanId] = useState<string>(org.plan_id || '');
  const [status, setStatus] = useState<string>(org.billing_status || 'trial');
  const [trialEnds, setTrialEnds] = useState(dateOnly(org.trial_ends_at));
  const [nextDue, setNextDue] = useState(dateOnly(org.next_due_at));
  const [notes, setNotes] = useState(org.billing_notes || '');
  const save = useAction(
    (d: Parameters<typeof api.setOrgSubscription>[1]) => api.setOrgSubscription(org.id, d),
    {
      invalidate: [['platform-org', org.id], ...ORG_KEYS, ['platform-plans']],
      success: 'Subscription saved',
      onSuccess: onClose,
    },
  );
  const selectable = plans.filter((p) => p.active || p.id === org.plan_id);

  return (
    <Dialog
      open
      onClose={onClose}
      title="Subscription"
      sub={org.name}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            loading={save.isPending}
            onClick={() =>
              save.mutate({
                plan_id: planId || null,
                billing_status: status as any,
                trial_ends_at: trialEnds || null,
                next_due_at: nextDue || null,
                billing_notes: notes.trim() || null,
              })
            }
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Plan">
          <Select value={planId} onChange={(e) => setPlanId(e.target.value)}>
            <option value="">No plan</option>
            {selectable.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {Number(p.price_ugx) > 0 ? ugx(p.price_ugx) : 'Free'}
                {p.active ? '' : ' (retired)'}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Billing status" hint={BILLING_META[status]?.explain}>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            {Object.entries(BILLING_META).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Trial ends" hint="Leave blank if not on trial.">
            <Input type="date" className="tnum" value={trialEnds} onChange={(e) => setTrialEnds(e.target.value)} />
          </Field>
          <Field label="Next renewal date" hint="Leave blank if not on a cycle.">
            <Input type="date" className="tnum" value={nextDue} onChange={(e) => setNextDue(e.target.value)} />
          </Field>
        </div>
        <Field label="Notes">
          <Textarea
            value={notes}
            placeholder="e.g. Agreed 10% discount for year one"
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
      </div>
    </Dialog>
  );
}

/* ─── Record payment ───────────────────────────────────────────────── */

export function PaymentDialog({ org, plans, open, onClose }: { org: any; plans: any[]; open: boolean; onClose: () => void }) {
  if (!open || !org) return null;
  return <PaymentForm org={org} plans={plans} onClose={onClose} />;
}

function PaymentForm({ org, plans, onClose }: { org: any; plans: any[]; onClose: () => void }) {
  // Default to the cycle that follows what they have already paid for, so the
  // common case — "they paid for the next month" — needs no typing.
  const plan = plans.find((p) => p.id === org.plan_id);
  const start0 = dateOnly(org.next_due_at) || new Date().toISOString().slice(0, 10);
  const [amount, setAmount] = useState(plan && Number(plan.price_ugx) > 0 ? String(Math.round(Number(plan.price_ugx))) : '');
  const [start, setStart] = useState(start0);
  const [end, setEnd] = useState(addMonths(start0, CYCLE_MONTHS[plan?.billing_cycle] || 1));
  const [method, setMethod] = useState<string>('cash');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const record = useAction((d: Parameters<typeof api.recordOrgPayment>[1]) => api.recordOrgPayment(org.id, d), {
    invalidate: [['platform-org', org.id], ...ORG_KEYS],
    onSuccess: (r: any) => {
      toast(`${ugx(r?.amount_ugx)} recorded. Next renewal moves to ${dateOnly(r?.period_end)}.`);
      onClose();
    },
  });

  const submit = () => {
    const n = parseInt(amount.replace(/\D/g, ''), 10);
    if (!n || n <= 0) return setError('How much did they pay?');
    if (!start || !end) return setError('Enter the period the payment covers.');
    if (end < start) return setError('The period must end on or after it starts.');
    setError(null);
    record.mutate({
      amount_ugx: n,
      period_start: start,
      period_end: end,
      method: method as any,
      reference: reference.trim() || undefined,
      note: note.trim() || undefined,
    });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Record payment"
      sub={org.name}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={record.isPending}>
            Record payment
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field
          label="Amount received (UGX)"
          hint={org.plan_price_ugx != null ? `Plan price is ${ugx(org.plan_price_ugx)}.` : undefined}
        >
          <Input
            inputMode="numeric"
            className="tnum"
            autoFocus
            value={amount ? Number(amount).toLocaleString('en-US') : ''}
            placeholder="0"
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
          />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Covers from">
            <Input type="date" className="tnum" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Covers until" hint="Their renewal date moves to this day.">
            <Input type="date" className="tnum" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="How they paid">
            <Select value={method} onChange={(e) => setMethod(e.target.value)}>
              {PAY_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Reference (optional)">
            <Input value={reference} placeholder="e.g. MoMo transaction ID" onChange={(e) => setReference(e.target.value)} />
          </Field>
        </div>
        <Field label="Note (optional)">
          <Input value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Dialog>
  );
}
