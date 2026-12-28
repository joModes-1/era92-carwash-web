'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Award, ChevronDown, ChevronLeft, ChevronUp, Gift, Map as MapIcon, MapPin, QrCode, RotateCw, Star } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/query';
import { num } from '@/lib/format';
import { Button, Skeleton, Spinner, cx, toast } from '@/components/ui';
import { artFor } from '@/features/client/art';
import { QrScannerView } from '@/components/QrScanner';
import { parseBranchQr } from '@/features/platform/branchQr';

/**
 * Booking — a copy of the phone app's three screens (used by /client/book, and by the
 * worker home's Walk-in with `walkIn`, as the app's worker walk-in opens this same form):
 *   1. "Scan QR Code" (BranchScanScreen → ScannerSheet): the black scan screen, the
 *      white title pill, the camera in its corner marks, "Enter ID manually";
 *   2. "Enter Car details" (BookWashScreen): the gradient service pill with its
 *      drop-down (car type + service), plate, colour, Continue;
 *   3. "Confirm & Book": the car render over the gradient summary card, Book Service.
 * `?pick=1` (the branch line on the home page) opens "Choose a branch" over the
 * scan screen, like the app's branch picker sheet.
 *
 * At phone width it is the app. Wider screens (lg and up) add, by CSS only: each
 * screen as a centred card, and on the details screen a live preview of the
 * summary card beside the form.
 *
 * walkIn: the worker books a client at the bay who doesn't use the app. No scan —
 * the worker's own branch and prices; an optional client phone (points + SMS
 * receipt); the last step starts the wash on the worker ("Start washing").
 */

const COLORS = ['White', 'Silver', 'Grey', 'Black', 'Blue', 'Red', 'Green', 'Gold', 'Brown', 'Other'];

/** "Book Service" / "Continue" — the app's sweep button: violet on the left into navy. */
const SWEEP = 'linear-gradient(99.29deg, #AC00FF 3.92%, #283B8F 77.06%)';
/** The service pill and the summary card: navy on the left into violet. */
const ACTION = 'linear-gradient(99.29deg, #283B8F 3.92%, #AC00FF 77.06%)';

type CarDraft = { vcId: string; svcId: string; plate: string; color: string };
const emptyCar = (): CarDraft => ({ vcId: '', svcId: '', plate: '', color: '' });
interface Branch {
  id: string;
  name: string;
  code?: string;
  address?: string | null;
  distance_km?: number | null;
}
const ugxN = (n: any) => Number(n || 0).toLocaleString('en-US');

