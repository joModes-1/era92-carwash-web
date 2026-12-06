'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { Gavel, PencilLine, Undo2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/query';
import { dateTime, phoneDisplay, titleCase, ugx, washStatusLabel, washStatusTone } from '@/lib/format';
import {
  Button,
  Chip,
  Dialog,
  ErrorState,
  Field,
  Notice,
  Segmented,
  Select,
  SidePanel,
  Skeleton,
  Textarea,
} from '@/components/ui';
import { HANDOVER_REASON, UNVERIFIED_REASON, reasonText } from './shared';

/** Everything that may change when a wash is reversed, corrected or resolved. */
const WASH_KEYS = [['washes'], ['wash'], ['stale'], ['exceptions'], ['daily'], ['wallets'], ['shifts']];

type ActionKind = 'reverse' | 'correct' | 'resolve' | null;

/**
 * Wash details in a side panel, with the manager actions the API allows:
 * reverse or correct a paid wash, resolve a disputed one.
 */
export function WashPanel({ washId, onClose }: { washId: string | null; onClose: () => void }) {
  const wash = useApi(['wash', washId], () => api.getWash(washId!), { enabled: !!washId });
  const [action, setAction] = useState<ActionKind>(null);
  const w = wash.data as any;

  const canFix = w?.status === 'settled';
  const disputed = w?.status === 'disputed';

  return (
    <>
      <SidePanel
        open={!!washId}
        onClose={onClose}
        width={520}
        title={w ? `${w.plate || 'No plate'} · ${w.job_no}` : 'Wash'}
        sub={w ? <Chip tone={washStatusTone(w.status)}>{washStatusLabel(w.status)}</Chip> : undefined}
        footer={
          w && (canFix || disputed) ? (
            <>
              {canFix && (
                <>
                  <Button variant="secondary" icon={<PencilLine className="size-4" />} onClick={() => setAction('correct')}>
                    Correct price
                  </Button>
                  <Button variant="danger" icon={<Undo2 className="size-4" />} onClick={() => setAction('reverse')}>
                    Reverse payment
                  </Button>
                </>
              )}
              {disputed && (
                <Button icon={<Gavel className="size-4" />} onClick={() => setAction('resolve')}>
                  Resolve dispute
                </Button>
              )}
            </>
          ) : undefined
        }
      >
        {wash.isLoading ? (
          <div className="space-y-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : wash.error ? (
          <ErrorState error={wash.error} onRetry={wash.refetch} />
        ) : w ? (
          <WashDetails w={w} />
        ) : null}
      </SidePanel>

      {w && action === 'reverse' && <ReverseDialog wash={w} onClose={() => setAction(null)} />}
      {w && action === 'correct' && <CorrectDialog wash={w} onClose={() => setAction(null)} />}
      {w && action === 'resolve' && <ResolveDialog wash={w} onClose={() => setAction(null)} />}
    </>
  );
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <span className="shrink-0 text-ink-500">{label}</span>
      <span className="min-w-0 text-right font-medium text-ink-900">{children}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-5">
      <div className="mb-1 text-[12px] font-bold uppercase tracking-wide text-ink-500">{title}</div>
      <div className="divide-y divide-line-soft">{children}</div>
    </div>
  );
}

