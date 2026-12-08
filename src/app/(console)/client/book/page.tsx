'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { Suspense, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Check, Gift, LocateFixed, MapPin, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/query';
import { count, num, ugx } from '@/lib/format';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Loading,
  Notice,
  PageHeader,
  Skeleton,
  Toggle,
  cx,
  toast,
} from '@/components/ui';
import { ArtImage } from '@/features/client/art';
import { QrScannerView } from '@/components/QrScanner';
import { parseBranchQr } from '@/features/platform/branchQr';

const COLORS = ['White', 'Silver', 'Grey', 'Black', 'Blue', 'Red', 'Green', 'Gold', 'Brown', 'Other'];

type CarDraft = { vcId: string; svcId: string; plate: string; color: string };
const emptyCar = (): CarDraft => ({ vcId: '', svcId: '', plate: '', color: '' });
interface Branch {
  id: string;
  name: string;
  code?: string;
  address?: string | null;
  distance_km?: number | null;
}

export default function BookPage() {
  return (
    <Suspense fallback={<Loading />}>
      <BookFlow />
    </Suspense>
  );
}

/**
 * Booking, the way the phone app does it (BookWashScreen):
 *   1. the branch is chosen BEFORE the form (the phone scans the wall QR or types the code; here, the same code or
 *      a list), so the form itself never asks for a branch;
 *   2. "Enter car details": car type, wash, plate, colour, then Continue;
 *   3. "Confirm & book": the summary card, then Book.
 * No payment choice is made at booking: the customer pays after the wash, when the attendant marks it done, and
 * the payment prompt on the home page asks how. (Sending a payment method here used to hide that prompt.)
 */