/** A Ugandan number as typed → +256…, or null when it can't be one. */
function normalisePhone(input: string): string | null {
  const d = input.replace(/[^\d]/g, '');
  if (d.length === 10 && d.startsWith('0')) return `+256${d.slice(1)}`;
  if (d.length === 12 && d.startsWith('256')) return `+${d}`;
  if (d.length === 9 && !d.startsWith('0')) return `+256${d}`;
  return null;
}
const showPhone = (e164: string) => e164.replace(/^\+256(\d{3})(\d{3})(\d{3})$/, '0$1 $2 $3');
const newKey = () => `walkin-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export function BookFlow({ walkIn = false, onExit }: { walkIn?: boolean; /** Walk-in: back to the worker's home (it opens over it). */ onExit?: () => void }) {
  const { actor } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const orgId = actor?.org_id || '';
  const usePromo = !walkIn && params.get('promo') === '1';
  const payWithPoints = !walkIn && params.get('points') === '1' && !usePromo;
  const preselectServiceName = walkIn ? '' : params.get('service_name') || '';
  const leave = () => (walkIn && onExit ? onExit() : router.push(walkIn ? '/worker/' : '/client/'));

  const [chosen, setBranch] = useState<Branch | null>(null);
  const staffBranchId = actor?.branch_id || '';
  const staffBranchName = actor?.branch_name || 'Your branch';
  const staffBranch = useMemo(() => (staffBranchId ? { id: staffBranchId, name: staffBranchName } : null), [staffBranchId, staffBranchName]);
  const branch: Branch | null = walkIn ? staffBranch : chosen;
  // Walk-in: the client's phone (optional), and one key per set of details so a
  // retry after a dropped connection gets the same car back, not a second one.
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const walkInPhone = walkIn ? normalisePhone(phone) : null;
  const walkInKey = useRef('');
  const [manualBranch, setManualBranch] = useState(false);
  const [pickOpen, setPickOpen] = useState(params.get('pick') === '1');
  const [step, setStep] = useState<'details' | 'confirm'>('details');
  const [branchCode, setBranchCode] = useState('');
  const [finding, setFinding] = useState(false);

  const [cars, setCars] = useState<CarDraft[]>(() => (usePromo ? [emptyCar(), emptyCar()] : [emptyCar()]));
  const [openServices, setOpenServices] = useState<number | null>(null);
  const [openColors, setOpenColors] = useState<number | null>(null);
  const updateCar = (i: number, patch: Partial<CarDraft>) => setCars((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  const prices = useApi(
    [walkIn ? 'worker' : 'client', 'prices', branch?.id],
    () => (walkIn ? api.getEffectivePrices(branch!.id) : api.clientPricesForBranch(branch!.id)),
    { enabled: !!branch },
  );
  const points = useApi(['client', 'points'], api.clientPoints, { enabled: !walkIn });
  const vehicleClasses = useMemo(() => {
    const vcs = ((prices.data as any)?.vehicle_classes || []) as any[];
    // The staff price list calls a wash's client points client_points.
    return walkIn
      ? vcs.map((v) => ({ ...v, services: (v.services || []).map((x: any) => ({ ...x, client_points_awarded: x.client_points ?? 0 })) }))
      : vcs;
  }, [prices.data, walkIn]);
  useEffect(() => {
    walkInKey.current = '';
  }, [cars, walkInPhone]);

  // Once a branch's prices arrive: every car starts on the first car type, and a
  // tile tapped on the home page picks the first car's service, on whichever car
  // type offers it. (Set while rendering, once per branch.)
  const [initFor, setInitFor] = useState('');
  if (branch && prices.data && initFor !== branch.id) {
    setInitFor(branch.id);
    const firstVc = vehicleClasses[0]?.id || '';
    let firstCar: Partial<CarDraft> = {};
    if (preselectServiceName) {
      const match = vehicleClasses.find((v) => (v.services || []).some((x: any) => x.has_price && x.name === preselectServiceName));
      if (match) firstCar = { vcId: match.id, svcId: match.services.find((x: any) => x.name === preselectServiceName).id };
    }
    setCars((cs) => cs.map((c, i) => ({ ...c, vcId: firstVc, svcId: '', ...(i === 0 ? firstCar : {}) })));
  }

  const findBranch = async () => {
    const typed = branchCode.trim();
    if (!typed || finding) return;
    setFinding(true);
    try {
      const { code, orgId: qrOrg } = parseBranchQr(typed);
      setBranch(await api.resolveBranchCode(code, qrOrg || orgId));
    } catch (e: any) {
      toast(`Branch ID not recognised. ${e?.message || 'Ask staff for the branch ID.'}`, 'error');
    }
    setFinding(false);
  };
  const clearBranch = () => {
    setBranch(null);
    setInitFor('');
    setOpenServices(null);
    setCars((cs) => cs.map((c) => ({ ...c, vcId: '', svcId: '' })));
  };

  const describe = (car: CarDraft) => {
    const vehicleClass = vehicleClasses.find((v) => v.id === car.vcId);
    const services = ((vehicleClass?.services || []) as any[]).filter((x) => x.has_price);
    const service = services.find((x) => x.id === car.svcId);
    return { vehicleClass, services, service, price: num(service?.price_ugx) };
  };
  const described = cars.map(describe);
  // The 2-for-1 rule, as on the server: the dearer car is charged, the other is free.
  const paidIndex = cars.length === 2 && described[1].price > described[0].price ? 1 : 0;
  const paid = described[paidIndex];
  const canContinue = !!branch && cars.every((c) => !!c.vcId && !!c.svcId);

  const pts = points.data as any;
  const pointsPlan = useMemo(() => {
    const pv = num(pts?.point_value_ugx);
    const balance = num(pts?.balance);
    if (!payWithPoints || pv <= 0 || balance <= 0 || paid.price <= 0) return null;
    const used = Math.min(balance, Math.ceil(paid.price / pv));
    const value = Math.min(paid.price, used * pv);
    return { used, value, due: paid.price - value };
  }, [payWithPoints, pts, paid.price]);
  const pointsEarned =
    (walkIn && !walkInPhone) || (!walkIn && pts?.enabled === false) || (pointsPlan && pointsPlan.due === 0)
      ? 0
      : num(paid.service?.client_points_awarded);

  /** Continue from the details step — a walk-in's phone is checked first. */
  const toConfirm = () => {
    if (walkIn && phone.trim() && !walkInPhone) {
      setPhoneError('Check the number — it should look like 0772 123 456.');
      return;
    }
    setPhoneError('');
    setStep('confirm');
  };

  /** A walk-in: start the wash on this worker; it shows on their home. */
  const startWalkIn = async () => {
    const car = cars[0];
    const body = {
      vehicle_class_id: car.vcId,
      service_id: car.svcId,
      plate: car.plate.trim() || undefined,
      vehicle_color: car.color || undefined,
      client_phone: walkInPhone || undefined,
    };
    if (!walkInKey.current) walkInKey.current = newKey();
    let res: any;
    try {
      res = await api.startWalkIn(body, walkInKey.current);
    } catch (e: any) {
      // The shift opens itself when the home loads; if it hasn't yet, open it and try once more.
      if (e?.code !== 'NO_OPEN_SHIFT') throw e;
      await api.openShift().catch(() => {});
      res = await api.startWalkIn(body, walkInKey.current);
    }
    leave();
    if (res?.duplicate_warning) {
      toast('Started — check for a duplicate. A car of the same type and wash is already in the queue. If it is the same car, ask your manager to cancel one.');
    }
  };

  const [submitting, setSubmitting] = useState(false);
  const submit = async () => {
    if (!branch || !canContinue) return;
    setSubmitting(true);
    if (walkIn) {
      try {
        await startWalkIn();
      } catch (e: any) {
        if (['BAD_PHONE', 'STAFF_PHONE', 'PHONE_NOT_HERE'].includes(e?.code)) {
          setPhoneError(e.message);
          setStep('details');
        } else {
          toast(`Could not start this car. ${e?.message || 'Try again.'}`, 'error');
        }
        setSubmitting(false);
      }
      return;
    }
    const body = (c: CarDraft) => ({
      vehicle_class_id: c.vcId,
      service_id: c.svcId,
      plate: c.plate.trim() || undefined,
      vehicle_color: c.color || undefined,
    });
    try {
      if (usePromo) await api.clientBookPromo({ branch_id: branch.id, cars: cars.map(body) });
      else await api.clientBookWash({ branch_id: branch.id, ...body(cars[0]), use_points: payWithPoints || undefined });
      // The track and the payment prompt live on the home page.
      router.push('/client/');
    } catch (e: any) {
      const code = String(e?.code || e?.message || '');
      toast(
        payWithPoints && /NO_POINTS|POINTS_DISABLED|POINTS_NOT_SPENDABLE/i.test(code)
          ? `Points not available. ${e?.message || 'You have no points to use right now. You can still book and pay normally.'}`
          : /PROMO_CONFLICT/i.test(code)
            ? 'Offer already used. You have already used the 2-for-1 offer on this account. You can still book your cars normally.'
            : `Could not book this wash. ${e?.message || 'Try again.'}`,
        'error',
      );
      setSubmitting(false);
    }
  };

  if (walkIn && !branch) {
    return (
      <div className={cx(SCREEN, 'lg:max-w-[520px]')}>
        <Header title="Enter Car details" onBack={leave} />
        <p className="px-6 py-16 text-center text-[12px] text-ink-500">Your account has no branch yet. Ask your manager to add you to one.</p>
      </div>
    );
  }

  // ── 1 · Scan ──
  if (!branch && !manualBranch) {
    return (
      <>
        <ScanStep
          orgId={orgId}
          onBack={leave}
          onPicked={(b) => {
            setBranch(b);
            setStep('details');
          }}
          onManual={() => setManualBranch(true)}
        />
        {pickOpen && (
          <BranchPicker
            orgId={orgId}
            onClose={() => setPickOpen(false)}
            onPicked={(b) => {
              setPickOpen(false);
              setBranch(b);
            }}
          />
        )}
      </>
    );
  }

  if (submitting) {
    return (
      <div className={cx(SCREEN, 'items-center justify-center lg:min-h-[560px] lg:max-w-[520px]')}>
        <Spinner className="size-8 text-[#AC00FF]" />
      </div>
    );
  }

  const branchName = branch?.name || '';
  const loadingPrices = !!branch && prices.isLoading;
  if (loadingPrices || (branch && prices.error)) {
    return (
      <div className={cx(SCREEN, 'lg:max-w-[520px]')}>
        <Header title="Enter Car details" onBack={() => (walkIn ? leave() : manualBranch ? clearBranch() : setBranch(null))} />
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
          {loadingPrices ? (
            <Spinner className="size-8 text-[#AC00FF]" />
          ) : (
            <>
              <div className="text-[16px] font-extrabold text-ink-900">Could not load prices</div>
              <div className="text-[12px] text-ink-500">{(prices.error as any)?.message || 'Try again.'}</div>
              <Button icon={<RotateCw className="size-4" />} onClick={() => prices.refetch()}>
                Try again
              </Button>
            </>
          )}
        </div>
      </div>
    );
  }

  const summary = (
    <SummaryCard
      cars={cars}
      described={described}
      paidIndex={paidIndex}
      branchName={branchName}
      payWithPoints={payWithPoints}
      pointsPlan={pointsPlan}
      pointsEarned={pointsEarned}
      clientPhone={walkIn ? (walkInPhone ? showPhone(walkInPhone) : 'Not given') : undefined}
    />
  );

  // ── 3 · Confirm & Book ──
  if (step === 'confirm' && branch) {
    return (
      <div className={cx(SCREEN, 'lg:max-w-[520px]')}>
        <Header title="Confirm & Book" onBack={() => setStep('details')} />
        <div className="flex-1 px-4 pb-6">{summary}</div>
        <Footer>
          <SweepButton onClick={submit}>{cars.length === 2 ? 'Book both cars' : walkIn ? 'Start washing' : 'Book Service'}</SweepButton>
        </Footer>
      </div>
    );
  }

  // ── 2 · Enter car details ──
  const needsBranch = manualBranch && !branch;
  return (
    <div className={cx(SCREEN, 'lg:max-w-[980px]')}>
      <Header
        title={usePromo ? 'Enter both cars' : 'Enter Car details'}
        onBack={() => {
          if (walkIn) return leave();
          if (manualBranch) {
            setManualBranch(false);
            setBranchCode('');
          }
          clearBranch();
        }}
      />
      <div className="flex-1 px-4 pb-6 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-10 lg:px-8">
        <div>
          {needsBranch ? null : (
            <p className="mb-[7px] text-[11px] text-ink-400">{walkIn ? `${branchName} · Walk-in, client without the app` : branchName}</p>
          )}

          {manualBranch && (
            <div className="mb-6">
              <div className="mb-1.5 text-[11px] text-ink-500">Branch ID</div>
              <div className="flex items-center gap-2">
                <input
                  value={branchCode}
                  onChange={(e) => {
                    setBranchCode(e.target.value.toUpperCase());
                    if (branch) clearBranch();
                  }}
                  onKeyDown={(e) => e.key === 'Enter' && findBranch()}
                  placeholder="e.g. NTD"
                  maxLength={40}
                  autoFocus
                  aria-label="Branch ID"
                  className={cx(INPUT, 'min-w-0 flex-1')}
                />
                <Button className="h-[46px] px-5" onClick={branch ? clearBranch : findBranch} loading={finding} disabled={!branch && !branchCode.trim()}>
                  {branch ? 'Change' : 'Find'}
                </Button>
              </div>
              <p className="mt-1.5 text-[11px] text-ink-400">
                {branch ? `Branch found: ${branch.name}` : 'The ID is printed under the QR code on the wall. Ask staff if you cannot find it.'}
              </p>
            </div>
          )}

          {usePromo && (
            <div className="mt-1 mb-4 flex items-start gap-2 rounded-2xl border border-[#C9A3F5] bg-violet-50 p-3">
              <Gift className="mt-0.5 size-3.5 shrink-0 text-violet-500" />
              <p className="text-[12px] leading-[19px] text-ink-900">
                <b className="font-extrabold">Wash 2 cars for the price of 1. </b>
                Add both cars — the dearer wash is charged and the other one is free.
              </p>
            </div>
          )}

          {cars.map((car, i) => {
            const { services, service, vehicleClass } = described[i];
            const art = artFor(service?.name || vehicleClass?.name || '');
            const servicesOpen = openServices === i;
            const colorsOpen = openColors === i;
            return (
              <div key={i} className={cx(i > 0 && 'mt-6 border-t border-[#E6E3F3] pt-6')}>
                {cars.length > 1 && <div className="mb-1 text-[16px] font-extrabold tracking-tight text-ink-900">Car {i + 1}</div>}
                <p className="mb-3 text-[11px] text-ink-400">Select service</p>

                <button
                  onClick={() => setOpenServices(servicesOpen ? null : i)}
                  disabled={needsBranch}
                  className={cx(
                    'flex w-full cursor-pointer items-center gap-3 rounded-full px-2 py-2.5 text-left shadow-[0_2px_6px_rgba(18,22,40,0.06)] disabled:cursor-default disabled:opacity-55',
                  )}
                  style={{ backgroundImage: ACTION }}
                >
                  <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/[0.18]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={art.src} alt="" className={cx('size-full object-contain', art.flip && '-scale-x-100')} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[12px] font-bold text-white">
                    {service
                      ? `${service.name} (UGX ${ugxN(service.price_ugx)})`
                      : needsBranch
                        ? 'Find the branch to see services'
                        : 'Choose a service'}
                  </span>
                  <span className="mr-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-white">
                    {servicesOpen ? <ChevronUp className="size-3 text-violet-500" strokeWidth={3} /> : <ChevronDown className="size-3 text-violet-500" strokeWidth={3} />}
                  </span>
                </button>

                {servicesOpen && (
                  <div className="mt-2 rounded-2xl bg-[#EDEFF5] p-3">
                    {vehicleClasses.length > 1 && (
                      <>
                        <div className={DROP_LABEL}>CAR TYPE</div>
                        <div className="flex flex-wrap gap-2">
                          {vehicleClasses.map((v) => (
                            <Chip key={v.id} on={car.vcId === v.id} onClick={() => updateCar(i, { vcId: v.id, svcId: '' })}>
                              {v.name}
                            </Chip>
                          ))}
                        </div>
                      </>
                    )}
                    <div className={cx(DROP_LABEL, 'mt-3')}>SERVICE</div>
                    {services.length === 0 ? (
                      <p className="py-2 text-[12px] text-ink-400">No priced services for this car type.</p>
                    ) : (
                      services.map((sv: any) => {
                        const on = car.svcId === sv.id;
                        return (
                          <button
                            key={sv.id}
                            onClick={() => {
                              updateCar(i, { svcId: sv.id });
                              setOpenServices(null);
                            }}
                            className={cx('mb-2 flex w-full cursor-pointer items-center gap-3 rounded-xl p-3 text-left', on ? 'bg-violet-50' : 'bg-white')}
                          >
                            <span className={cx('flex size-[18px] items-center justify-center rounded-full border-2', on ? 'border-violet-500' : 'border-[#E6E3F3]')}>
                              {on && <span className="size-2 rounded-full bg-violet-500" />}
                            </span>
                            <span className="flex-1 text-[12px] font-bold text-ink-900">{sv.name}</span>
                            <span className="tnum text-[12px] font-extrabold text-violet-500">UGX {ugxN(sv.price_ugx)}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}

                <p className="mt-6 mb-[7px] text-[11px] text-ink-400">Enter Car Details</p>
                <div className="mb-1.5 text-[11px] text-ink-500">Plate number</div>
                <input
                  value={car.plate}
                  onChange={(e) => updateCar(i, { plate: e.target.value.toUpperCase() })}
                  placeholder="UA 752CZ"
                  maxLength={16}
                  autoCorrect="off"
                  aria-label="Plate number"
                  className={cx(INPUT, 'w-full')}
                />

                <div className="mt-4 mb-1.5 text-[11px] text-ink-500">Color</div>
                <button
                  onClick={() => setOpenColors(colorsOpen ? null : i)}
                  className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[#E6E3F3] bg-white px-4 py-3.5 text-left"
                  aria-label="Color"
                >
                  <span className={cx('text-[14px] font-medium', car.color ? 'text-ink-900' : 'text-ink-400')}>{car.color || 'Silver'}</span>
                  {colorsOpen ? <ChevronUp className="size-3 text-ink-500" strokeWidth={3} /> : <ChevronDown className="size-3 text-ink-500" strokeWidth={3} />}
                </button>
                {colorsOpen && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {COLORS.map((c) => (
                      <Chip
                        key={c}
                        on={car.color === c}
                        onClick={() => {
                          updateCar(i, { color: c });
                          setOpenColors(null);
                        }}
                      >
                        {c}
                      </Chip>
                    ))}
                  </div>
                )}

                {walkIn && (
                  <>
                    <div className="mt-4 mb-1.5 text-[11px] text-ink-500">Client phone (optional)</div>
                    <input
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        setPhoneError('');
                      }}
                      placeholder="07XX XXX XXX"
                      inputMode="tel"
                      maxLength={16}
                      aria-label="Client phone number"
                      className={cx(INPUT, 'w-full', phoneError && 'border-error')}
                    />
                    <p className={cx('mt-1.5 text-[11px]', phoneError ? 'text-error-text' : 'text-ink-400')}>
                      {phoneError ||
                        (num(service?.client_points_awarded) > 0
                          ? `With a number the client earns ${service.client_points_awarded} points and gets an SMS receipt. Leave it empty if they don't want that.`
                          : "With a number the client gets an SMS receipt. Leave it empty if they don't want that.")}
                    </p>
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Wide screens only: the summary card, filling in as the form does. */}
        <aside className="hidden lg:block">
          <div className="sticky top-8">
            <p className="mb-2 text-[11px] text-ink-400">Your booking</p>
            {summary}
          </div>
        </aside>
      </div>
      <Footer>
        <SweepButton onClick={toConfirm} disabled={!canContinue}>
          Continue
        </SweepButton>
      </Footer>
    </div>
  );
}

