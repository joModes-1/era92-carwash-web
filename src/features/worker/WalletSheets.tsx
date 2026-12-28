'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Info, Loader2, X } from 'lucide-react';
import { api } from '@/lib/api';
import { PhoneInput, cx } from '@/components/ui';

/**
 * Web copies of the app's wallet sheets
 * (mobile/src/screens/worker/WithdrawSheet.tsx and CoverCashSheet.tsx):
 * same steps, same words. On a phone they rise from the bottom like the app's
 * sheet; on wider screens they sit in the middle.
 */

const ugx = (n: any) => Math.round(Number(n || 0)).toLocaleString('en-US');
const networkName = (n?: string | null) => (n === 'airtel' ? 'Airtel' : n === 'mtn' ? 'MTN' : '');
const SWEEP = 'linear-gradient(99.29deg, #AC00FF 3.92%, #283B8F 77.06%)';

/** The app's bottom sheet: closes on the backdrop or Escape unless something is being sent. */
function Sheet({ open, onClose, dismissable, children }: { open: boolean; onClose: () => void; dismissable: boolean; children: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissable) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, dismissable, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-center lg:p-4">
      <div className="absolute inset-0 bg-ink-950/55" onClick={() => dismissable && onClose()} />
      <div
        role="dialog"
        aria-modal="true"
        className="relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[28px] bg-card px-5 pb-7 pt-3 shadow-pop lg:max-w-[440px] lg:rounded-[28px] lg:pt-5"
      >
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-ink-200 lg:hidden" />
        {children}
      </div>
    </div>,
    document.body,
  );
}

function CloseText({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <div className="flex justify-end">
      <button type="button" onClick={onClick} disabled={disabled} className="text-[14px] font-semibold text-ink-900 hover:text-violet-600 disabled:opacity-50">
        {label}
      </button>
    </div>
  );
}

const Title = ({ children }: { children: React.ReactNode }) => <h2 className="mt-2 text-center text-[20px] font-bold text-ink-900">{children}</h2>;
const Sub = ({ children }: { children: React.ReactNode }) => (
  <p className="mb-5 mt-1 whitespace-pre-line text-center text-[14px] leading-5 text-ink-500">{children}</p>
);
const Hint = ({ children, bad }: { children: React.ReactNode; bad?: boolean }) => (
  <p className={cx('mt-2 text-center text-[12px]', bad ? 'text-error' : 'text-ink-500')}>{children}</p>
);

function SweepButton({ children, onClick, loading, disabled, className }: { children: React.ReactNode; onClick: () => void; loading?: boolean; disabled?: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      className={cx(
        'flex h-[56px] w-full items-center justify-center gap-2 rounded-[28px] text-[16px] font-bold text-white shadow-btn transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100',
        className,
      )}
      style={{ backgroundImage: SWEEP }}
    >
      {loading ? <Loader2 className="size-5 animate-spin" /> : null}
      {children}
    </button>
  );
}

function AmountField({ amount, setAmount, onMax, maxOff, label }: { amount: string; setAmount: (v: string) => void; onMax: () => void; maxOff: boolean; label: string }) {
  return (
    <div className="flex h-[60px] items-center gap-2 rounded-xl border border-line px-4 focus-within:border-violet-400 focus-within:ring-4 focus-within:ring-violet-100">
      <span className="text-[14px] font-semibold text-ink-500">UGX</span>
      <input
        value={amount ? ugx(amount) : ''}
        onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 9))}
        placeholder="0"
        inputMode="numeric"
        aria-label={label}
        className="tnum h-full min-w-0 flex-1 bg-transparent text-[26px] font-bold text-ink-900 outline-none placeholder:text-ink-400"
      />
      <button type="button" onClick={onMax} disabled={maxOff} className="text-[14px] font-bold text-violet-500 disabled:opacity-40">
        Max
      </button>
    </div>
  );
}

