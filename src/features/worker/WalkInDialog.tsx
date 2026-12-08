'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/query';
import { count, num, ugx } from '@/lib/format';
import { Button, Dialog, EmptyState, ErrorState, Field, Input, Notice, PhoneInput, Skeleton, cx, toast } from '@/components/ui';
import { ArtImage } from '@/features/client/art';
import { friendlyError } from './common';

const COLORS = ['White', 'Silver', 'Grey', 'Black', 'Blue', 'Red', 'Green', 'Gold', 'Brown', 'Other'];

/**
 * A client at the bay without the app: the worker enters the car and starts
 * washing it straight away (POST /washes with an Idempotency-Key, so a retry
 * after a dropped connection gets the same car back, never a second one).
 */
export function WalkInDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { actor } = useAuth();
  return (
    <Dialog open={open} onClose={onClose} title="Add a walk-in car" sub={`${actor?.branch_name || 'Your branch'} · client without the app`} width={720}>
      <WalkInBody onClose={onClose} />
    </Dialog>
  );
}

function WalkInBody({ onClose }: { onClose: () => void }) {
  const { actor } = useAuth();
  const qc = useQueryClient();
  const branchId = actor?.branch_id || '';
  const prices = useApi(['worker', 'prices', branchId], () => api.getEffectivePrices(branchId), { enabled: !!branchId });
  const [key] = useState(() => crypto.randomUUID());
  const [vcPick, setVc] = useState('');
  const [svcPick, setSvc] = useState('');
  const [plate, setPlate] = useState('');
  const [color, setColor] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const vcs = ((prices.data?.vehicle_classes || []) as any[]).filter((v) => (v.services || []).some((s: any) => s.has_price));
  const vc = vcs.find((v) => v.id === vcPick) || vcs[0];
  const services = ((vc?.services || []) as any[]).filter((s) => s.has_price);
  const svc = services.find((s) => s.id === svcPick);
  const clientPoints = num(svc?.client_points);

  const start = async () => {
    if (!vc || !svc) return;
    if (phone && phone.length !== 9) {
      setPhoneError('Check the number — it should have 9 digits after +256.');
      return;
    }
    setBusy(true);
    setError('');
    const body = {
      vehicle_class_id: vc.id,
      service_id: svc.id,
      plate: plate.trim() || undefined,
      vehicle_color: color || undefined,
      client_phone: phone ? `+256${phone}` : undefined,
    };
    try {
      let res: any;
      try {
        res = await api.startWalkIn(body, key);
      } catch (e: any) {
        // Same as the phone app: open the shift and try once more.
        if (e?.code !== 'NO_OPEN_SHIFT') throw e;
        await api.openShift().catch(() => {});
        res = await api.startWalkIn(body, key);
      }
      qc.invalidateQueries({ queryKey: ['worker'] });
      toast(`Started ${res?.job_no || 'the car'} — it's on your board`);
      if (res?.duplicate_warning) {
        toast('A car of the same type and wash is already in the queue. If it is the same car, ask your manager to cancel one.', 'warning');
      }
      onClose();
    } catch (e: any) {
      if (['BAD_PHONE', 'STAFF_PHONE', 'PHONE_NOT_HERE'].includes(e?.code)) setPhoneError(e.message);
      else setError(friendlyError(e));
    }
    setBusy(false);
  };

  if (prices.isLoading) return <Skeleton className="h-64" />;
  if (prices.error) return <ErrorState error={prices.error} onRetry={prices.refetch} />;
  if (!vcs.length) return <EmptyState title="No prices at your branch" sub="Ask your manager to set prices before adding cars." />;

  return (
    <div className="space-y-5 pb-2">
      <div>
        <div className="mb-1.5 text-[13px] font-semibold text-ink-700">Car type</div>
        <div className="flex flex-wrap gap-2">
          {vcs.map((v) => (
            <Pill key={v.id} on={vc?.id === v.id} onClick={() => { setVc(v.id); setSvc(''); }}>
              {v.name}
            </Pill>
          ))}
        </div>
      </div>

      <div>
        <div className="mb-1.5 text-[13px] font-semibold text-ink-700">Wash</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {services.map((s) => {
            const on = svc?.id === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setSvc(s.id)}
                aria-pressed={on}
                className={cx(
                  'relative flex cursor-pointer flex-col rounded-2xl p-3 text-left transition',
                  on ? 'bg-soft ring-2 ring-violet-500' : 'bg-ink-25 ring-1 ring-line-soft hover:bg-soft',
                )}
              >
                {on && (
                  <span className="absolute right-2 top-2 flex size-5 items-center justify-center rounded-full bg-violet-500 text-white">
                    <Check className="size-3" strokeWidth={3} />
                  </span>
                )}
                <ArtImage name={s.name} className="h-14 w-full" />
                <div className="mt-2 text-[13px] font-bold text-ink-900">{s.name}</div>
                <div className="tnum text-[13px] font-semibold text-soft-text">{ugx(s.price_ugx)}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Plate number" hint="Optional">
          <Input value={plate} onChange={(e) => setPlate(e.target.value.toUpperCase())} placeholder="UA 752CZ" maxLength={16} />
        </Field>
        <Field
          label="Client phone (optional)"
          error={phoneError}
          hint={
            clientPoints > 0
              ? `With a number the client earns ${count(clientPoints)} points and gets an SMS receipt.`
              : 'With a number the client gets an SMS receipt.'
          }
        >
          <PhoneInput
            value={phone}
            onChange={(d) => {
              setPhone(d);
              setPhoneError('');
            }}
          />
        </Field>
      </div>

      <div>
        <div className="mb-1.5 text-[13px] font-semibold text-ink-700">Colour</div>
        <div className="flex flex-wrap gap-1.5">
          {COLORS.map((c) => (
            <Pill key={c} small on={color === c} onClick={() => setColor(color === c ? '' : c)}>
              {c}
            </Pill>
          ))}
        </div>
      </div>

      {error && <Notice tone="error">{error}</Notice>}

      <div className="flex items-center justify-between gap-3 border-t border-line-soft pt-4">
        <div className="text-[14px] text-ink-600">
          {svc ? (
            <>
              {svc.name} · {vc?.name} · <b className="tnum text-ink-900">{ugx(svc.price_ugx)}</b>
            </>
          ) : (
            'Choose a wash'
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={start} loading={busy} disabled={!svc}>
            Start washing
          </Button>
        </div>
      </div>
    </div>
  );
}

function Pill({ on, onClick, children, small }: { on: boolean; onClick: () => void; children: React.ReactNode; small?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cx(
        'cursor-pointer rounded-full border font-semibold transition',
        small ? 'px-3 py-1 text-[12px]' : 'px-4 py-1.5 text-[13px]',
        on ? 'border-violet-500 bg-violet-500 text-white' : 'border-line bg-card text-ink-700 hover:border-violet-400',
      )}
    >
      {children}
    </button>
  );
}
