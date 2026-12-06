'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Banknote, CircleCheck, ExternalLink, Info, Smartphone } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { num, ugx } from '@/lib/format';
import { Button, Dialog, Field, Loading, Notice, PhoneInput, cx } from '@/components/ui';

type Method = 'mtn' | 'airtel' | 'cash';

const NETWORK: Record<'mtn' | 'airtel', string> = { mtn: 'MTN MoMo', airtel: 'Airtel Money' };

/** What the client still owes on a car after points; a free wash owes nothing. */
export function amountDue(w: any): number {
  if (!w || w.is_redemption) return 0;
  return num(w.amount_due_ugx ?? num(w.quoted_amount_ugx) - num(w.points_value_ugx));
}

/** A car that is washed and still owes money — the one moment payment is asked for. */
export function readyToPay(w: any): boolean {
  return !!w && w.status === 'ready' && amountDue(w) > 0 && !w.paid_online_at;
}

/**
 * Paying for a washed car — the web twin of PaymentPromptSheet /
 * PaymentMethodScreen. Mobile money is charged through Flutterwave when the
 * server has it switched on: the client approves the prompt on their phone
 * and this dialog polls the payment until it lands. Without it, the only
 * choice is cash at the bay, which records the intent and charges nothing.
 */
export function PayDialog({ wash, open, onClose }: { wash: any; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open && !!wash} onClose={onClose} title={`Pay ${ugx(amountDue(wash))}`} sub={payTitle(wash)} width={500}>
      {wash && <PayBody key={wash.id} wash={wash} onClose={onClose} />}
    </Dialog>
  );
}

function payTitle(w: any) {
  if (!w) return '';
  return [w.service_name, w.vehicle_class_name, w.plate, w.job_no].filter(Boolean).join(' · ');
}