function WashDetails({ w }: { w: any }) {
  const timeline: Array<[string, string | null]> = [
    ['Booked', w.requested_at],
    ['Started', w.started_at],
    ['Washed', w.wash_done_at],
    ['Paid', w.settled_at],
    ['Cancelled', w.cancelled_at],
    ['Disputed', w.disputed_at],
    ['Corrected', w.corrected_at],
    ['Reversed', w.reversed_at],
    ['Resolved', w.resolved_at],
  ];
  const reasons: Array<[string, string]> = [];
  if (w.cancel_reason) reasons.push(['Cancel reason', `${reasonText(w.cancel_reason)}${w.cancel_note ? ` — ${w.cancel_note}` : ''}`]);
  if (w.dispute_reason) reasons.push(['Dispute', w.dispute_reason]);
  if (w.reverse_reason) reasons.push(['Reversal reason', w.reverse_reason]);
  if (w.handover_reason)
    reasons.push(['Handover', `${HANDOVER_REASON[w.handover_reason] || reasonText(w.handover_reason)}${w.handover_note ? ` — ${w.handover_note}` : ''}`]);
  if (w.settle_verified === false && w.status === 'settled')
    reasons.push(['Not verified', UNVERIFIED_REASON[w.unverified_reason] || 'Paid without the customer app']);

  return (
    <div>
      {w.status === 'disputed' && (
        <div className="mb-5">
          <Notice tone="warning">
            The customer disputed this payment{w.dispute_reason ? `: “${w.dispute_reason}”` : '.'} Resolve it to put the wash back
            in the books.
          </Notice>
        </div>
      )}
      <Section title="The car">
        <DetailRow label="Plate">{w.plate || '—'}</DetailRow>
        <DetailRow label="Car type">{w.vehicle_class_name}</DetailRow>
        <DetailRow label="Service">{w.service_name}</DetailRow>
        {w.vehicle_color && <DetailRow label="Colour">{titleCase(w.vehicle_color)}</DetailRow>}
        <DetailRow label="Customer">{w.client_name || 'Walk-in'}</DetailRow>
      </Section>
      <Section title="Money">
        <DetailRow label="Price quoted">{ugx(w.quoted_amount_ugx)}</DetailRow>
        {w.amount_ugx != null && <DetailRow label="Amount paid">{ugx(w.amount_ugx)}</DetailRow>}
        {w.original_amount_ugx != null && <DetailRow label="Before correction">{ugx(w.original_amount_ugx)}</DetailRow>}
        {w.payment_method && (
          <DetailRow label="Paid by">
            {w.payment_method === 'cash' ? 'Cash' : titleCase(w.payment_method)}
            {w.payer_phone ? ` · ${phoneDisplay(w.payer_phone)}` : ''}
          </DetailRow>
        )}
        {w.is_redemption && <DetailRow label="Free wash">Loyalty reward</DetailRow>}
        {Number(w.points_value_ugx) > 0 && <DetailRow label="Points used">{ugx(w.points_value_ugx)}</DetailRow>}
        {Number(w.worker_commission_ugx) > 0 && <DetailRow label="Worker commission">{ugx(w.worker_commission_ugx)}</DetailRow>}
        {w.receipt_no && <DetailRow label="Receipt">{w.receipt_no}</DetailRow>}
      </Section>
      <Section title="Staff">
        <DetailRow label="Washed by">{w.started_by_name || 'Not assigned yet'}</DetailRow>
        {w.settled_by_name && <DetailRow label="Payment taken by">{w.settled_by_name}</DetailRow>}
        {w.cancelled_by_name && <DetailRow label="Cancelled by">{w.cancelled_by_name}</DetailRow>}
      </Section>
      <Section title="Timeline">
        {timeline
          .filter(([, t]) => !!t)
          .map(([label, t]) => (
            <DetailRow key={label} label={label}>
              {dateTime(t)}
            </DetailRow>
          ))}
      </Section>
      {reasons.length > 0 && (
        <Section title="Notes">
          {reasons.map(([label, text]) => (
            <DetailRow key={label} label={label}>
              {text}
            </DetailRow>
          ))}
        </Section>
      )}
    </div>
  );
}

/* ─── Action dialogs ──────────────────────────────────────────────────── */

function ReverseDialog({ wash, onClose }: { wash: any; onClose: () => void }) {
  const [reason, setReason] = useState('');
  const run = useAction((r: string) => api.reverseWash(wash.id, r), {
    invalidate: WASH_KEYS,
    success: `${wash.job_no} reversed`,
    onSuccess: onClose,
  });
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Reverse ${wash.job_no}?`}
      sub={`${ugx(wash.amount_ugx)} will be taken off the books and the worker's wallet adjusted.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="danger" loading={run.isPending} disabled={!reason.trim()} onClick={() => run.mutate(reason.trim())}>
            Reverse payment
          </Button>
        </>
      }
    >
      <Field label="Why are you reversing it?" hint="Saved in the audit log.">
        <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Customer was charged twice" autoFocus />
      </Field>
    </Dialog>
  );
}