/**
 * The app's screens are white from edge to edge: on a phone this fills the page
 * under the menu bar; on wide screens it becomes a centred card.
 */
const SCREEN =
  '-mx-4 -my-8 flex min-h-[calc(100dvh-4rem)] flex-col bg-white md:-mx-8 lg:mx-auto lg:my-0 lg:min-h-0 lg:overflow-hidden lg:rounded-[28px] lg:shadow-card';
const INPUT =
  'rounded-xl border border-[#E6E3F3] bg-white px-4 py-[13px] text-[14px] font-medium text-ink-900 outline-none placeholder:text-ink-400 focus:border-violet-400';
const DROP_LABEL = 'mb-[7px] text-[10px] font-extrabold tracking-[0.12em] text-ink-500';

function Header({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="flex items-center justify-between px-4 pt-2 pb-3 lg:px-6 lg:pt-4">
      <button onClick={onBack} className="flex size-[34px] cursor-pointer items-center justify-center" aria-label="Back">
        <ChevronLeft className="size-[19px] text-ink-900" strokeWidth={2.5} />
      </button>
      <h1 className="text-[16px] font-bold tracking-tight text-ink-900">{title}</h1>
      <span className="size-[34px]" />
    </div>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  return <div className="sticky bottom-0 bg-white px-4 pt-3 pb-4 lg:static lg:px-8 lg:pb-8">{children}</div>;
}

function SweepButton({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="h-12 w-full cursor-pointer rounded-xl px-5 text-[16px] font-bold text-white shadow-btn transition hover:brightness-110 disabled:cursor-default disabled:opacity-50 disabled:shadow-none disabled:hover:brightness-100"
      style={{ backgroundImage: SWEEP }}
    >
      {children}
    </button>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cx(
        'cursor-pointer rounded-full border px-3.5 py-2 text-[12px] font-bold',
        on ? 'border-violet-500 bg-violet-500 text-white' : 'border-[#E6E3F3] bg-white text-ink-500',
      )}
    >
      {children}
    </button>
  );
}