function Badge({ tone, children }: { tone: 'success' | 'error' | 'warning'; children: React.ReactNode }) {
  const cls = tone === 'success' ? 'bg-success-soft text-success' : tone === 'error' ? 'bg-error-soft text-error' : 'bg-warning-soft text-warning';
  return <span className={cx('mx-auto mb-2 mt-2 flex size-16 items-center justify-center rounded-full', cls)}>{children}</span>;
}

const newId = (p: string) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

/* ─── Withdraw ────────────────────────────────────────────────────────── */

type Step = 'form' | 'confirm' | 'code' | 'result';
type Dest = 'self' | 'other';

/**
 * Send what is in the worker's account to an MTN / Airtel number.
 *   own number      amount, then the button;
 *   another number  amount + number → the name it is registered to → a code
 *                   texted to the worker's own phone → send.
 * One request id per attempt, so a double click or a retry is one withdrawal.
 */
export function WithdrawSheet({ open, wallet, onClose, onChanged }: { open: boolean; wallet: any; onClose: () => void; onChanged: () => void }) {
  return open ? <WithdrawBody wallet={wallet} onClose={onClose} onChanged={onChanged} /> : null;
}

/** Mounted fresh each time the sheet opens, so every opening starts clean. */
function WithdrawBody({ wallet, onClose, onChanged }: { wallet: any; onClose: () => void; onChanged: () => void }) {
  const o = wallet?.withdraw || {};
  const [step, setStep] = useState<Step>('form');
  const [dest, setDest] = useState<Dest>('self');
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<any>(null);
  const [sentTo, setSentTo] = useState('');
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [requestId, setRequestId] = useState(() => newId('w'));
  const changed = useRef(false);

  const value = Number(amount || 0);
  const otherOff = Number(o.other_daily_limit_ugx || 0) <= 0;
  const limit = dest === 'self' ? Number(o.max_ugx || 0) : Math.min(Number(o.max_ugx || 0), Number(o.other_remaining_today_ugx || 0));
  const problem = !value
    ? ''
    : value < Number(o.min_ugx || 0)
      ? `The smallest withdrawal is UGX ${ugx(o.min_ugx)}`
      : value > Number(o.max_ugx || 0)
        ? `You can withdraw up to UGX ${ugx(o.max_ugx)} (the fee is UGX ${ugx(o.fee_ugx)})`
        : dest === 'other' && value > Number(o.other_remaining_today_ugx || 0)
          ? Number(o.other_remaining_today_ugx || 0) > 0
            ? `You can send up to UGX ${ugx(o.other_remaining_today_ugx)} more to other numbers today`
            : "You've reached today's limit for other numbers"
          : '';

  const phoneOk = dest === 'self' || phone.length === 9;
  const canContinue = value > 0 && !problem && phoneOk && !busy;
  const destPhone = dest === 'self' ? undefined : `0${phone}`;

  const close = () => {
    if (busy) return;
    if (changed.current) onChanged();
    onClose();
  };

  const send = async (withCode?: string) => {
    setBusy(true);
    setError('');
    try {
      const r: any = await api.withdraw({
        amount_ugx: value,
        request_id: requestId,
        ...(destPhone ? { phone: destPhone } : {}),
        ...(withCode ? { code: withCode } : {}),
      });
      changed.current = true;
      setResult(r?.withdrawal || null);
      setStep('result');
    } catch (e: any) {
      setError(e?.message || 'Could not send it. Try again.');
    }
    setBusy(false);
  };

  const onContinue = async () => {
    if (!canContinue) return;
    if (dest === 'self') {
      await send();
      return;
    }
    setBusy(true);
    setError('');
    try {
      const p: any = await api.withdrawPreview(`0${phone}`);
      setPreview(p);
      if (p?.to_self) {
        setBusy(false);
        await send();
        return;
      }
      setStep('confirm');
    } catch (e: any) {
      setError(e?.message || 'Could not check that number. Try again.');
    }
    setBusy(false);
  };

  const askCode = async () => {
    setBusy(true);
    setError('');
    try {
      const r: any = await api.withdrawCode(value, `0${phone}`);
      setSentTo(r?.sent_to || '');
      setCode('');
      setStep('code');
    } catch (e: any) {
      setError(e?.message || 'Could not send the code. Try again.');
    }
    setBusy(false);
  };

  const again = () => {
    setRequestId(newId('w'));
    setResult(null);
    setError('');
    setCode('');
    setPreview(null);
    setStep('form');
  };

  const errorLine = error ? <Hint bad>{error}</Hint> : null;

  return (
    <Sheet open onClose={close} dismissable={!busy}>
      <CloseText label={step === 'result' ? 'Done' : 'Close'} onClick={close} disabled={busy} />

      {step === 'form' ? (
        <div>
          <Title>Withdraw</Title>
          <Sub>In your account: UGX {ugx(wallet?.available_ugx)}</Sub>
          <AmountField amount={amount} setAmount={setAmount} onMax={() => setAmount(String(Math.max(0, limit)))} maxOff={limit <= 0} label="Amount to withdraw" />
          {problem ? (
            <Hint bad>{problem}</Hint>
          ) : (
            <Hint>
              Fee UGX {ugx(o.fee_ugx)}
              {value > 0 ? ` · UGX ${ugx(value + Number(o.fee_ugx || 0))} leaves your account` : ''}
            </Hint>
          )}

          <p className="mb-2 mt-5 text-[14px] font-semibold text-ink-900">Send to</p>
          <div role="radiogroup" aria-label="Send to" className="space-y-2">
            <DestOption
              selected={dest === 'self'}
              onClick={() => {
                setDest('self');
                setError('');
              }}
              title="My number"
              sub={`${o.own_phone_display || ''}${o.own_network ? ` · ${networkName(o.own_network)}` : ''}`}
            />
            <DestOption
              selected={dest === 'other'}
              onClick={() => {
                if (!otherOff) {
                  setDest('other');
                  setError('');
                }
              }}
              title="Another number"
              sub={otherOff ? 'Switched off by your manager' : `Up to UGX ${ugx(o.other_remaining_today_ugx)} more today`}
              disabled={otherOff}
            />
          </div>
          {dest === 'other' ? (
            <div className="mt-2">
              <PhoneInput value={phone} onChange={setPhone} />
            </div>
          ) : null}

          {errorLine}
          <SweepButton className="mt-5" onClick={onContinue} loading={busy} disabled={!canContinue}>
            {dest === 'self' ? (value > 0 ? `Withdraw UGX ${ugx(value)}` : 'Withdraw') : 'Continue'}
          </SweepButton>
        </div>
      ) : null}

      {step === 'confirm' ? (
        <div>
          <Title>Check who gets it</Title>
          <div className="mt-3 flex flex-col items-center rounded-xl border border-line px-4 py-5 text-center">
            <span className="tnum text-[20px] font-bold text-violet-500">UGX {ugx(value)}</span>
            <span className="my-0.5 text-[12px] text-ink-500">to</span>
            <span className="text-[16px] font-bold text-ink-900">{preview?.name || 'Name not available'}</span>
            <span className="mt-0.5 text-[14px] text-ink-500">
              {preview?.phone_display}
              {preview?.network ? ` · ${networkName(preview.network)}` : ''}
            </span>
          </div>
          <p className="mt-3 text-center text-[12px] leading-[18px] text-ink-500">
            {preview?.name
              ? 'Make sure this is the right person. Money sent to the wrong number cannot be taken back.'
              : "We couldn't look up the name for this number. Check the number carefully: money sent to the wrong number cannot be taken back."}
          </p>
          <Hint>
            Fee UGX {ugx(o.fee_ugx)} · UGX {ugx(value + Number(o.fee_ugx || 0))} leaves your account
          </Hint>
          {errorLine}
          <SweepButton className="mt-5" onClick={askCode} loading={busy}>
            Text me a code
          </SweepButton>
          <LinkButton
            onClick={() => {
              setStep('form');
              setError('');
            }}
          >
            Change the number
          </LinkButton>
        </div>
      ) : null}

      {step === 'code' ? (
        <div>
          <Title>Enter the code</Title>
          <Sub>
            We texted a 4-digit code to {sentTo || 'your phone'} to confirm sending UGX {ugx(value)} to {preview?.phone_display}.
          </Sub>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
            placeholder="0000"
            inputMode="numeric"
            maxLength={4}
            aria-label="Confirmation code"
            className="tnum h-[60px] w-full rounded-xl border border-line text-center text-[28px] font-bold tracking-[10px] text-ink-900 outline-none placeholder:text-ink-400 focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
          />
          {errorLine}
          <SweepButton className="mt-5" onClick={() => send(code)} loading={busy} disabled={code.length !== 4}>
            Send UGX {ugx(value)}
          </SweepButton>
          <LinkButton onClick={askCode} disabled={busy}>
            Send a new code
          </LinkButton>
        </div>
      ) : null}

      {step === 'result' ? <WithdrawResult w={result} onAgain={again} onDone={close} /> : null}
    </Sheet>
  );
}

