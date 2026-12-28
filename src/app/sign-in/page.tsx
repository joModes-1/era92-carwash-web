'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, ChevronLeft, Gift, Loader2, QrCode, Smartphone } from 'lucide-react';
import { api } from '@/lib/api';
import { ROLE_HOME, useAuth } from '@/lib/auth';
import { Button } from '@/components/ui';
import { Logo } from '@/components/shell/AppShell';

/**
 * Sign-in: the phone app's own screens, step for step — Welcome, "Enter
 * number", "Verify OTP", and the "Accounts" sheet for a brand-new number
 * (mobile/src/screens/WelcomeScreen.tsx and RegisterScreen.tsx, Figma
 * "92 wash"). Phone number and code only; the server decides the role.
 *
 * On a phone-sized window this is the whole page, so it looks the same as
 * the app. On a laptop the brand panel sits on the left and the right side
 * is the same phone-width column, unchanged.
 */

const CODE_LENGTH = 4;
const RESEND_SECONDS = 60;

type Step = 'welcome' | 'phone' | 'code';
type NewAccount = { name: string; phone: string; nameNeeded: boolean; home: string };

export default function SignInPage() {
  const { actor, ready, signIn, logout, refreshActor } = useAuth();
  const router = useRouter();

  const [step, setStep] = useState<Step>('welcome');
  const [digits, setDigits] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [newAccount, setNewAccount] = useState<NewAccount | null>(null);
  const [typedName, setTypedName] = useState('');
  const [entering, setEntering] = useState(false);
  const codeInput = useRef<HTMLInputElement>(null);
  // Set before signIn() for a brand-new client, so the redirect below cannot
  // fire in the moment between the sign-in and the Accounts sheet appearing.
  const holdForSheet = useRef(false);

  // Already signed in: straight to their home, unless the new-account sheet is up.
  useEffect(() => {
    if (ready && actor && !newAccount && !holdForSheet.current) router.replace(ROLE_HOME[actor.role]);
  }, [ready, actor, newAccount, router]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const phone = `+256${digits}`;
  const canSend = digits.length === 9 && !loading;
  const canVerify = code.length === CODE_LENGTH && !loading;

  function onPhoneChange(v: string) {
    // After the fixed 256: the 9-digit number only (a typed 0 or pasted 256 is dropped).
    let d = v.replace(/\D/g, '');
    if (d.startsWith('256')) d = d.slice(3);
    if (d.startsWith('0')) d = d.slice(1);
    setDigits(d.slice(0, 9));
    if (error) setError('');
  }

  async function sendCode() {
    if (!canSend) return;
    setLoading(true);
    setError('');
    try {
      const r = await api.phoneStart(phone);
      setResendIn(RESEND_SECONDS);
      setStep('code');
      // Only a test-mode backend echoes the code; fill it in like the app does.
      if (r.otp_code) setCode(String(r.otp_code));
      else setTimeout(() => codeInput.current?.focus(), 50);
      if (r.sent === false && !r.otp_code) setError('We could not send the code by SMS. Check the number, or try again.');
    } catch (e) {
      setError((e as Error).message || 'Could not send the code. Try again.');
    }
    setLoading(false);
  }

  async function verify() {
    if (!canVerify) return;
    setLoading(true);
    setError('');
    try {
      const v = await api.phoneVerify(phone, code);
      const isNewClient = v.account_type === 'client' && !!v.is_new;
      holdForSheet.current = isNewClient;
      const next = await signIn(v);
      if (isNewClient) {
        setNewAccount({
          name: next.full_name || v.full_name || 'Customer',
          phone: next.phone_display || next.phone || v.phone || phone,
          nameNeeded: !!v.name_needed,
          home: ROLE_HOME[next.role],
        });
        setTypedName('');
        setLoading(false);
        return;
      }
      router.replace(ROLE_HOME[next.role]);
    } catch (e) {
      holdForSheet.current = false;
      setError((e as Error).message || 'That code did not work.');
      setCode('');
    }
    setLoading(false);
  }

  /** "That's me": into the app as the new account. */
  async function enterAsNewAccount() {
    if (!newAccount) return;
    setEntering(true);
    try {
      if (newAccount.nameNeeded) await api.updateMe({ full_name: typedName.trim() });
      await refreshActor();
      router.replace(newAccount.home);
    } catch (e) {
      setEntering(false);
      setNewAccount(null);
      setError((e as Error).message || 'Could not open your account. Try again.');
    }
  }

  /** "Add account": keep the account just made, sign out, start again at the number. */
  async function addAnotherAccount() {
    await logout().catch(() => {});
    holdForSheet.current = false;
    setNewAccount(null);
    setStep('phone');
    setDigits('');
    setCode('');
    setError('');
  }

  return (
    <div className="grid min-h-screen grid-cols-1 bg-card lg:grid-cols-[1.1fr_1fr]">
      {/* Brand side: laptop only */}
      <div className="relative hidden overflow-hidden bg-grad-hero p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-24 -top-24 size-[420px] rounded-full bg-brand-orange/30 blur-3xl" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/wordmark-knockout.png" alt="era92 Carwash" className="relative h-8 w-auto self-start" />
        <div className="relative mt-auto max-w-lg">
          <h1 className="text-[44px] font-extrabold leading-[1.05] tracking-tight">A clean car, without the wait.</h1>
          <p className="mt-4 text-lg text-white/80">
            Book your wash, watch it happen, and get told the moment your car is ready. Earn points every time you
            come back.
          </p>
          <div className="mt-10 grid grid-cols-3 gap-4">
            {[
              { icon: QrCode, t: 'Book', s: 'Scan the branch QR and pick your wash' },
              { icon: Smartphone, t: 'Pay', s: 'Mobile money or card, no queue' },
              { icon: Gift, t: 'Points', s: 'Earn on every wash you pay for' },
            ].map(({ icon: Icon, t, s }) => (
              <div key={t} className="rounded-2xl bg-white/10 p-4 backdrop-blur">
                <Icon className="size-5" />
                <div className="mt-3 font-bold">{t}</div>
                <div className="text-[13px] text-white/75">{s}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* The phone app's screens, at phone width */}
      <div className="flex justify-center">
        <div className="relative flex min-h-screen w-full max-w-[420px] flex-col bg-card">
          {step === 'welcome' && (
            <>
              <div className="flex justify-center px-4 pt-10">
                <Logo className="h-8" />
              </div>
              <div className="flex flex-1 flex-col items-start justify-center px-4">
                <div className="text-[44px] font-black italic leading-[52px] tracking-tight text-ink-900 lg:text-[52px] lg:leading-[60px]">
                  TRUSTED &amp;
                  <br />
                  AFFORDABLE
                </div>
                <div className="mt-1.5 flex items-center gap-4">
                  <span
                    className="bg-clip-text pr-1 text-[44px] font-black italic uppercase leading-[48px] text-transparent lg:text-[52px] lg:leading-[56px]"
                    style={{ backgroundImage: 'linear-gradient(204.34deg, #AC00FF 5.6%, #283B8F 35.35%)' }}
                  >
                    CAR WASH
                  </span>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/art/full-car-wash.png" alt="" className="h-10 w-12 shrink-0 -scale-x-100 object-contain lg:h-12 lg:w-14" />
                </div>
              </div>
              <div className="flex flex-col gap-3 px-4 pb-4">
                <Button size="lg" className="w-full" onClick={() => setStep('phone')}>
                  Continue with phone number
                </Button>
                <p className="text-center text-[11px] leading-[15px] text-ink-400">
                  By continuing you accept our{' '}
                  <a className="font-semibold text-violet-500" href="/terms" target="_blank">
                    Terms &amp; Conditions
                  </a>{' '}
                  and{' '}
                  <a className="font-semibold text-violet-500" href="/privacy" target="_blank">
                    Privacy Policy
                  </a>
                </p>
              </div>
            </>
          )}

          {step === 'phone' && (
            <form
              className="flex flex-1 flex-col"
              onSubmit={(e) => {
                e.preventDefault();
                sendCode();
              }}
            >
              <Header title="Enter number" onBack={() => { setStep('welcome'); setError(''); }} />
              <div className="flex flex-1 flex-col justify-center px-4 pb-6">
                <div className="flex h-14 items-center gap-3 rounded-lg border-b border-line bg-ink-50 px-3 focus-within:border-violet-500">
                  <UgandaFlag />
                  <span className="text-base font-semibold text-ink-500">256</span>
                  <input
                    value={digits}
                    onChange={(e) => onPhoneChange(e.target.value)}
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    autoFocus
                    aria-label="Mobile number"
                    className="h-full min-w-0 flex-1 bg-transparent text-base font-semibold tracking-[0.4px] text-ink-900 outline-none tnum"
                  />
                </div>
                <div className="mt-2 text-[12px] text-ink-400">Enter mobile number</div>
                <ErrorBox error={error} />
              </div>
              <div className="px-4 pb-4 pt-3">
                <Button type="submit" size="lg" className="w-full" disabled={!canSend} loading={loading}>
                  Continue
                </Button>
              </div>
            </form>
          )}

          {step === 'code' && (
            <form
              className="flex flex-1 flex-col"
              onSubmit={(e) => {
                e.preventDefault();
                verify();
              }}
            >
              <Header title="Verify OTP" onBack={() => { setStep('phone'); setCode(''); setError(''); }} />
              <div className="flex flex-1 flex-col justify-center px-4 pb-6">
                <p className="text-center text-[14px] leading-[21px] text-ink-500">
                  Enter the OTP which has been sent to your
                  <br />
                  number ending with <span className="font-extrabold text-brand-orange tnum">****{digits.slice(-4)}</span>
                </p>

                {/* One real input behind the slots, so the browser can autofill an SMS code. */}
                <div
                  className="relative mx-auto mb-6 mt-8 flex gap-3"
                  onClick={() => codeInput.current?.focus()}
                >
                  {Array.from({ length: CODE_LENGTH }).map((_, i) => (
                    <div key={i} className="flex w-[38px] flex-col items-center">
                      <div className="h-8 text-center text-[24px] font-bold leading-8 text-ink-900 tnum">{code[i] ?? ''}</div>
                      <div className={`h-0.5 w-full rounded-full ${i === code.length || code[i] ? 'bg-ink-900' : 'bg-line'}`} />
                    </div>
                  ))}
                  <input
                    ref={codeInput}
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH));
                      if (error) setError('');
                    }}
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={CODE_LENGTH}
                    autoFocus
                    aria-label="Code"
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                </div>

                <div className="mb-1.5 text-center text-[13px] text-ink-500">A code has been sent to your phone</div>
                <button
                  type="button"
                  onClick={sendCode}
                  disabled={resendIn > 0 || loading}
                  className="mx-auto text-center text-[13px] font-bold text-error disabled:cursor-default cursor-pointer"
                >
                  {resendIn > 0 ? `Resend in 00:${String(resendIn).padStart(2, '0')}` : 'Resend code'}
                </button>
                <ErrorBox error={error} />
              </div>
              <div className="px-4 pb-4 pt-3">
                <Button type="submit" size="lg" className="w-full" disabled={!canVerify} loading={loading}>
                  Confirm
                </Button>
              </div>
            </form>
          )}

          {/* New account: the name it was given, before going in. Not closable by
              tapping outside: the only ways on are into it or onto another number. */}
          {newAccount && (
            <div className="absolute inset-0 z-10 flex items-end bg-ink-950/40">
              <div className="w-full rounded-t-[22px] bg-card px-4 pb-6 pt-5">
                <div className="text-center text-[14px] font-semibold text-ink-900">Accounts</div>
                {newAccount.nameNeeded ? (
                  <form
                    className="mt-3 flex flex-col gap-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (typedName.trim().length >= 2) enterAsNewAccount();
                    }}
                  >
                    <div className="text-center text-[12px] text-ink-400">What should we call you?</div>
                    <label className="text-[13px] font-semibold text-ink-700">
                      Your name
                      <input
                        value={typedName}
                        onChange={(e) => setTypedName(e.target.value)}
                        placeholder="e.g. Sarah Nakato"
                        maxLength={60}
                        autoFocus
                        className="mt-1.5 h-12 w-full rounded-lg border border-line bg-card px-3 text-[15px] font-normal text-ink-900 outline-none focus:border-violet-400"
                      />
                    </label>
                    <Button type="submit" size="lg" className="w-full" loading={entering} disabled={typedName.trim().length < 2}>
                      Continue
                    </Button>
                  </form>
                ) : (
                  <>
                    <div className="mb-6 mt-0.5 text-center text-[12px] text-ink-400">Choose account</div>
                    <button
                      type="button"
                      onClick={enterAsNewAccount}
                      disabled={entering}
                      aria-label={`Continue as ${newAccount.name}`}
                      className="flex w-full items-center gap-3 rounded-xl bg-ink-50 p-3 text-left cursor-pointer"
                    >
                      <span className="flex size-9 items-center justify-center rounded-full bg-card">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/art/full-car-wash.png" alt="" className="h-6 w-[30px] object-contain" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-semibold text-ink-900">{newAccount.name}</span>
                        <span className="mt-0.5 block truncate text-[12px] text-ink-400 tnum">{newAccount.phone}</span>
                      </span>
                      {entering && <Loader2 className="size-4 animate-spin text-violet-500" />}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={addAnotherAccount}
                  disabled={entering}
                  className="mt-4 flex h-11 w-full items-center justify-center rounded-xl bg-ink-50 text-[13px] font-semibold text-ink-900 cursor-pointer"
                >
                  Add account
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Header({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="flex items-center justify-between px-2 py-3">
      <button type="button" onClick={onBack} aria-label="Back" className="flex size-[34px] items-center justify-center cursor-pointer">
        <ChevronLeft className="size-5 text-ink-900" />
      </button>
      <div className="text-base font-bold tracking-tight text-ink-900">{title}</div>
      {/* Balances the back button so the title sits centred. */}
      <div className="size-[34px]" />
    </div>
  );
}

function ErrorBox({ error }: { error: string }) {
  if (!error) return null;
  return (
    <div className="mt-4 flex items-center gap-2 rounded-lg bg-error-soft px-3 py-2.5">
      <AlertCircle className="size-3.5 shrink-0 text-error" />
      <span className="flex-1 text-[13px] font-semibold text-error">{error}</span>
    </div>
  );
}

/** The real Uganda flag (same artwork as the phone app's UgandaFlag), not the emoji. */
function UgandaFlag() {
  return (
    <svg width="20" height="14" viewBox="0 0 512 341.3" aria-hidden="true">
      <path fill="#232323" d="M0 0h512v341.3H0z" />
      <path fill="#FFDA44" d="M0 56.9h512v56.9H0z" />
      <path fill="#D32300" d="M0 113.8h512v56.9H0z" />
      <path fill="#FFDA44" d="M0 227.6h512v56.9H0z" />
      <path fill="#D32300" d="M0 284.4h512v56.9H0z" />
      <circle fill="#FFF" cx="256" cy="170.7" r="80.7" />
      <path d="M234.5 127.5c.9-1.4-19.6-2-19.6-2 1.7-2.5 18.4-10.5 18.4-10.5s-.9-6 2.7-9.8l-4.5-9.8s7-3.4 18.4-3.4 19.9 7 21 13.1l-6.4 3.4c-.1 4.7 1.7 11.6-4.3 17.3-5.9 5.7-8.3 6.9-8.5 18.8 0 3.9 2.3 8.2 8.8 11.7 17.4 9.3 38.6 28.2 44.6 33.9 6.1 5.7 5.1 19.2 2.6 25.2s-12.1 14.3-14.3 13.6c-2.2-.6 1.2-9.2-3.5-11.6 0 0-8.9-7.6-16.8.6s-.2 25.2 3.9 28c4.1 2.8 1.7 5-1.9 5H247c-3.8 0-5.4-2.3-1.9-5 7.6-3.8 12.4-15.3 7.4-20.3-4.9-4.9-18.3 1.5-21.5 6.3-2.8 2.8-8.8 3.6-12.9-1.4s-4.1-10.4-1.1-12.5c7-4.8 0 0 .1-.1 0 0 11.9-8.6 29.9-9 3.9 0 4.8-2.2 2.2-4.8 0 0-30.9-27.4-28.1-44.2 3-18.3 20-26.3 13.4-32.5-1.3-1.8 0 0 0 0z" />
    </svg>
  );
}