function SummaryCard({
  cars, described, paidIndex, branchName, payWithPoints, pointsPlan, pointsEarned, clientPhone,
}: {
  cars: CarDraft[];
  described: { vehicleClass: any; service: any; price: number }[];
  paidIndex: number;
  branchName: string;
  payWithPoints: boolean;
  pointsPlan: { used: number; value: number; due: number } | null;
  pointsEarned: number;
  /** Walk-in only: the client's number as shown, or "Not given". */
  clientPhone?: string;
}) {
  const pair = cars.length === 2;
  const car = cars[0];
  const { vehicleClass, service } = described[0];
  const pointsRow = (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] text-white/60">Points earned</span>
      <span className="flex items-center gap-[7px]">
        <span className="flex size-[18px] items-center justify-center rounded-full bg-white">
          <Star className="size-2.5 fill-[#AC00FF] text-[#AC00FF]" />
        </span>
        <span className="text-[14px] font-extrabold text-white">
          {pointsEarned.toLocaleString('en-US')} {pointsEarned === 1 ? 'Point' : 'Points'}
        </span>
      </span>
    </div>
  );
  return (
    <div>
      <div className="relative z-[2] -mb-7 flex justify-center">
        {(pair ? described : described.slice(0, 1)).map((d, i) => {
          const a = artFor(d.service?.name || d.vehicleClass?.name || '');
          return (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={a.src} alt="" className={cx('h-[72px] w-24 object-contain', a.flip && '-scale-x-100', i === 1 && '-ml-9')} />
          );
        })}
      </div>
      <div className="rounded-[22px] px-4 pt-11 pb-6 shadow-[0_12px_26px_rgba(18,22,40,0.14)]" style={{ backgroundImage: ACTION }}>
        {pair ? (
          <>
            <div className="text-center text-[28px] font-black tracking-tight text-white">2 cars, 1 price</div>
            <div className="mt-0.5 text-center text-[12px] text-white/65">Wash 2 cars offer · {branchName}</div>
            <div className="mt-6 flex flex-col gap-4">
              {cars.map((c, i) => {
                const d = described[i];
                const free = i !== paidIndex;
                const details = [c.plate, c.color].filter(Boolean).join(' · ');
                return (
                  <div key={i} className="flex flex-col gap-[3px]">
                    <span className="text-[11px] text-white/60">
                      Car {i + 1}
                      {details ? ` · ${details}` : ''}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-[14px] font-extrabold text-white">
                        {d.service ? `${d.service.name} · ${d.vehicleClass?.name}` : 'Choose a service'}
                      </span>
                      {d.service &&
                        (free ? (
                          <span className="rounded-full bg-[#FF721D] px-2.5 py-[3px] text-[11px] font-extrabold text-white">Free</span>
                        ) : (
                          <span className="text-[14px] font-extrabold text-white">UGX {ugxN(d.price)}</span>
                        ))}
                    </span>
                    {free && d.service ? <span className="text-[11px] text-white/60">UGX {ugxN(d.price)} — free with the offer</span> : null}
                  </div>
                );
              })}
              <div className="h-px bg-white/25" />
              <SumRow label="You pay" value={`UGX ${ugxN(described[paidIndex].price)}`} />
              {pointsRow}
            </div>
          </>
        ) : (
          <>
            <div className="text-center text-[28px] font-black tracking-tight text-white">{service?.name || 'Wash'}</div>
            <div className="mt-0.5 text-center text-[12px] text-white/65">
              {vehicleClass?.name || 'Vehicle'} · {branchName}
            </div>
            <div className="mt-6 flex flex-col gap-4">
              <SumRow label="Car plate" value={car.plate || 'Not given'} />
              <SumRow label="Color" value={car.color || 'Not given'} />
              {clientPhone !== undefined && <SumRow label="Client phone" value={clientPhone} />}
              {payWithPoints ? (
                <div className="mt-1 flex items-center gap-[7px]">
                  <Award className="size-[13px] text-white" />
                  <span className="text-[12px] font-extrabold text-white">
                    {!pointsPlan
                      ? 'Paying with points — checking your balance…'
                      : pointsPlan.due === 0
                        ? `Your ${pointsPlan.used.toLocaleString('en-US')} points cover this wash`
                        : `${pointsPlan.used.toLocaleString('en-US')} points (UGX ${ugxN(pointsPlan.value)}) — you pay UGX ${ugxN(pointsPlan.due)}`}
                  </span>
                </div>
              ) : (
                <SumRow label={service?.name || 'Service'} value={`UGX ${ugxN(service?.price_ugx)}`} />
              )}
              {pointsRow}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function SumRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] text-white/60">{label}</span>
      <span className="truncate text-[14px] font-extrabold text-white">{value}</span>
    </div>
  );
}