function WithdrawResult({ w, onAgain, onDone }: { w: any; onAgain: () => void; onDone: () => void }) {
  const where = `${w?.phone_display || ''}${w?.network ? ` · ${networkName(w.network)}` : ''}`;
  if (w?.status === 'succeeded') {
    return (
      <div className="text-center">
        <Badge tone="success">
          <Check className="size-7" />
        </Badge>
        <Title>UGX {ugx(w.amount_ugx)} sent</Title>
        <Sub>{`To ${where}.\nFee UGX ${ugx(w.fee_ugx)}.`}</Sub>
        <SweepButton onClick={onDone}>Done</SweepButton>
      </div>
    );
  }
  if (w?.status === 'failed') {
    return (
      <div className="text-center">
        <Badge tone="error">
          <X className="size-7" />
        </Badge>
        <Title>It didn&apos;t go through</Title>
        <Sub>The network didn&apos;t accept it. Nothing was taken from your account.</Sub>
        <SweepButton onClick={onAgain}>Try again</SweepButton>
      </div>
    );
  }
  return (
    <div className="text-center">
      <Badge tone="warning">
        <Loader2 className="size-6 animate-spin" />
      </Badge>
      <Title>On its way</Title>
      <Sub>{`UGX ${ugx(w?.amount_ugx)} is being sent to ${where}. It can take a few minutes.\nYou'll see it in your activity, and we'll tell you when it arrives.`}</Sub>
      <SweepButton onClick={onDone}>Done</SweepButton>
    </div>
  );
}

