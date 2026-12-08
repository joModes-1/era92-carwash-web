'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Banknote, QrCode, Smartphone } from 'lucide-react';
import { api } from '@/lib/api';
import { ugx } from '@/lib/format';
import { Button, Dialog, Field, Input, Notice, PhoneInput, cx, toast } from '@/components/ui';
import { METHOD_LABEL, amountToCollect, friendlyError } from './common';

type Method = 'cash' | 'mtn' | 'airtel';

/** Notes a client is likely to hand over for this amount, smallest first. */
function cashSuggestions(due: number): number[] {
  const out = new Set<number>([due]);
  for (const step of [5000, 10000, 20000, 50000]) out.add(Math.ceil(due / step) * step);
  return [...out].filter((n) => n >= due).sort((a, b) => a - b).slice(0, 4);
}

/**
 * Closing a washed car: how the money arrived, then POST /washes/:id/settle.
 * The method starts on whatever the client chose in the app (cash when they
 * chose nothing). If the client shows a pay code it settles by token instead,
 * which marks the payment as verified.
 */
export function SettleDialog({ wash, onClose }: { wash: any | null; onClose: () => void }) {
  return (
    <Dialog
      open={!!wash}
      onClose={onClose}
      title={wash ? `Settle ${wash.plate || wash.job_no}` : ''}
      sub={wash ? [wash.job_no, wash.vehicle_class_name, wash.service_name].filter(Boolean).join(' · ') : ''}
      width={520}
    >
      {wash && <SettleBody key={wash.id} wash={wash} onClose={onClose} />}
    </Dialog>
  );
}

function SettleBody({ wash, onClose }: { wash: any; onClose: () => void }) {
  const qc = useQueryClient();
  const due = amountToCollect(wash);
  const declared: Method | undefined = ['cash', 'mtn', 'airtel'].includes(wash.declared_payment_method) ? wash.declared_payment_method : undefined;
  const [method, setMethod] = useState<Method>(declared ?? 'cash');
  const [received, setReceived] = useState<number | null>(null);
  const [phone, setPhone] = useState('');
  const [ref, setRef] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    setBusy(true);
    setError('');
    const pay =
      due > 0
        ? {
            payment_method: method,
            payer_phone: method !== 'cash' && phone.length === 9 ? `+256${phone}` : undefined,
            payment_ref: method !== 'cash' && ref.trim() ? ref.trim() : undefined,
          }
        : {};
    try {
      const r = token.trim()
        ? await api.settleByToken({ pay_token: token.trim(), ...pay })
        : await api.settle(wash.id, { unverified_reason: 'no_app', ...pay });
      qc.invalidateQueries({ queryKey: ['worker'] });
      toast(`${wash.plate || wash.job_no} settled${r?.receipt_no ? ` · receipt ${r.receipt_no}` : ''}`);
      onClose();
    } catch (e: any) {
      if (e?.code === 'BAD_STATE') qc.invalidateQueries({ queryKey: ['worker', 'queue'] });
      setError(friendlyError(e));
    }
    setBusy(false);
  };

  const change = received != null ? Math.max(0, received - due) : null;

  return (
    <div className="space-y-5 pb-2">
      <div className="rounded-2xl bg-tint-success p-5 text-center">
        <div className="text-[13px] font-semibold text-tint-success-text">
          {due > 0 ? 'Collect' : wash.paid_online_at ? 'Paid online by the client' : 'Nothing to collect'}
        </div>
        {due > 0 && <div className="tnum mt-1 text-[32px] font-bold leading-none text-ink-900">{ugx(due)}</div>}
        <div className="mt-2 text-[13px] font-medium text-tint-success-text">
          {wash.paid_online_at
            ? `Ref ${wash.online_payment_ref || '—'}`
            : due > 0
              ? declared
                ? `Client chose ${METHOD_LABEL[declared]}`
                : wash.walk_in
                  ? 'Walk-in · ask how the client is paying'
                  : "Client hasn't chosen how to pay"
              : wash.is_redemption
                ? wash.promo_key
                  ? 'Free · 2-for-1 offer'
                  : 'Free wash'
                : 'Paid with points'}
        </div>
      </div>

      {due > 0 && (
        <>
          <div>
            <div className="mb-1.5 text-[13px] font-semibold text-ink-700">How did the client pay?</div>
            <div className="grid grid-cols-3 gap-2">
              <MethodTile on={method === 'cash'} onClick={() => setMethod('cash')} icon={<Banknote className="size-4" />} label="Cash" />
              <MethodTile on={method === 'mtn'} onClick={() => setMethod('mtn')} icon={<Smartphone className="size-4" />} label="MTN" />
              <MethodTile on={method === 'airtel'} onClick={() => setMethod('airtel')} icon={<Smartphone className="size-4" />} label="Airtel" />
            </div>
          </div>

          {method === 'cash' ? (
            <div>
              <div className="mb-1.5 text-[13px] font-semibold text-ink-700">Cash received</div>
              <div className="flex flex-wrap gap-2">
                {cashSuggestions(due).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setReceived(received === n ? null : n)}
                    className={cx(
                      'tnum cursor-pointer rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition',
                      received === n ? 'border-violet-500 bg-violet-500 text-white' : 'border-line bg-card text-ink-700 hover:border-violet-400',
                    )}
                  >
                    {ugx(n)}
                  </button>
                ))}
              </div>
              {change != null && (
                <div className="mt-3 flex items-center justify-between rounded-xl bg-ink-50 px-4 py-2.5 text-[14px]">
                  <span className="font-semibold text-ink-700">{change > 0 ? 'Give back change' : 'No change to give'}</span>
                  {change > 0 && <span className="tnum font-bold text-ink-900">{ugx(change)}</span>}
                </div>
              )}
              <p className="mt-2 text-[12px] text-ink-500">Cash adds to what you hand in to your manager.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Number it came from" hint="Optional">
                <PhoneInput value={phone} onChange={setPhone} />
              </Field>
              <Field label="Transaction ID" hint="Optional — from the payment SMS">
                <Input value={ref} onChange={(e) => setRef(e.target.value)} maxLength={64} className="h-12" />
              </Field>
            </div>
          )}
        </>
      )}

      <details className="rounded-xl border border-line-soft px-4 py-3">
        <summary className="flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-ink-700">
          <QrCode className="size-4" /> Client is showing a pay code?
        </summary>
        <Field className="mt-3" hint="Type the code from the client's app — the payment is then marked as verified.">
          <Input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Pay code" />
        </Field>
      </details>

      {error && <Notice tone="error">{error}</Notice>}

      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Not yet
        </Button>
        <Button variant="success" loading={busy} onClick={submit}>
          {due > 0 ? `Payment collected · ${ugx(due)}` : 'Close this car'}
        </Button>
      </div>
    </div>
  );
}

function MethodTile({ on, onClick, icon, label }: { on: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cx(
        'flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border text-[14px] font-semibold transition',
        on ? 'border-violet-500 bg-violet-50 text-violet-700' : 'border-line bg-card text-ink-700 hover:bg-ink-25',
      )}
    >
      {icon}
      {label}
    </button>
  );
}