/** The app's scan screen: black, the white title pill, the camera inside white corner marks. */
function ScanStep({ orgId, onBack, onPicked, onManual }: { orgId: string; onBack: () => void; onPicked: (b: Branch) => void; onManual: () => void }) {
  const [busy, setBusy] = useState(false);
  const [scanKey, setScanKey] = useState(0); // remounting restarts the camera after a bad code

  const resolve = async (text: string) => {
    setBusy(true);
    try {
      const { code, orgId: qrOrg } = parseBranchQr(text);
      onPicked(await api.resolveBranchCode(code, qrOrg || orgId));
    } catch (e: any) {
      toast(`Code not recognised. ${e?.message || 'Ask staff for the branch code.'}`, 'error');
      setScanKey((k) => k + 1);
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-black lg:static lg:z-auto lg:mx-auto lg:min-h-[720px] lg:max-w-[440px] lg:overflow-hidden lg:rounded-[28px]">
      <div className="flex items-center justify-between px-4 pt-2 pb-2">
        <button onClick={onBack} className="flex size-[38px] cursor-pointer items-center justify-center" aria-label="Back">
          <ChevronLeft className="size-[19px] text-white" strokeWidth={2.5} />
        </button>
        <span className="size-[38px]" />
      </div>
      <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 pb-6">
        <div className="mb-6 rounded-full bg-white px-4 py-[9px] text-[12px] font-extrabold tracking-tight text-ink-900">Scan QR Code</div>
        <div className="relative w-full">
          <QrScannerView key={scanKey} square busy={busy} onResult={resolve} />
          {[
            '-top-2.5 -left-2.5 border-t-2 border-l-2',
            '-top-2.5 -right-2.5 border-t-2 border-r-2',
            '-bottom-2.5 -left-2.5 border-b-2 border-l-2',
            '-bottom-2.5 -right-2.5 border-b-2 border-r-2',
          ].map((c) => (
            <span key={c} className={cx('pointer-events-none absolute size-[18px] border-white', c)} />
          ))}
        </div>
        <p className="mt-4 text-center text-[12px] leading-[19px] text-white/65">Point your camera at the QR code on the wall at this branch.</p>
      </div>
      <div className="space-y-2 px-6 pt-3 pb-4">
        <p className="text-center text-[11px] text-white/50">QR code not working?</p>
        <SweepButton onClick={onManual}>Enter ID manually</SweepButton>
      </div>
    </div>
  );
}

/** "Choose a branch" — the app's branch picker sheet (from the branch line on the home page). */
function BranchPicker({ orgId, onClose, onPicked }: { orgId: string; onClose: () => void; onPicked: (b: Branch) => void }) {
  const [geo, setGeo] = useState<{ lat: number; lng: number } | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setGeo({ lat: +pos.coords.latitude.toFixed(5), lng: +pos.coords.longitude.toFixed(5) }),
      () => setNote('Location is off, so every branch is listed.'),
      { timeout: 10000 },
    );
  }, []);
  const nearby = useApi(['client', 'nearby', orgId, geo?.lat, geo?.lng], () => api.nearbyBranches(orgId, geo?.lat, geo?.lng), {
    enabled: !!orgId,
  });
  const branches = (nearby.data || []) as Branch[];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-center">
      <button className="absolute inset-0 cursor-default bg-[rgba(11,14,28,0.55)]" onClick={onClose} aria-label="Close" />
      <div className="relative max-h-[80dvh] w-full overflow-y-auto rounded-t-[22px] bg-white px-4 pt-2 pb-6 lg:max-w-[460px] lg:rounded-[22px]">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#E6E3F3]" />
        <div className="mb-3">
          <div className="text-[18px] font-extrabold tracking-tight text-ink-900">Choose a branch</div>
          <p className="mt-0.5 text-[12px] text-ink-400">The same list a wall-QR scan leads to — pick whichever branch you are at.</p>
        </div>
        {note && (
          <p className="mb-3 flex items-center gap-1.5 text-[11px] text-ink-400">
            <MapPin className="size-3" /> {note}
          </p>
        )}
        {nearby.isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : branches.length === 0 ? (
          <div className="flex flex-col items-center gap-1.5 py-6 text-center">
            <MapIcon className="size-5 text-ink-400" />
            <div className="text-[14px] font-extrabold text-ink-900">No branches nearby</div>
            <p className="text-[12px] text-ink-400">Nothing within range right now. You can still scan the QR code on the wall at any branch.</p>
            <button onClick={onClose} className="mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-violet-500 px-4 py-2 text-[12px] font-bold text-white">
              <QrCode className="size-3" /> Scan the wall QR instead
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {branches.map((b) => {
              const km = typeof b.distance_km === 'number' ? b.distance_km : null;
              return (
                <button
                  key={b.id}
                  onClick={() => onPicked(b)}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-xl bg-white p-3 text-left ring-1 ring-[#E6E3F3] hover:bg-violet-50"
                >
                  <span className="flex size-[34px] items-center justify-center rounded-lg bg-violet-50">
                    <MapPin className="size-[13px] text-violet-500" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-bold text-ink-900">{b.name}</span>
                    {b.address && <span className="block truncate text-[11px] text-ink-400">{b.address}</span>}
                  </span>
                  <span className={cx('text-[12px] font-bold', km != null ? 'text-violet-500' : 'text-ink-400')}>
                    {km != null ? (km < 1 ? `${Math.round(km * 1000)} m away` : `${km} km away`) : b.code}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