function DestOption({ selected, onClick, title, sub, disabled }: { selected: boolean; onClick: () => void; title: string; sub: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'flex min-h-14 w-full items-center gap-3 rounded-xl border px-4 py-2 text-left transition disabled:opacity-50',
        selected ? 'border-violet-500' : 'border-line hover:border-violet-200',
      )}
    >
      <span className={cx('flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px]', selected ? 'border-violet-500 bg-violet-500' : 'border-line')}>
        {selected ? <Check className="size-2.5 text-white" strokeWidth={4} /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold text-ink-900">{title}</span>
        {sub ? <span className="mt-0.5 block text-[12px] text-ink-500">{sub}</span> : null}
      </span>
    </button>
  );
}

function LinkButton({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <div className="mt-2 flex justify-center">
      <button type="button" onClick={onClick} disabled={disabled} className="py-2 text-[14px] font-bold text-violet-500 hover:underline disabled:opacity-50">
        {children}
      </button>
    </div>
  );
}

/* ─── Cover cash from my account ──────────────────────────────────────── */

/**
 * A worker holding cash pays it down with the commission already in their
 * account: the cash to hand in and the account both go down by the same
 * amount. Over the owner's cash limit, it suggests just enough to get back
 * under it.
 */
export function CoverCashSheet({ open, wallet, onClose, onChanged }: { open: boolean; wallet: any; onClose: () => void; onChanged: () => void }) {
  return open ? <CoverBody wallet={wallet} onClose={onClose} onChanged={onChanged} /> : null;
}

