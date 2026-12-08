'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, BarChart3, ShieldCheck, Wallet } from 'lucide-react';
import { api } from '@/lib/api';
import { ROLE_HOME, useAuth } from '@/lib/auth';
import { Button, Field, Input, Notice, PhoneInput } from '@/components/ui';
import { Logo } from '@/components/shell/AppShell';

/**
 * Phone + one-time code, the only way in for every role — the same flow as
 * the phone app's RegisterScreen. The server decides the role.
 */
export default function SignInPage() {
  const { actor, ready, signIn, refreshActor } = useAuth();
  const router = useRouter();

  const [step, setStep] = useState<'phone' | 'code' | 'name'>('phone');
  const [digits, setDigits] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [phoneShown, setPhoneShown] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const pendingHome = useRef<string | null>(null);

  useEffect(() => {
    if (ready && actor && step !== 'name') router.replace(ROLE_HOME[actor.role]);
  }, [ready, actor, step, router]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const phone = `+256${digits}`;

  async function sendCode() {
    if (digits.length !== 9) {
      setError('Enter the 9 digits after +256.');
      return;
    }
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      const r = await api.phoneStart(phone);
      setPhoneShown(r.phone_display || phone);
      setStep('code');
      setResendIn(60);
      // Test mode echoes the code, like the phone app it fills it in.
      if (r.otp_code) {
        setCode(String(r.otp_code));
        setInfo('Test mode: the code has been filled in for you.');
      } else if (r.delivery_error && !r.sms_skipped) {
        setInfo("We couldn't text the code just now. Wait a moment and send it again.");
      }
    } catch (e: any) {
      setError(e.message);
    }
    setLoading(false);
  }

  async function verify(c = code) {
    if (c.length !== 4) {
      setError('Enter the 4-digit code.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const v = await api.phoneVerify(phone, c);
      const next = await signIn(v);
      if (v.account_type === 'client' && v.is_new && v.name_needed) {
        pendingHome.current = ROLE_HOME[next.role];
        setStep('name');
        setLoading(false);
        return;
      }
      router.replace(ROLE_HOME[next.role]);
    } catch (e: any) {
      setError(e.message || 'That code did not work.');
      setCode('');
    }
    setLoading(false);
  }

  async function saveName() {
    setLoading(true);
    try {
      if (name.trim()) await api.updateMe({ full_name: name.trim() });
      await refreshActor();
    } catch {
      /* the name can be set later from Profile */
    }
    router.replace(pendingHome.current || '/client/');
  }

  return (
    <div className="grid grid-cols-1 min-h-screen lg:grid-cols-[1.1fr_1fr]">
      {/* Brand side */}
      <div className="relative hidden overflow-hidden bg-grad-hero p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -right-24 -top-24 size-[420px] rounded-full bg-brand-orange/30 blur-3xl" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/wordmark-knockout.png" alt="era92 Carwash" className="relative h-8 w-auto self-start" />
        <div className="relative mt-auto max-w-lg">
          <h1 className="text-[44px] font-extrabold leading-[1.05] tracking-tight">Your car wash, on the big screen.</h1>
          <p className="mt-4 text-lg text-white/80">
            Live jobs, cash, reports, staff and prices for owners and managers. Bookings and points for customers.
          </p>
          <div className="mt-10 grid grid-cols-3 gap-4">
            {[
              { icon: BarChart3, t: 'Reports', s: 'Every branch, any period' },
              { icon: Wallet, t: 'Cash', s: 'Who holds what, right now' },
              { icon: ShieldCheck, t: 'Control', s: 'Prices, staff, points' },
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

      {/* Form side */}
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-[420px]">
          <Logo className="mb-10 h-7 lg:hidden" />

          {step === 'phone' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendCode();
              }}
            >
              <h2 className="text-[28px] font-bold tracking-tight text-ink-900">Sign in</h2>
              <p className="mt-2 text-[15px] text-ink-500">
                Enter your phone number. We&apos;ll text you a 4-digit code. Owners, managers, attendants and customers all
                sign in here.
              </p>
              <div className="mt-8">
                <Field label="Phone number">
                  <PhoneInput value={digits} onChange={setDigits} autoFocus large />
                </Field>
              </div>
              {error && <div className="mt-3 text-[13px] font-medium text-error-text">{error}</div>}
              <Button type="submit" size="lg" className="mt-6 w-full" loading={loading}>
                Send code
              </Button>
              <p className="mt-6 text-[12px] text-ink-500">
                By continuing you agree to the{' '}
                <a className="font-semibold text-violet-600 hover:underline" href="/terms" target="_blank">
                  Terms
                </a>{' '}
                and{' '}
                <a className="font-semibold text-violet-600 hover:underline" href="/privacy" target="_blank">
                  Privacy policy
                </a>
                .
              </p>
            </form>
          )}

          {step === 'code' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                verify();
              }}
            >
              <button
                type="button"
                onClick={() => {
                  setStep('phone');
                  setCode('');
                  setError(null);
                  setInfo(null);
                }}
                className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-ink-500 hover:text-ink-800 cursor-pointer"
              >
                <ArrowLeft className="size-4" /> Change number
              </button>
              <h2 className="text-[28px] font-bold tracking-tight text-ink-900">Enter the code</h2>
              <p className="mt-2 text-[15px] text-ink-500">
                We sent a 4-digit code to <span className="font-semibold text-ink-800 tnum">{phoneShown}</span>.
              </p>
              <div className="mt-8">
                {/* A plain input, not the shared one: that one's small size fought this size and won. */}
                <input
                  value={code}
                  autoFocus
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="••••"
                  onChange={(e) => {
                    const c = e.target.value.replace(/\D/g, '').slice(0, 4);
                    setCode(c);
                    if (c.length === 4) verify(c);
                  }}
                  className="h-[72px] w-full rounded-xl border border-line bg-card pl-[0.5em] text-center text-[36px] font-bold tracking-[0.5em] text-ink-900 outline-none placeholder:text-ink-300 focus:border-violet-400 focus:ring-4 focus:ring-violet-100 transition tnum"
                />
              </div>
              {info && (
                <div className="mt-3">
                  <Notice tone="info">{info}</Notice>
                </div>
              )}
              {error && <div className="mt-3 text-[13px] font-medium text-error-text">{error}</div>}
              <Button type="submit" size="lg" className="mt-6 w-full" loading={loading}>
                Sign in
              </Button>
              <button
                type="button"
                disabled={resendIn > 0 || loading}
                onClick={sendCode}
                className="mt-4 w-full text-center text-sm font-semibold text-violet-600 disabled:text-ink-400 cursor-pointer"
              >
                {resendIn > 0 ? `Send a new code in ${resendIn}s` : 'Send a new code'}
              </button>
            </form>
          )}

          {step === 'name' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveName();
              }}
            >
              <h2 className="text-[28px] font-bold tracking-tight text-ink-900">Welcome to era92 Carwash</h2>
              <p className="mt-2 text-[15px] text-ink-500">What should the attendants call you?</p>
              <div className="mt-8">
                <Field label="Your name">
                  <Input large value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="e.g. Mary N." />
                </Field>
              </div>
              <Button type="submit" size="lg" className="mt-6 w-full" loading={loading}>
                Continue
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