function PayBody({ wash, onClose }: { wash: any; onClose: () => void }) {
  const qc = useQueryClient();
  const available = useApi(['payments-available'], api.paymentsAvailable);
  const online = !!available.data?.online;
  const [picked, setPicked] = useState<Method | null>(null);
  const method: Method = picked ?? (online ? 'mtn' : 'cash');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [awaiting, setAwaiting] = useState<{ id: string; url: string | null } | null>(null);
  const [declared, setDeclared] = useState<{ receipt?: string } | null>(null);
  const [instantPaid, setInstantPaid] = useState(false);

  const payment = useApi(['payment', awaiting?.id], () => api.getPayment(awaiting!.id), {
    enabled: !!awaiting,
    poll: 3000,
  });
  const status = payment.data?.status as string | undefined;
  const succeeded = instantPaid || status === 'succeeded';
  const failed = !!awaiting && status === 'failed';
  const due = amountDue(wash);
  const needsPhone = method !== 'cash';
  const canPay = !needsPhone || phone.length === 9;

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['client'] });
  };

  const pay = async () => {
    if (!canPay) return;
    setBusy(true);
    setError('');
    try {
      if (method === 'cash') {
        const res = await api.declarePaymentIntent(wash.id, { method: 'cash' });
        setDeclared({ receipt: res?.receipt_no });
        refresh();
      } else {
        await api.declarePaymentIntent(wash.id, { method, phone: `+256${phone}` });
        // No return_url: the server only accepts the phone app's own scheme.
        const p = await api.startPayment(wash.id, `0${phone}`, method);
        if (p.status === 'succeeded') {
          setInstantPaid(true);
          refresh();
        } else {
          const url = p.next_action === 'redirect_url' ? p.redirect_url : null;
          setAwaiting({ id: p.payment_id, url });
          if (url) window.open(url, '_blank', 'noopener');
        }
      }
    } catch (e: any) {
      setError(e?.message || 'Could not start the payment. Try again.');
    }
    setBusy(false);
  };

  if (available.isLoading) return <Loading label="Checking how you can pay…" />;

  if (succeeded) {
    return (
      <Done
        title="Payment received"
        body={`Thank you — ${ugx(due)} is paid. Collect your car at the bay.`}
        onClose={() => {
          refresh();
          onClose();
        }}
      />
    );
  }

  if (declared) {
    return (
      <Done
        title="Pay cash at the bay"
        body={`Nothing has been charged. Hand ${ugx(due)} to the attendant when you collect your car — they confirm it and your receipt arrives here.`}
        receipt={declared.receipt}
        onClose={onClose}
      />
    );
  }

  if (wash.paid_online_at) {
    return <Done title="Already paid" body="This car is paid online. Collect it at the bay." onClose={onClose} />;
  }

  if (awaiting && !failed) {
    const net = NETWORK[method as 'mtn' | 'airtel'];
    return (
      <div className="space-y-4 pb-2">
        <div className="flex items-start gap-3 rounded-2xl bg-soft p-4">
          <Smartphone className="mt-0.5 size-5 shrink-0 text-soft-text" />
          <div className="text-[14px] font-medium text-soft-note-text">
            {awaiting.url
              ? 'Waiting for your payment… finish it on the payment page that opened, then come back here.'
              : `Check your phone: approve ${ugx(due)} with your ${net} PIN. This page updates by itself.`}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => payment.refetch()} loading={payment.isFetching}>
            I&apos;ve approved — check now
          </Button>
          {awaiting.url && (
            <Button variant="secondary" icon={<ExternalLink className="size-4" />} onClick={() => window.open(awaiting.url!, '_blank', 'noopener')}>
              Open payment page
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-2">
      <p className="text-[14px] text-ink-600">Your car is washed and ready. Choose how you&apos;d like to pay.</p>

      {failed && <Notice tone="error">The payment did not go through. You have not been charged. Try again.</Notice>}

      <div className={cx('grid gap-2', online ? 'grid-cols-3' : 'grid-cols-1')}>
        {online && (
          <>
            <MethodTile selected={method === 'mtn'} onClick={() => setPicked('mtn')} label="MTN MoMo" icon={<Smartphone className="size-4" />} />
            <MethodTile selected={method === 'airtel'} onClick={() => setPicked('airtel')} label="Airtel Money" icon={<Smartphone className="size-4" />} />
          </>
        )}
        <MethodTile selected={method === 'cash'} onClick={() => setPicked('cash')} label="Cash at the bay" icon={<Banknote className="size-4" />} />
      </div>

      {needsPhone && (
        <Field label={`${NETWORK[method as 'mtn' | 'airtel']} number to pay from`}>
          <PhoneInput value={phone} onChange={setPhone} autoFocus />
        </Field>
      )}

      <Notice tone="info">
        <span className="flex items-start gap-2">
          <Info className="mt-0.5 size-4 shrink-0" />
          {needsPhone
            ? "You'll get a payment prompt on this number. Nothing is charged until you approve it with your PIN."
            : online
              ? 'Nothing is charged now. The attendant collects the cash at the bay and confirms it.'
              : 'Online payment is not switched on yet, so nothing is charged here. Pay the attendant in cash at the bay; they confirm it and your receipt arrives here.'}
        </span>
      </Notice>

      {error && <Notice tone="error">{error}</Notice>}

      <Button size="lg" className="w-full" onClick={pay} loading={busy} disabled={!canPay}>
        {needsPhone ? `Pay ${ugx(due)} with ${method === 'airtel' ? 'Airtel' : 'MTN'}` : `I'll pay ${ugx(due)} cash at the bay`}
      </Button>
    </div>
  );
}

function MethodTile({ selected, onClick, label, icon }: { selected: boolean; onClick: () => void; label: string; icon: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cx(
        'flex h-12 items-center gap-2 rounded-xl border px-3 text-[13px] font-semibold transition cursor-pointer',
        selected ? 'border-violet-500 bg-violet-50 text-violet-700' : 'border-line bg-card text-ink-700 hover:bg-ink-25',
      )}
    >
      <span className={cx('flex size-5 items-center justify-center rounded-full border-2', selected ? 'border-violet-500' : 'border-ink-300')}>
        {selected && <span className="size-2 rounded-full bg-violet-500" />}
      </span>
      {icon}
      {label}
    </button>
  );
}

function Done({ title, body, receipt, onClose }: { title: string; body: string; receipt?: string; onClose: () => void }) {
  return (
    <div className="flex flex-col items-center pb-2 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-tint-success text-tint-success-fg">
        <CircleCheck className="size-7" />
      </span>
      <div className="mt-3 text-[17px] font-bold text-ink-900">{title}</div>
      <p className="mt-1 max-w-sm text-[14px] text-ink-600">{body}</p>
      {receipt && (
        <div className="mt-3 rounded-lg bg-ink-50 px-3 py-1.5 text-[13px] font-semibold text-ink-700 tnum">Receipt {receipt}</div>
      )}
      <Button className="mt-5" onClick={onClose}>
        Done
      </Button>
    </div>
  );
}
