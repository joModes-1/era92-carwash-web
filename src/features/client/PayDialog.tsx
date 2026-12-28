'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Banknote, BookUser, Check, ChevronLeft, Clock, Copy, Smartphone, X } from 'lucide-react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/query';
import { num } from '@/lib/format';
import { Spinner, cx, toast } from '@/components/ui';

/**
 * Paying for a washed car — copies of the phone app's screens:
 *   - PaymentPromptSheet: "Pay UGX X" with the shield, then "Choose Payment Method"
 *     (MTN, Airtel, Cash, the +256 number). The worker's "Take payment" uses the
 *     same sheet (`staff`), as in the app.
 *   - CompletePaymentScreen: "Check your phone" while the customer approves.
 *   - PaymentSuccessScreen / PaymentReceipt: the receipt page with "Continue".
 * Phones get them exactly as the app shows them (bottom sheet, full pages);
 * wide screens show them as centred cards.
 */

type Method = 'mtn' | 'airtel' | 'cash';
const SWEEP = 'linear-gradient(99.29deg, #AC00FF 3.92%, #283B8F 77.06%)';
const ugxN = (n: any) => Number(n || 0).toLocaleString('en-US');

/** What the client still owes on a car after points; a free wash owes nothing. */
export function amountDue(w: any): number {
  if (!w || w.is_redemption) return 0;
  return num(w.amount_due_ugx ?? num(w.quoted_amount_ugx) - num(w.points_value_ugx));
}

/** A car that is washed and still owes money — the one moment payment is asked for. */
export function readyToPay(w: any): boolean {
  return !!w && w.status === 'ready' && amountDue(w) > 0 && !w.paid_online_at;
}

// ─────────────────────────────────────────────────────────────────────────────
// The customer's whole payment: sheet → (mobile money) Complete payment → receipt.
// ─────────────────────────────────────────────────────────────────────────────

type Stage =
  | { kind: 'sheet' }
  | { kind: 'complete'; paymentId: string; url: string | null; method: 'mtn' | 'airtel'; phone: string; receipt?: string }
  | { kind: 'receipt'; method: Method; receipt?: string; paid?: boolean; paidWith?: string | null };

/**
 * Same props as before (`wash`, `open`, `onClose`). The car is held from the moment
 * the sheet opens until the receipt is closed, so a refresh of the page behind it
 * (the car now has a payment method, or has been paid) never closes it half-way.
 */