function useCatalogue(branchId: string) {
  const classes = useApi(['vehicle-classes', branchId], () => api.listVehicleClasses(branchId));
  const services = useApi(['services', branchId], () => api.listServices(branchId));
  return {
    classes: ((classes.data || []) as any[]).filter((c) => c.active !== false),
    services: ((services.data || []) as any[]).filter((s) => s.active !== false),
  };
}

function CorrectDialog({ wash, onClose }: { wash: any; onClose: () => void }) {
  const { classes, services } = useCatalogue(wash.branch_id);
  const [vc, setVc] = useState<string>(wash.vehicle_class_id);
  const [svc, setSvc] = useState<string>(wash.service_id);
  const [reason, setReason] = useState('');
  const run = useAction(
    () => api.correctWash(wash.id, { vehicle_class_id: vc, service_id: svc, reason: reason.trim() }),
    { invalidate: WASH_KEYS, success: `${wash.job_no} corrected`, onSuccess: onClose },
  );
  const unchanged = vc === wash.vehicle_class_id && svc === wash.service_id;
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Correct ${wash.job_no}`}
      sub="Pick the right car type or service. The price is worked out again from the price list."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={run.isPending} disabled={unchanged || !reason.trim()} onClick={() => run.mutate()}>
            Save correction
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Car type">
            <Select value={vc} onChange={(e) => setVc(e.target.value)}>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Service">
            <Select value={svc} onChange={(e) => setSvc(e.target.value)}>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Reason" hint="Saved in the audit log.">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. It was an SUV, not a saloon" />
        </Field>
        <div className="text-[13px] text-ink-500">Paid now: {ugx(wash.amount_ugx)}</div>
      </div>
    </Dialog>
  );
}

function ResolveDialog({ wash, onClose }: { wash: any; onClose: () => void }) {
  const { classes, services } = useCatalogue(wash.branch_id);
  const [resolution, setResolution] = useState<'uphold' | 'correct' | 'reverse'>('uphold');
  const [vc, setVc] = useState<string>(wash.vehicle_class_id);
  const [svc, setSvc] = useState<string>(wash.service_id);
  const [note, setNote] = useState('');
  const run = useAction(
    () =>
      api.resolveDispute(wash.id, {
        resolution,
        ...(resolution === 'correct' ? { vehicle_class_id: vc, service_id: svc } : {}),
        note: note.trim() || undefined,
      }),
    { invalidate: WASH_KEYS, success: `Dispute on ${wash.job_no} resolved`, onSuccess: onClose },
  );
  const explain = {
    uphold: 'The payment stands as it is. The wash goes back to Paid.',
    correct: 'Change the car type or service; the price is worked out again.',
    reverse: 'Undo the payment completely. The worker’s wallet is adjusted.',
  }[resolution];
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Resolve dispute on ${wash.job_no}`}
      sub={wash.dispute_reason ? `Customer said: “${wash.dispute_reason}”` : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant={resolution === 'reverse' ? 'danger' : 'primary'}
            loading={run.isPending}
            disabled={resolution === 'reverse' && !note.trim()}
            onClick={() => run.mutate()}
          >
            {resolution === 'uphold' ? 'Keep the payment' : resolution === 'correct' ? 'Correct and close' : 'Reverse payment'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Segmented
          value={resolution}
          onChange={setResolution}
          options={[
            { value: 'uphold', label: 'Keep as paid' },
            { value: 'correct', label: 'Correct price' },
            { value: 'reverse', label: 'Reverse' },
          ]}
        />
        <p className="text-[13px] text-ink-600">{explain}</p>
        {resolution === 'correct' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Car type">
              <Select value={vc} onChange={(e) => setVc(e.target.value)}>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Service">
              <Select value={svc} onChange={(e) => setSvc(e.target.value)}>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}
        <Field label={resolution === 'reverse' ? 'Reason (needed)' : 'Note'}>
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you find?" />
        </Field>
      </div>
    </Dialog>
  );
}