function BookFlow() {
  const { actor } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const orgId = actor?.org_id || '';
  const wantPromo = params.get('promo') === '1';
  const wantPoints = params.get('points') === '1'; // from "Redeem points", as on the phone
  const presetVc = params.get('vc') || '';
  const presetSvc = params.get('service') || '';

  const [branch, setBranch] = useState<Branch | null>(null);
  const [step, setStep] = useState<'details' | 'confirm'>('details');

  // ── Prices, points, offer ──
  const prices = useApi(['client', 'prices', branch?.id], () => api.clientPricesForBranch(branch!.id), { enabled: !!branch });
  const points = useApi(['client', 'points'], api.clientPoints);
  const promo = useApi(['client', 'promo'], api.clientPromo);
  const promoAvailable = !!promo.data?.available;

  const [promoOn, setPromoOn] = useState(wantPromo);
  const usePromo = promoOn && promoAvailable;
  const [cars, setCars] = useState<CarDraft[]>([emptyCar(), emptyCar()]);
  const shown = usePromo ? cars : cars.slice(0, 1);
  const updateCar = (i: number, patch: Partial<CarDraft>) => setCars((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  const vcs = useMemo(
    () => ((prices.data?.vehicle_classes || []) as any[]).filter((v) => (v.services || []).some((s: any) => s.has_price)),
    [prices.data],
  );

  /** A car's effective choices: what was picked, else the home-page tile, else the first car type. */
  const presetVcRow = vcs.find((v) => v.id === presetVc);
  const describe = (car: CarDraft, i: number) => {
    const vc = vcs.find((v) => v.id === car.vcId) || (i === 0 && !car.vcId ? presetVcRow : undefined) || vcs[0];
    const services = ((vc?.services || []) as any[]).filter((s) => s.has_price);
    const service =
      services.find((s) => s.id === car.svcId) ||
      (i === 0 && !car.svcId && presetVcRow && vc === presetVcRow ? services.find((s) => s.id === presetSvc) : undefined);
    return { vc, services, service, price: num(service?.price_ugx) };
  };
  const described = shown.map(describe);
  const paidIndex = shown.length === 2 && described[1].price > described[0].price ? 1 : 0;
  const paid = described[paidIndex];

  // ── Points (only when the customer came from "Redeem points") ──
  const pts = points.data;
  const balance = num(pts?.balance);
  const pv = num(pts?.point_value_ugx);
  const canUsePoints = !usePromo && pts?.enabled !== false && balance > 0 && pv > 0;
  const usePoints = wantPoints && canUsePoints;
  // The server's arithmetic: only the points the price needs are spent.
  const pointsPlan = (() => {
    if (!usePoints || paid.price <= 0) return null;
    const used = Math.min(balance, Math.ceil(paid.price / pv));
    const value = Math.min(paid.price, used * pv);
    return { used, value, due: paid.price - value };
  })();
  const due = pointsPlan ? pointsPlan.due : paid.price;
  const pointsEarned =
    pts?.enabled === false || (pointsPlan && pointsPlan.due === 0) ? 0 : num(paid.service?.client_points_awarded);

  const missing = described.some((d) => !d.vc || !d.service)
    ? usePromo
      ? 'Choose a wash for both cars'
      : 'Choose a wash'
    : '';

  const [submitting, setSubmitting] = useState(false);
  const submit = async () => {
    if (missing || !branch) return;
    setSubmitting(true);
    const carBody = (i: number) => ({
      vehicle_class_id: described[i].vc.id,
      service_id: described[i].service.id,
      plate: shown[i].plate.trim() || undefined,
      vehicle_color: shown[i].color || undefined,
    });
    try {
      if (usePromo) {
        const r = await api.clientBookPromo({ branch_id: branch.id, cars: [carBody(0), carBody(1)] });
        toast(`Both cars booked — jobs ${(r?.washes || []).map((w: any) => w.job_no).join(' and ')}`);
      } else {
        const r = await api.clientBookWash({ branch_id: branch.id, ...carBody(0), use_points: usePoints || undefined });
        toast(`Booked — job ${r?.job_no}. We'll start the moment a worker is free.`);
      }
      router.push('/client/');
    } catch (e: any) {
      const code = String(e?.code || '');
      toast(
        /PROMO_CONFLICT/.test(code)
          ? 'You have already used the 2-for-1 offer. You can still book your cars one at a time.'
          : /NO_POINTS|POINTS_DISABLED|POINTS_NOT_SPENDABLE/.test(code)
            ? e.message || 'Your points cannot be used right now. Book without points.'
            : e?.message || 'Could not book this wash.',
        'error',
      );
      setSubmitting(false);
    }
  };

  // ── 1 · Branch first, on its own screen ──
  if (!branch) {
    return (
      <BranchStep
        orgId={orgId}
        onPicked={(b) => {
          setBranch(b);
          setStep('details');
        }}
      />
    );
  }

  // ── 3 · Confirm & book ──
  if (step === 'confirm') {
    return (
      <div className="mx-auto w-full max-w-[520px]">
        <BackLink onClick={() => setStep('details')}>Back to car details</BackLink>
        <PageHeader title="Confirm & book" sub="You pay after the wash. Nothing is charged when you book." />

        <div className="bg-grad-action overflow-hidden rounded-[22px] p-6 text-white shadow-card">
          <div className="flex justify-center">
            {described.map((d, i) => (
              <ArtImage key={i} name={d.service?.name || 'Full car wash'} className={cx('h-20 w-32', i > 0 && '-ml-10')} />
            ))}
          </div>
          <div className="mt-3 text-center text-[22px] font-bold leading-tight">
            {usePromo ? '2 cars, 1 price' : paid.service?.name || 'Your wash'}
          </div>
          <div className="text-center text-[13px] text-white/80">
            {usePromo ? `Wash 2 cars offer · ${branch.name}` : [paid.vc?.name, branch.name].filter(Boolean).join(' · ')}
          </div>

          <dl className="mt-5 space-y-3 text-[14px]">
            {usePromo ? (
              shown.map((c, i) => {
                const d = described[i];
                const free = i !== paidIndex;
                return (
                  <div key={i}>
                    <dt className="text-[12px] text-white/75">
                      Car {i + 1}
                      {[c.plate, c.color].filter(Boolean).length ? ` · ${[c.plate, c.color].filter(Boolean).join(' · ')}` : ''}
                    </dt>
                    <dd className="flex items-center justify-between gap-2 font-bold">
                      <span className="truncate">{d.service ? `${d.service.name} · ${d.vc?.name}` : 'Choose a wash'}</span>
                      {d.service && (free ? <span className="rounded-full bg-card px-2 py-0.5 text-[11px] text-violet-700">Free</span> : <span className="tnum">{ugx(d.price)}</span>)}
                    </dd>
                    {free && d.service && <div className="text-[12px] text-white/75">{ugx(d.price)} — free with the offer</div>}
                  </div>
                );
              })
            ) : (
              <>
                <SumRow label="Car plate" value={shown[0].plate || 'Not given'} />
                <SumRow label="Colour" value={shown[0].color || 'Not given'} />
                <SumRow label={paid.service?.name || 'Service'} value={paid.service ? ugx(paid.price) : '—'} />
                {pointsPlan && <SumRow label={`Points used (${count(pointsPlan.used)})`} value={`− ${ugx(pointsPlan.value)}`} />}
              </>
            )}
            <div className="h-px bg-white/25" />
            <SumRow label="You pay" value={paid.service ? ugx(due) : '—'} big />
            <SumRow label="Points you'll earn" value={`${count(pointsEarned)} points`} />
          </dl>
        </div>

        <div className="mt-5 flex gap-3">
          <Button variant="secondary" size="lg" onClick={() => setStep('details')} disabled={submitting}>
            Back
          </Button>
          <Button size="lg" className="flex-1" onClick={submit} loading={submitting} disabled={!!missing}>
            {usePromo ? 'Book both cars' : 'Book Service'}
          </Button>
        </div>
      </div>
    );
  }

  // ── 2 · Enter car details ──
  return (
    <div className="mx-auto w-full max-w-[800px]">
      <BackLink onClick={() => setBranch(null)}>Change branch</BackLink>
      <PageHeader title={usePromo ? 'Enter both cars' : 'Enter car details'} sub={branch.name} />

      <Card className="p-6">
        {promoAvailable && (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-[13px] font-semibold text-ink-700">
              <Gift className="size-4 text-tint-warning-fg" /> 2 cars for the price of 1
              <Toggle checked={usePromo} onChange={setPromoOn} label="Use the 2-for-1 offer" />
            </label>
          </div>
        )}
        {usePromo && (
          <div className="mt-2">
            <Notice tone="warning">Add both cars — the dearer wash is charged and the other one is free. Points don&apos;t combine with the offer.</Notice>
          </div>
        )}
        {prices.isLoading ? (
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-36 rounded-2xl" />
            ))}
          </div>
        ) : prices.error ? (
          <ErrorState error={prices.error} onRetry={prices.refetch} />
        ) : !vcs.length ? (
          <EmptyState title="No prices at this branch yet" sub="Try another branch, or ask at the bay." />
        ) : (
          shown.map((car, i) => {
            const d = described[i];
            return (
              <div key={i} className={cx('mt-5', i > 0 && 'border-t border-line pt-6')}>
                {shown.length > 1 && <div className="mb-3 text-[15px] font-bold text-ink-900">Car {i + 1}</div>}
                <div className="mb-1.5 text-[13px] font-semibold text-ink-700">Car type</div>
                <div className="flex flex-wrap gap-2">
                  {vcs.map((v) => (
                    <ChoiceChip key={v.id} on={d.vc?.id === v.id} onClick={() => updateCar(i, { vcId: v.id, svcId: '' })}>
                      {v.name}
                    </ChoiceChip>
                  ))}
                </div>

                <div className="mt-4 mb-1.5 text-[13px] font-semibold text-ink-700">Wash</div>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
                  {d.services.map((s: any) => {
                    const on = d.service?.id === s.id;
                    return (
                      <button
                        key={s.id}
                        onClick={() => updateCar(i, { vcId: d.vc.id, svcId: s.id })}
                        aria-pressed={on}
                        className={cx(
                          'relative flex cursor-pointer flex-col rounded-2xl p-3 text-left transition',
                          on ? 'bg-soft ring-2 ring-violet-500' : 'bg-ink-25 ring-1 ring-line-soft hover:bg-soft',
                        )}
                      >
                        {on && (
                          <span className="absolute right-2.5 top-2.5 flex size-5 items-center justify-center rounded-full bg-violet-500 text-white">
                            <Check className="size-3" strokeWidth={3} />
                          </span>
                        )}
                        <ArtImage name={s.name} className="h-16 w-full" />
                        <div className="mt-2 text-[14px] font-bold text-ink-900">{s.name}</div>
                        <div className="tnum text-[13px] font-semibold text-soft-text">{ugx(s.price_ugx)}</div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
                  <Field label="Plate number" hint="Optional — helps the attendant find your car">
                    <Input value={car.plate} onChange={(e) => updateCar(i, { plate: e.target.value.toUpperCase() })} placeholder="UA 752CZ" maxLength={16} />
                  </Field>
                  <div>
                    <div className="mb-1.5 text-[13px] font-semibold text-ink-700">Colour</div>
                    <div className="flex flex-wrap gap-1.5">
                      {COLORS.map((c) => (
                        <ChoiceChip key={c} small on={car.color === c} onClick={() => updateCar(i, { color: car.color === c ? '' : c })}>
                          {c}
                        </ChoiceChip>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </Card>

      <div className="mt-5 flex justify-end">
        <Button size="lg" className="w-full sm:w-64" onClick={() => setStep('confirm')} disabled={!!missing || !vcs.length}>
          {missing || 'Continue'}
        </Button>
      </div>
    </div>
  );
}

/**
 * The branch comes first and on its own, like the phone's scan screen: the camera is the main thing and opens
 * straight away. Typing the code (and picking from the list) are only the backup for when the camera does not work.
 */
function BranchStep({ orgId, onPicked }: { orgId: string; onPicked: (b: Branch) => void }) {
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const [resolving, setResolving] = useState(false);
  const [cameraDown, setCameraDown] = useState(false);
  const [scanKey, setScanKey] = useState(0); // remounting the scanner restarts the camera after a bad scan
  const [showList, setShowList] = useState(false);
  const [geo, setGeo] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const nearby = useApi(['client', 'nearby', orgId, geo?.lat, geo?.lng], () => api.nearbyBranches(orgId, geo?.lat, geo?.lng), {
    enabled: !!orgId && showList,
  });

  /** A scanned QR names its organisation as well as the branch; a typed or older code uses the customer's own. */
  const lookUp = async (text: string, fromCamera: boolean) => {
    setResolving(true);
    setCodeError('');
    try {
      const { code: c, orgId: qrOrg } = parseBranchQr(text);
      onPicked(await api.resolveBranchCode(c, qrOrg || orgId));
    } catch (e: any) {
      setCodeError(e?.message || 'That code was not recognised. Ask staff for the branch code.');
      if (fromCamera) setScanKey((k) => k + 1); // keep scanning
    }
    setResolving(false);
  };
  const findCode = () => {
    if (code.trim()) lookUp(code.trim(), false);
  };

  const locate = () => {
    if (!('geolocation' in navigator)) {
      toast('This browser cannot share your location.', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeo({ lat: +pos.coords.latitude.toFixed(5), lng: +pos.coords.longitude.toFixed(5) });
        setLocating(false);
      },
      () => {
        toast('Location is off — pick your branch from the list or type its code.', 'error');
        setLocating(false);
      },
      { timeout: 10000 },
    );
  };

  const branches = (nearby.data || []) as Branch[];
  return (
    <div className="mx-auto w-full max-w-[560px]">
      <PageHeader title="Scan to wash" sub="Point your camera at the QR poster at the bay." />

      {/* The camera: the main way in. */}
      <QrScannerView
        key={scanKey}
        busy={resolving}
        onResult={(text) => lookUp(text, true)}
        onUnavailable={() => setCameraDown(true)}
      />
      {codeError && !cameraDown && <p className="mt-3 text-center text-[13px] font-medium text-error-text">{codeError}</p>}

      {/* The backup: type the code. Made the main option when the camera cannot start. */}
      <Card className={cx('mt-5 p-5', cameraDown && 'ring-2 ring-violet-300')}>
        <Field
          label={cameraDown ? 'The camera is not working: type the branch code' : 'Or type the branch code'}
          hint="It's on the QR poster at the bay, e.g. NTD"
          error={codeError}
        >
          <div className="flex gap-2">
            <Input
              large
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && findCode()}
              placeholder="NTD"
              maxLength={12}
              autoFocus={cameraDown}
            />
            <Button size="lg" onClick={findCode} loading={resolving} disabled={!code.trim()} icon={<Search className="size-4" />}>
              Find
            </Button>
          </div>
        </Field>
      </Card>

      <div className="mt-3">
        {!showList ? (
          <button
            onClick={() => setShowList(true)}
            className="w-full cursor-pointer py-2 text-center text-[14px] font-semibold text-violet-700 hover:underline"
          >
            Or choose from the list of branches
          </button>
        ) : (
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="text-[14px] font-bold text-ink-900">{geo ? 'Branches near you' : 'All branches'}</div>
              {!geo && (
                <Button variant="secondary" size="sm" onClick={locate} loading={locating} icon={<LocateFixed className="size-4" />}>
                  Use my location
                </Button>
              )}
            </div>
            {nearby.isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 rounded-xl" />
                ))}
              </div>
            ) : nearby.error ? (
              <ErrorState error={nearby.error} onRetry={nearby.refetch} />
            ) : branches.length === 0 ? (
              <p className="text-[14px] text-ink-600">
                {geo ? 'No branch within 25 km of you. Type the branch code instead.' : 'No branches are taking bookings right now.'}
              </p>
            ) : (
              <div className="space-y-2">
                {branches.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => onPicked(b)}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-xl bg-ink-25 p-3 text-left ring-1 ring-line-soft transition hover:bg-soft"
                  >
                    <span className="flex size-9 items-center justify-center rounded-lg bg-soft text-soft-text">
                      <MapPin className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-bold text-ink-900">{b.name}</span>
                      <span className="block truncate text-[12px] text-ink-600">
                        {[b.code && `Code ${b.code}`, b.address].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    {b.distance_km != null && <span className="tnum text-[12px] font-semibold text-ink-600">{b.distance_km.toFixed(1)} km</span>}
                  </button>
                ))}
              </div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}

function BackLink({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="mb-3 inline-flex cursor-pointer items-center gap-2 text-[14px] font-semibold text-ink-600 hover:text-ink-900">
      <ArrowLeft className="size-4" /> {children}
    </button>
  );
}

function ChoiceChip({ on, onClick, children, small }: { on: boolean; onClick: () => void; children: React.ReactNode; small?: boolean }) {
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

function SumRow({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-white/80">{label}</dt>
      <dd className={cx('tnum text-right font-bold', big && 'text-[20px]')}>{value}</dd>
    </div>
  );
}
