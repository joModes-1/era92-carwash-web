'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { Banknote, Clock, MapPin, Smartphone } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction } from '@/lib/query';
import { ago, num, ugx, washStatusLabel, washStatusTone } from '@/lib/format';
import { Button, Card, Chip, ConfirmDialog } from '@/components/ui';
import { ArtImage } from './art';
import { WashTrack } from './WashTrack';
import { amountDue, readyToPay } from './PayDialog';

const STATUS_COPY: Record<string, { title: string; sub: string }> = {
  requested: { title: 'Your wash is booked', sub: "We'll start the moment a worker is free." },
  in_progress: { title: 'Your car is being washed', sub: 'This page tells you the moment it is ready.' },
  ready: { title: 'Your car is ready', sub: 'Head to the bay and pay to collect it.' },
};

const DECLARED: Record<string, { label: string; icon: React.ReactNode }> = {
  cash: { label: 'Paying cash at the bay', icon: <Banknote className="size-3.5" /> },
  mtn: { label: 'Paying with MTN MoMo', icon: <Smartphone className="size-3.5" /> },
  airtel: { label: 'Paying with Airtel Money', icon: <Smartphone className="size-3.5" /> },
};

/** One car on the go: what it is, where it is on the track, and what to do next. */
export function ActiveWashCard({ wash: w, onPay }: { wash: any; onPay: (w: any) => void }) {
  const [confirm, setConfirm] = useState(false);
  const cancel = useAction(() => api.cancelBookingRequest(w.id), {
    invalidate: [['client']],
    success: (r: any) =>
      num(r?.points_refunded) > 0
        ? `Booking cancelled. Your ${num(r.points_refunded).toLocaleString('en-US')} points are back.`
        : 'Booking cancelled.',
    onSuccess: () => setConfirm(false),
  });
  const copy = STATUS_COPY[w.status] ?? { title: washStatusLabel(w.status), sub: '' };
  const due = amountDue(w);
  const declared = DECLARED[w.declared_payment_method];

  return (
    <Card className="overflow-hidden">
      <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] lg:items-center">
        <div className="flex min-w-0 items-center gap-4">
          <ArtImage name={w.service_name} className="h-20 w-28 shrink-0 rounded-2xl bg-ink-25 p-2" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-soft px-1.5 py-0.5 text-[11px] font-bold text-soft-text tnum">{w.job_no}</span>
              <Chip tone={washStatusTone(w.status)} dot>
                {washStatusLabel(w.status)}
              </Chip>
              {w.is_redemption && <Chip tone="warning">{w.promo_key ? 'Free · 2-for-1' : 'Free wash'}</Chip>}
            </div>
            <div className="mt-1.5 truncate text-[16px] font-bold text-ink-900">
              {w.service_name} · {w.vehicle_class_name}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-ink-500">
              {w.branch_name && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" /> {w.branch_name}
                </span>
              )}
              {w.plate && <span className="font-semibold text-ink-700">{w.plate}</span>}
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3.5" /> {ago(w.requested_at || w.started_at)}
              </span>
              {w.worker_name && <span>Washed by {w.worker_name}</span>}
            </div>
          </div>
        </div>

        <div className="min-w-0">
          <WashTrack status={w.status} />
          <div className="mt-3 text-center">
            <div className="text-[14px] font-semibold text-ink-900">{copy.title}</div>
            <div className="text-[13px] text-ink-500">{copy.sub}</div>
          </div>
        </div>

        <div className="flex flex-col items-stretch gap-2 lg:w-52 lg:items-end">
          <div className="lg:text-right">
            <div className="text-[12px] font-semibold text-ink-500">{w.paid_online_at ? 'Paid online' : 'To pay'}</div>
            <div className="tnum text-[22px] font-bold text-ink-900">{w.paid_online_at ? ugx(w.quoted_amount_ugx) : due > 0 ? ugx(due) : 'Nothing'}</div>
            {num(w.points_value_ugx) > 0 && (
              <div className="text-[12px] text-ink-500">{ugx(w.points_value_ugx)} covered by points</div>
            )}
          </div>
          {declared && !w.paid_online_at && (
            <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-ink-600 lg:justify-end">
              {declared.icon} {declared.label}
            </span>
          )}
          {readyToPay(w) && (
            <Button onClick={() => onPay(w)} className="w-full">
              {w.declared_payment_method ? 'Change how I pay' : 'Pay'}
            </Button>
          )}
          {w.status === 'requested' && (
            <Button variant="ghost" size="sm" onClick={() => setConfirm(true)}>
              Cancel booking
            </Button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => cancel.mutate()}
        loading={cancel.isPending}
        title="Cancel this booking?"
        body="Nobody has started on your car yet. Any points you used come back to you."
        confirmLabel="Cancel booking"
        danger
      />
    </Card>
  );
}