function CoverBody({ wallet, onClose, onChanged }: { wallet: any; onClose: () => void; onChanged: () => void }) {
  const held = Number(wallet?.owes_ugx || 0);
  const available = Number(wallet?.available_ugx || 0);
  const max = Number(wallet?.cover_max_ugx || 0);
  const limit = Number(wallet?.withdraw?.cash_limit_ugx ?? Infinity);
  const needed = Number.isFinite(limit) ? Math.max(0, held - limit) : 0;
  const suggested = needed > 0 ? Math.min(max, needed) : max;

  const [amount, setAmount] = useState(suggested > 0 ? String(suggested) : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const [requestId] = useState(() => newId('c'));
  const changed = useRef(false);

  const value = Number(amount || 0);
  const problem = value > max ? `You can cover up to UGX ${ugx(max)}` : '';
  const canSend = value > 0 && !problem && !busy;

  const close = () => {
    if (busy) return;
    if (changed.current) onChanged();
    onClose();
  };

  const send = async () => {
    if (!canSend) return;
    setBusy(true);
    setError('');
    try {
      const r: any = await api.coverCash(value, requestId);
      changed.current = true;
      setResult(r);
    } catch (e: any) {
      setError(e?.message || 'Could not cover it. Try again.');
    }
    setBusy(false);
  };

  const left = Number(result?.wallet?.owes_ugx ?? 0);
  const stillOver = Number.isFinite(limit) && left > limit;

  return (
    <Sheet open onClose={close} dismissable={!busy}>
      <CloseText label={result ? 'Done' : 'Close'} onClick={close} disabled={busy} />
      {!result ? (
        <div>
          <Title>Cover cash from your account</Title>
          <Sub>
            You&apos;re holding UGX {ugx(held)} in cash. Your account has UGX {ugx(available)}.
          </Sub>
          <AmountField amount={amount} setAmount={setAmount} onMax={() => setAmount(String(max))} maxOff={max <= 0} label="Amount of cash to cover" />
          {problem ? <Hint bad>{problem}</Hint> : null}
          {!problem && needed > 0 ? (
            <Hint>
              UGX {ugx(Math.min(max, needed))} brings you back under the UGX {ugx(limit)} limit.
            </Hint>
          ) : null}
          <div className="mt-5 flex items-start gap-2">
            <Info className="mt-0.5 size-[15px] shrink-0 text-ink-500" />
            <p className="flex-1 text-[12px] leading-[18px] text-ink-500">
              You keep this much of the cash as the commission in your account. Your account goes down by the same amount, and so does the cash you have to hand in.
            </p>
          </div>
          {error ? <Hint bad>{error}</Hint> : null}
          <SweepButton className="mt-5" onClick={send} loading={busy} disabled={!canSend}>
            {value > 0 ? `Cover UGX ${ugx(value)}` : 'Cover cash'}
          </SweepButton>
        </div>
      ) : (
        <div className="text-center">
          <Badge tone="success">
            <Check className="size-7" />
          </Badge>
          <Title>UGX {ugx(result.covered_ugx)} covered</Title>
          <Sub>
            {left > 0 ? `You now hold UGX ${ugx(left)} in cash.` : "You don't hold any cash now."}
            {stillOver ? `\nHand in or cover UGX ${ugx(left - limit)} more to withdraw again.` : Number.isFinite(limit) && needed > 0 ? '\nYou can withdraw again.' : ''}
          </Sub>
          <SweepButton onClick={close}>Done</SweepButton>
        </div>
      )}
    </Sheet>
  );
}
