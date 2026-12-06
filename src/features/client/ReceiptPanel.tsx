'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { num, dateTime, ugx, washStatusLabel, washStatusTone, titleCase } from '@/lib/format';
import { Button, Chip, SidePanel } from '@/components/ui';
import { ArtImage } from './art';
import { readyToPay } from './PayDialog';

const METHOD: Record<string, string> = {
  cash: 'Cash',
  mtn: 'MTN Mobile Money',
  airtel: 'Airtel Money',
  points: 'Points',
  free: 'Free wash',
};

export function paymentLabel(m?: string | null) {
  if (!m) return '—';
  return METHOD[m] ?? titleCase(m);
}

/** One wash as a receipt, opened from a history row. */
export function ReceiptPanel({ wash, onClose, onPay }: { wash: any | null; onClose: () => void; onPay?: (w: any) => void }) {
  const w = wash;
  const price = num(w?.quoted_amount_ugx ?? w?.amount_ugx);
  const pointsValue = num(w?.points_value_ugx);
  const paid = w?.status === 'settled' ? num(w?.amount_ugx) : null;
  return (
    <SidePanel
      open={!!w}
      onClose={onClose}
      title={w ? w.service_name || 'Wash' : ''}
      sub={w ? [w.vehicle_class_name, w.job_no && `Job ${w.job_no}`].filter(Boolean).join(' · ') : ''}
      footer={
        w && onPay && readyToPay(w) ? (
          <Button onClick={() => onPay(w)}>Pay {ugx(num(w.amount_due_ugx ?? price - pointsValue))}</Button>
        ) : undefined
      }
    >
      {w && (
        <div className="space-y-5">
          <div className="flex items-center gap-4 rounded-2xl bg-ink-25 p-4">
            <ArtImage name={w.service_name} className="h-16 w-24 shrink-0" />
            <div className="min-w-0">
              <Chip tone={washStatusTone(w.status)} dot>
                {washStatusLabel(w.status)}
              </Chip>
              <div className="tnum mt-2 text-[24px] font-bold text-ink-900">
                {w.is_redemption ? 'Free' : ugx(paid ?? price)}
              </div>
            </div>
          </div>

          <dl className="divide-y divide-line-soft rounded-2xl border border-line-soft">
            <Row label="Receipt no" value={w.receipt_no || '—'} />
            <Row label="Job no" value={w.job_no || '—'} />
            {w.branch_name && <Row label="Branch" value={w.branch_name} />}
            {w.plate && <Row label="Plate" value={w.plate} />}
            <Row label="Car type" value={w.vehicle_class_name || '—'} />
            <Row label="Service" value={w.service_name || '—'} />
            <Row label="Price" value={w.is_redemption ? 'Free' : ugx(price)} />
            {pointsValue > 0 && <Row label={`Points used (${num(w.points_used)})`} value={`− ${ugx(pointsValue)}`} />}
            {paid != null && <Row label="Paid" value={ugx(paid)} strong />}
            <Row label="Paid with" value={paymentLabel(w.payment_method || w.declared_payment_method)} />
            <Row label="Booked" value={dateTime(w.requested_at || w.started_at)} />
            {w.settled_at && <Row label="Paid on" value={dateTime(w.settled_at)} />}
          </dl>
        </div>
      )}
    </SidePanel>
  );
}

function Row({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-[14px]">
      <dt className="text-ink-500">{label}</dt>
      <dd className={strong ? 'tnum font-bold text-ink-900' : 'tnum font-semibold text-ink-800'}>{value}</dd>
    </div>
  );
}