export function PayDialog({ wash, open, onClose }: { wash: any; open: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [held, setHeld] = useState<any>(null);
  const [stage, setStage] = useState<Stage>({ kind: 'sheet' });
  if (open && wash && !held) {
    setHeld(wash);
    setStage({ kind: 'sheet' });
  }
  if (!held) return null;

  const finish = () => {
    setHeld(null);
    qc.invalidateQueries({ queryKey: ['client'] });
    onClose();
  };

  if (stage.kind === 'complete') {
    return (
      <CompletePayment
        wash={held}
        {...stage}
        onBack={() => setStage({ kind: 'sheet' })}
        onPaid={(paidWith) => setStage({ kind: 'receipt', method: stage.method, receipt: stage.receipt, paid: true, paidWith })}
      />
    );
  }

  if (stage.kind === 'receipt') {
    const due = num(held.amount_due_ugx ?? held.quoted_amount_ugx);
    const { method, paid, paidWith } = stage;
    const methodName = method === 'mtn' ? 'MTN Mobile Money' : method === 'airtel' ? 'Airtel Money' : 'cash';
    const title = paid ? 'Payment received' : method === 'cash' ? 'Pay at the bay' : 'Payment method saved';
    const sub = paid
      ? `UGX ${ugxN(due)} received by ${methodName}. The attendant has nothing to collect.`
      : due <= 0
        ? 'Nothing more to pay — your points cover this wash.'
        : method === 'cash'
          ? `Hand UGX ${ugxN(due)} cash to the attendant when your car is ready. They confirm it in the app.`
          : `Pay UGX ${ugxN(due)} with ${methodName} to the attendant at the bay. They confirm it in the app.`;
    const picked = method === 'mtn' ? 'MTN MoMo' : method === 'airtel' ? 'Airtel Money' : 'Cash';
    const paymentType =
      paid && paidWith ? (/airtel/i.test(paidWith) ? 'Airtel Money' : /mtn|momo/i.test(paidWith) ? 'MTN MoMo' : String(paidWith)) : picked;
    return (
      <PaymentReceipt
        title={title}
        sub={sub}
        reference={stage.receipt || held.receipt_no || held.job_no || 'Pending'}
        item={held.service_name || 'Wash'}
        paymentType={paymentType}
        recipient={held.branch_name || 'era92 Carwash'}
        amountUgx={due}
        onClose={() => {
          // The app's note on the home screen after paying.
          toast(
            paid
              ? 'Payment received. Thanks — you have nothing more to pay. Your points will show in your account shortly.'
              : 'Payment method saved. Pay the attendant when your car is ready — you earn your points once they confirm it.',
          );
          finish();
        }}
      />
    );
  }

  return (
    <PaymentSheet
      wash={held}
      onClose={finish}
      onDone={(method, receipt, paid, paidWith) => setStage({ kind: 'receipt', method, receipt, paid, paidWith })}
      onStarted={(p) => {
        // A payment page from the network opens in a new tab straight from the tap (browsers block it later).
        if (p.url) window.open(p.url, '_blank', 'noopener');
        setStage({ kind: 'complete', ...p });
      }}
    />
  );
}

/** The worker's "Take payment": the same sheet, in the worker's hands. */
export function TakePaymentSheet({ wash, onClose, onDone }: { wash: any | null; onClose: () => void; onDone: (method: Method) => void }) {
  if (!wash) return null;
  return <PaymentSheet key={wash.id} staff wash={wash} onClose={onClose} onDone={(m) => onDone(m)} onStarted={() => {}} />;
}

// ─────────────────────────────────────────────────────────────────────────────
// PaymentPromptSheet
// ─────────────────────────────────────────────────────────────────────────────

function PaymentSheet({
  wash, staff, onClose, onDone, onStarted,
}: {
  wash: any;
  staff?: boolean;
  onClose: () => void;
  onDone: (method: Method, receiptNo?: string, paid?: boolean, paidWith?: string | null) => void;
  onStarted: (p: { paymentId: string; url: string | null; method: 'mtn' | 'airtel'; phone: string; receipt?: string }) => void;
}) {
  const [step, setStep] = useState<'prompt' | 'method' | 'waiting'>('prompt');
  const [waitingOn, setWaitingOn] = useState<{ method: 'mtn' | 'airtel'; phone: string } | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const available = useApi(['payments-available'], api.paymentsAvailable);
  const online = available.data?.online !== false;
  const [picked, setPicked] = useState<Method>('mtn');
  const method: Method = online ? picked : 'cash';
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Staff: ask whether the client has paid, every few seconds.
  const doneRef = useRef(onDone);
  useEffect(() => {
    doneRef.current = onDone;
  });
  useEffect(() => {
    if (!staff || step !== 'waiting' || !wash?.id) return;
    let live = true;
    const check = async () => {
      try {
        const r: any = await api.washPayment(wash.id);
        if (!live) return;
        if (r?.paid || r?.wash_status === 'settled' || r?.payment?.status === 'succeeded') {
          doneRef.current(waitingOn?.method || 'mtn', undefined, true, null);
        } else if (r?.payment?.status === 'failed') {
          setError(r?.payment?.failure_reason || "Mobile money didn't go through. Try again, or take cash.");
          setStep('method');
        }
      } catch {
        /* keep waiting; the next check retries */
      }
    };
    const first = setTimeout(check, 1500);
    const t = setInterval(check, 3000);
    const slow = setTimeout(() => live && setTimedOut(true), 120_000);
    return () => {
      live = false;
      clearTimeout(first);
      clearInterval(t);
      clearTimeout(slow);
    };
  }, [staff, step, wash?.id, waitingOn?.method]);

  const amount = ugxN(wash?.amount_due_ugx ?? wash?.quoted_amount_ugx);
  const needsPhone = method !== 'cash';
  const local = phone.replace(/\D/g, '').replace(/^0/, '');
  const canPay = !needsPhone || local.length >= 9;

  const pay = async () => {
    if (!canPay || !wash) return;
    setSubmitting(true);
    setError('');
    try {
      if (staff) {
        if (!needsPhone) {
          const res: any = await api.settle(wash.id, { unverified_reason: 'no_app', payment_method: 'cash' });
          onDone('cash', res?.receipt_no, true, null);
          return;
        }
        const r: any = await api.requestWashPayment(wash.id, { phone: `0${local}`, network: method as 'mtn' | 'airtel' });
        if (r?.sent === false) setError(r.reason || 'Could not send the request. Take cash for this car.');
        else if (r?.status === 'failed') setError(r.failure_reason || "Mobile money didn't go through. Try again, or take cash.");
        else if (r?.status === 'succeeded') onDone(method, undefined, true, null);
        else {
          setWaitingOn({ method: method as 'mtn' | 'airtel', phone: `0${local}` });
          setTimedOut(false);
          setStep('waiting');
        }
        return;
      }
      const res: any = await api.declarePaymentIntent(wash.id, { method, phone: needsPhone ? `+256${local}` : undefined });
      if (needsPhone) {
        // No return address: the server only accepts the phone app's own.
        const p: any = await api.startPayment(wash.id, `0${local}`, method as 'mtn' | 'airtel');
        if (p.status === 'succeeded') {
          onDone(method, res?.receipt_no, true, null);
          return;
        }
        onStarted({
          paymentId: p.payment_id,
          url: p.next_action === 'redirect_url' ? p.redirect_url : null,
          method: method as 'mtn' | 'airtel',
          phone: `0${local}`,
          receipt: res?.receipt_no,
        });
        return;
      }
      onDone(method, res?.receipt_no);
    } catch (e: any) {
      setError(e?.message || 'Could not record your payment method. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SheetFrame onClose={onClose}>
      <div className="flex justify-end">
        <button onClick={onClose} className="cursor-pointer text-[12px] font-semibold text-ink-900">
          Close
        </button>
      </div>

      {step === 'waiting' ? (
        <div className="flex flex-col items-center text-center">
          <Spinner className="my-4 size-9 text-violet-500" />
          <div className="mb-2 text-[16px] font-bold text-violet-500">{timedOut ? 'No answer yet' : 'Waiting for the client'}</div>
          <p className="mb-6 whitespace-pre-line text-[12px] leading-5 text-ink-500">
            {timedOut
              ? `The request may not have reached ${waitingOn?.phone}. Check the number has enough balance, or take cash. If they approve now, this closes by itself.`
              : `A payment request went to ${waitingOn?.phone}.\nOnce they enter their ${waitingOn?.method === 'airtel' ? 'Airtel' : 'MTN'} PIN, the car closes by itself.`}
          </p>
          <button
            onClick={() => {
              setStep('method');
              setError(timedOut ? '' : 'Ask the client to decline the request on their phone first, so they are not charged twice.');
            }}
            className="cursor-pointer py-2 text-[12px] font-bold text-violet-500"
          >
            {timedOut ? 'Try again or take cash' : 'Client is paying cash instead'}
          </button>
        </div>
      ) : step === 'prompt' ? (
        <div className="flex flex-col items-center text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/art/shield.png" alt="" className="mt-2 mb-3 size-24 object-contain" />
          <div className="mb-2 text-[16px] font-bold text-violet-500">Pay UGX {amount}</div>
          <p className="mb-6 whitespace-pre-line text-[12px] leading-5 text-ink-500">
            {staff ? 'The car is washed and ready.\nChoose how the client is paying.' : "Your car is washed and ready.\nChoose how you'd like to pay."}
          </p>
          <SweepButton onClick={() => setStep('method')}>Make a payment</SweepButton>
        </div>
      ) : (
        <div>
          <div className="mt-3 mb-4 text-center text-[14px] font-semibold text-ink-900">Choose Payment Method</div>
          {online && (
            <div className="mb-2 flex gap-2">
              <MethodOption selected={method === 'mtn'} onClick={() => setPicked('mtn')} label="MTN" logo={<MtnLogo />} />
              <MethodOption selected={method === 'airtel'} onClick={() => setPicked('airtel')} label="Airtel" logo={<AirtelLogo />} />
            </div>
          )}
          <MethodOption selected={method === 'cash'} onClick={() => setPicked('cash')} label="Cash" logo={<Banknote className="size-3.5 text-ink-900" />} />

          {needsPhone && (
            <label className="mt-2 flex h-12 items-center gap-2 rounded-xl border border-[#E6E3F3] px-3 focus-within:border-violet-400">
              <UgandaFlag />
              <span className="text-[12px] font-semibold text-ink-500">+256</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').replace(/^256/, '').replace(/^0/, '').slice(0, 9))}
                placeholder="7XX XXX XXX"
                inputMode="numeric"
                autoComplete="tel-national"
                aria-label="Mobile money number"
                className="min-w-0 flex-1 bg-transparent text-[12px] text-ink-900 outline-none placeholder:text-ink-400"
              />
              <BookUser className="size-[15px] text-violet-500" />
            </label>
          )}

          {error && <p className="mt-2 text-center text-[11px] text-error">{error}</p>}

          <div className="mt-4">
            <SweepButton onClick={pay} disabled={!canPay} loading={submitting}>
              {needsPhone
                ? staff
                  ? `Request UGX ${amount} from ${method === 'airtel' ? 'Airtel' : 'MTN'}`
                  : `Pay UGX ${amount} with ${method === 'airtel' ? 'Airtel' : 'MTN'}`
                : staff
                  ? `Cash received · UGX ${amount}`
                  : `Pay UGX ${amount}`}
            </SweepButton>
          </div>
        </div>
      )}
    </SheetFrame>
  );
}

function MethodOption({ selected, onClick, label, logo }: { selected: boolean; onClick: () => void; label: string; logo: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cx(
        'flex h-12 flex-1 cursor-pointer items-center gap-2 rounded-xl border px-3 text-left',
        selected ? 'border-violet-500' : 'border-[#E6E3F3]',
        'w-full',
      )}
    >
      <span className={cx('flex size-[18px] items-center justify-center rounded-full border-[1.5px]', selected ? 'border-violet-500 bg-violet-500' : 'border-[#E6E3F3]')}>
        {selected && <Check className="size-2 text-white" strokeWidth={4} />}
      </span>
      <span className="flex w-7 justify-center">{logo}</span>
      <span className="text-[12px] font-semibold text-ink-900">{label}</span>
    </button>
  );
}

function MtnLogo() {
  return (
    <span className="flex h-[22px] w-[26px] items-center justify-center rounded bg-[#004F71]">
      <span className="rounded-lg bg-[#FFCC00] px-0.5 py-px text-[6px] leading-none font-black text-[#004F71]">MTN</span>
    </span>
  );
}

function AirtelLogo() {
  return (
    <span className="flex h-[22px] w-[26px] items-center justify-center rounded bg-[#E40000] text-[7px] font-bold text-white">airtel</span>
  );
}

function UgandaFlag() {
  return (
    <svg width="18" height="12" viewBox="0 0 18 12" aria-hidden className="shrink-0 rounded-[2px]">
      {['#000', '#FCDC04', '#D90000', '#000', '#FCDC04', '#D90000'].map((c, i) => (
        <rect key={i} y={i * 2} width="18" height="2" fill={c} />
      ))}
      <circle cx="9" cy="6" r="2.6" fill="#fff" />
    </svg>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// CompletePaymentScreen
// ─────────────────────────────────────────────────────────────────────────────

function friendlyReason(raw?: string | null): string {
  const t = String(raw || '').trim();
  if (!t || /^(failed|pending)$/i.test(t)) return '';
  if (/insufficient|exceeded|limit/i.test(t)) return 'Your mobile money balance is too low, or you have reached the limit on this number.';
  if (/pin|incorrect|invalid/i.test(t)) return 'The PIN was wrong or the request was not accepted.';
  if (/timeout|expired|no response|not approved|cancel/i.test(t)) return 'The request was not approved in time.';
  return `The network said: ${t}.`;
}

function CompletePayment({
  wash, paymentId, url, method, phone, onBack, onPaid,
}: {
  wash: any;
  paymentId: string;
  url: string | null;
  method: 'mtn' | 'airtel';
  phone: string;
  onBack: () => void;
  onPaid: (paidWith: string | null) => void;
}) {
  const [failed, setFailed] = useState(false);
  const [reason, setReason] = useState('');
  const [timedOut, setTimedOut] = useState(false);
  const network = method === 'airtel' ? 'Airtel Money' : 'MTN MoMo';
  const due = num(wash?.amount_due_ugx ?? wash?.quoted_amount_ugx);

  const paidRef = useRef(onPaid);
  useEffect(() => {
    paidRef.current = onPaid;
  });
  // Ask the server every few seconds while the customer approves on their phone.
  useEffect(() => {
    if (failed) return;
    let live = true;
    let busy = false;
    const check = async () => {
      if (!live || busy) return;
      busy = true;
      try {
        const p: any = await api.getPayment(paymentId);
        if (!live) return;
        if (p?.status === 'succeeded') {
          live = false;
          paidRef.current(p?.paid_with ?? null);
        } else if (p?.status === 'failed') {
          live = false;
          setReason(friendlyReason(p?.failure_reason));
          setFailed(true);
        }
      } catch {
        /* keep waiting */
      }
      busy = false;
    };
    const first = setTimeout(check, 1500);
    const t = setInterval(check, 3000);
    return () => {
      live = false;
      clearTimeout(first);
      clearInterval(t);
    };
  }, [failed, paymentId]);
  useEffect(() => {
    const t = setTimeout(() => setTimedOut(true), 120_000);
    return () => clearTimeout(t);
  }, []);

  return (
    <PageFrame bg="bg-page">
      <div className="flex items-center gap-2 border-b border-[#E6E3F3] bg-white px-4 pt-3 pb-3">
        <button onClick={onBack} className="flex size-[30px] cursor-pointer items-center" aria-label="Go back">
          <ChevronLeft className="size-5 text-ink-900" strokeWidth={2.5} />
        </button>
        <h1 className="text-[20px] font-extrabold tracking-tight text-ink-900">Complete payment</h1>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div className="flex items-center gap-3 rounded-2xl bg-white p-4 shadow-[0_2px_6px_rgba(18,22,40,0.06)]">
          <div className="min-w-0 flex-1">
            <div className="truncate text-[14px] font-bold text-ink-900">{wash?.service_name || 'Car wash'}</div>
            <div className="mt-0.5 truncate text-[11px] text-ink-500">
              {[wash?.plate, wash?.vehicle_class_name].filter(Boolean).join(' · ') || 'Your wash'}
            </div>
          </div>
          <div className="tnum text-[16px] font-bold text-ink-900">UGX {ugxN(due)}</div>
        </div>

        <div className="flex flex-col items-center rounded-2xl bg-white p-6 text-center shadow-[0_2px_6px_rgba(18,22,40,0.06)]">
          {failed ? (
            <>
              <span className="mt-2 mb-4 flex size-[84px] items-center justify-center rounded-full border-[3px] border-error-soft">
                <X className="size-7 text-error" strokeWidth={2.5} />
              </span>
              <div className="text-[16px] font-bold text-ink-900">Payment did not go through</div>
              <p className="mt-2 max-w-[320px] text-[12px] leading-5 text-ink-500">
                {reason ? `${reason} ` : ''}You have not been charged. Go back and try again, or choose another way to pay.
              </p>
              {phone && <p className="mt-4 text-[11px] text-ink-500">Number used: {phone}</p>}
              <div className="mt-4 w-full">
                <ActionButton onClick={onBack}>Try again</ActionButton>
              </div>
            </>
          ) : timedOut ? (
            <>
              <span className="mt-2 mb-4 flex size-[84px] items-center justify-center rounded-full border-[3px] border-warning-soft">
                <Clock className="size-7 text-warning" />
              </span>
              <div className="text-[16px] font-bold text-ink-900">No response from {network} yet</div>
              <p className="mt-2 max-w-[320px] text-[12px] leading-5 text-ink-500">
                The prompt may not have reached {phone || 'your phone'}. Check that the number is right and has enough balance, then try
                again. If you approve it now, this page still moves on by itself.
              </p>
              <div className="mt-4 w-full">
                <ActionButton onClick={onBack}>Try again</ActionButton>
              </div>
            </>
          ) : (
            <>
              <span className="relative mt-2 mb-4 flex size-[84px] items-center justify-center rounded-full border-[3px] border-violet-50">
                <span className="absolute -inset-[3px] animate-spin rounded-full border-[3px] border-transparent border-t-violet-500 border-r-violet-500 [animation-duration:1.1s]" />
                <Smartphone className="size-[26px] text-violet-500" />
              </span>
              <div className="text-[16px] font-bold text-ink-900">Check your phone</div>
              <p className="mt-2 max-w-[320px] text-[12px] leading-5 text-ink-500">
                {url
                  ? 'Finish the payment on the payment page. This page moves on by itself when it is done.'
                  : `Check the prompt on your phone (${phone || 'your number'}) and enter your ${network} PIN to authorise this payment.`}
              </p>
              <p className="mt-4 text-[11px] text-ink-500">Waiting for confirmation…</p>
              {url && (
                <button onClick={() => window.open(url, '_blank', 'noopener')} className="mt-3 cursor-pointer text-[12px] font-semibold text-violet-500">
                  Open payment page
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </PageFrame>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// PaymentReceipt
// ─────────────────────────────────────────────────────────────────────────────

function PaymentReceipt({
  title, sub, reference, item, paymentType, recipient, amountUgx, onClose,
}: {
  title: string;
  sub: string;
  reference: string;
  item: string;
  paymentType: string;
  recipient: string;
  amountUgx: number;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [when] = useState(() => new Date());
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reference);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* the reference is on screen either way */
    }
  };
  const date = `${when.toLocaleDateString('en-GB')} | ${when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}`;
  return (
    <PageFrame bg="bg-white">
      <div className="px-4 pt-3 pb-2">
        <button onClick={onClose} className="flex size-10 cursor-pointer items-center justify-center rounded-full bg-[#EDEFF5]" aria-label="Close">
          <X className="size-4 text-ink-900" strokeWidth={2.5} />
        </button>
      </div>
      <div className="flex flex-1 flex-col items-center overflow-y-auto px-6 pb-6">
        <span className="mt-8 mb-3 flex size-9 items-center justify-center rounded-full border-2 border-success">
          <Check className="size-4 text-success" strokeWidth={2.5} />
        </span>
        <div className="text-[18px] font-bold tracking-tight text-ink-900">{title}</div>
        <p className="mt-1.5 text-center text-[12px] leading-[19px] text-ink-400">{sub}</p>

        <div className="my-6 self-stretch border-b border-dashed border-[#E6E3F3]" />
        <button onClick={copy} className="flex w-full cursor-pointer items-center justify-between gap-3">
          <span className="text-[12px] text-ink-400">Reference number</span>
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[12px] font-extrabold tracking-[0.3px] text-ink-900">{reference}</span>
            {copied ? <Check className="size-3 text-success" /> : <Copy className="size-3 text-ink-400" />}
          </span>
        </button>
        {copied && <span className="mt-1 self-end text-[10px] font-bold text-success">Copied</span>}
        <div className="my-6 self-stretch border-b border-dashed border-[#E6E3F3]" />

        <div className="w-full space-y-3">
          <ReceiptRow label="Item" value={item} />
          <ReceiptRow label="Payment type" value={paymentType} />
          <ReceiptRow label="Recipient" value={recipient} />
          <ReceiptRow label="Date" value={date} />
          <ReceiptRow label="Total" value={`UGX ${ugxN(amountUgx)}`} />
        </div>
      </div>
      <div className="px-6 pt-3 pb-5">
        <ActionButton onClick={onClose}>Continue</ActionButton>
      </div>
    </PageFrame>
  );
}

function ReceiptRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[12px] text-ink-400">{label}</span>
      <span className="min-w-0 flex-1 truncate text-right text-[12px] font-bold text-ink-900">{value}</span>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Frames and buttons
// ─────────────────────────────────────────────────────────────────────────────

/** The app's bottom sheet; a centred card on wide screens. */
function SheetFrame({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-center">
      <button className="absolute inset-0 cursor-default bg-[rgba(11,14,28,0.55)]" onClick={onClose} aria-label="Close" />
      <div
        role="dialog"
        aria-modal="true"
        className="relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-white px-4 pt-4 pb-6 lg:max-w-[440px] lg:rounded-[28px] lg:pb-6"
      >
        {children}
      </div>
    </div>
  );
}

/** A full app page over everything; a centred card on wide screens. */
function PageFrame({ bg, children }: { bg: string; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 lg:flex lg:items-center lg:justify-center lg:bg-[rgba(11,14,28,0.55)]">
      <div className={cx('flex h-full w-full flex-col lg:h-[min(760px,92dvh)] lg:max-w-[440px] lg:overflow-hidden lg:rounded-[28px] lg:shadow-pop', bg)}>
        {children}
      </div>
    </div>
  );
}

function SweepButton({ onClick, disabled, loading, children }: { onClick: () => void; disabled?: boolean; loading?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 text-[16px] font-bold text-white shadow-btn transition hover:brightness-110 disabled:cursor-default disabled:opacity-50 disabled:shadow-none disabled:hover:brightness-100"
      style={{ backgroundImage: SWEEP }}
    >
      {loading ? <Spinner className="size-5 text-white" /> : children}
    </button>
  );
}

/** The app's default (primary) action button. */
function ActionButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="bg-grad-button h-12 w-full cursor-pointer rounded-xl px-5 text-[16px] font-bold text-white shadow-btn transition hover:brightness-110"
    >
      {children}
    </button>
  );
}
