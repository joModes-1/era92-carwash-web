'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, CalendarClock, Gift, Star } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/query';
import { count, dateTime, num, ugx, washStatusLabel, washStatusTone } from '@/lib/format';
import { Button, Card, CardHeader, Chip, DataTable, EmptyState, ErrorState, PageHeader, Segmented, Skeleton, toast } from '@/components/ui';
import { ArtImage } from '@/features/client/art';
import { ActiveWashCard } from '@/features/client/ActiveWashCard';
import { PayDialog, readyToPay } from '@/features/client/PayDialog';
import { ReceiptPanel } from '@/features/client/ReceiptPanel';

function greeting() {
  const h = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Africa/Kampala' }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** The client's home: cars on the go, points, the offer, prices and recent washes. */
export default function ClientHome() {
  const { actor } = useAuth();
  const router = useRouter();
  const active = useApi(['client', 'active'], api.clientActiveList, { poll: 8000 });
  const history = useApi(['client', 'history'], api.clientHistory);
  const points = useApi(['client', 'points'], api.clientPoints);
  const promo = useApi(['client', 'promo'], api.clientPromo);
  const prices = useApi(['client', 'prices'], api.clientPrices);

  const activeList = useMemo(() => ((active.data || []) as any[]), [active.data]);
  const [payId, setPayId] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [receipt, setReceipt] = useState<any>(null);

  // The payment prompt opens by itself once per car that is washed and owes
  // money with no method chosen — the way the phone app's sheet pops up.
  const autoPrompt = activeList.find((w) => readyToPay(w) && !w.declared_payment_method && !dismissed.includes(w.id));
  const payWash = (payId ? activeList.find((w) => w.id === payId) : null) || autoPrompt || null;
  const closePay = () => {
    if (payWash) setDismissed((d) => [...d, payWash.id]);
    setPayId(null);
  };

  // A car that leaves the active list has been paid (or closed): say so and
  // refresh history and points.
  const prev = useRef<Map<string, any> | null>(null);
  const refetchHistory = history.refetch;
  const refetchPoints = points.refetch;
  useEffect(() => {
    if (!active.data) return;
    const now = new Map(activeList.map((w) => [w.id, w]));
    if (prev.current) {
      const gone = [...prev.current.values()].filter((w) => !now.has(w.id));
      if (gone.length) {
        toast(gone.length > 1 ? 'Your cars are paid and done. Thank you!' : `${gone[0].job_no} is paid and done. Thank you!`);
        refetchHistory();
        refetchPoints();
      }
      const nowReady = activeList.filter((w) => w.status === 'ready' && prev.current!.get(w.id)?.status === 'in_progress');
      if (nowReady.length && !nowReady.some(readyToPay)) toast(nowReady.length > 1 ? 'Your cars are ready' : 'Your car is ready — collect it at the bay');
    }
    prev.current = now;
  }, [active.data, activeList, refetchHistory, refetchPoints]);

  const p = points.data;
  const firstName = (actor?.full_name || '').split(' ')[0] || 'there';
  const recent = ((history.data || []) as any[]).slice(0, 5);

  return (
    <div>
      <PageHeader
        title={`${greeting()}, ${firstName}`}
        sub={activeList.length ? `${activeList.length} ${activeList.length === 1 ? 'car' : 'cars'} on the go at ${actor?.org_name || 'the car wash'}` : actor?.org_name || 'Welcome back'}
        actions={
          <>
            <Link
              href="/client/points/"
              className="bg-grad-points inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-bold text-white shadow-btn"
            >
              <Star className="size-4 fill-current" />
              <span className="tnum">{count(p?.balance)} points</span>
            </Link>
            <Button icon={<CalendarClock className="size-4" />} onClick={() => router.push('/client/book/')}>
              Book a wash
            </Button>
          </>
        }
      />

      {/* Cars on the go */}
      <section className="space-y-4">
        {active.isLoading ? (
          <Skeleton className="h-[150px] rounded-[18px]" />
        ) : active.error ? (
          <Card>
            <ErrorState error={active.error} onRetry={active.refetch} />
          </Card>
        ) : activeList.length ? (
          activeList.map((w) => <ActiveWashCard key={w.id} wash={w} onPay={(x) => setPayId(x.id)} />)
        ) : (
          <div className="bg-grad-hero relative overflow-hidden rounded-[22px] p-7 text-white shadow-card">
            <div className="relative z-10 max-w-md">
              <div className="text-[13px] font-semibold text-white/75">No car on the go</div>
              <div className="mt-1 text-[24px] font-bold leading-tight">Book your next wash in under a minute</div>
              <p className="mt-2 text-[14px] text-white/80">
                Pick a branch, tell us about the car, and follow it here from booked to paid.
              </p>
              <button
                onClick={() => router.push('/client/book/')}
                className="mt-5 inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl bg-card px-5 text-sm font-bold text-violet-700 transition hover:brightness-95"
              >
                Book a wash <ArrowRight className="size-4" />
              </button>
            </div>
            <ArtImage name="Full car wash" className="absolute -right-4 bottom-0 hidden h-40 w-80 md:flex" />
          </div>
        )}
      </section>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <PriceList data={prices.data} loading={prices.isLoading} error={prices.error} onRetry={prices.refetch} />

          <Card>
            <CardHeader
              title="Recent washes"
              sub="Your last five visits"
              action={
                <Link href="/client/washes/" className="text-[13px] font-semibold text-violet-600 hover:underline">
                  All washes
                </Link>
              }
            />
            {history.isLoading ? (
              <div className="space-y-2 px-5 pb-5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-10" />
                ))}
              </div>
            ) : history.error ? (
              <ErrorState error={history.error} onRetry={history.refetch} />
            ) : (
              <DataTable
                rows={recent}
                rowKey={(r) => r.id}
                onRowClick={setReceipt}
                empty={<EmptyState title="No washes yet" sub="Book your first wash and it shows up here." />}
                columns={[
                  {
                    key: 'svc',
                    header: 'Wash',
                    render: (r) => (
                      <div className="flex items-center gap-3">
                        <ArtImage name={r.service_name} className="h-8 w-11 shrink-0" />
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{r.service_name}</div>
                          <div className="text-[12px] text-ink-500">{r.vehicle_class_name}</div>
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: 'st',
                    header: 'Status',
                    render: (r) => (
                      <Chip tone={washStatusTone(r.status)} dot>
                        {washStatusLabel(r.status)}
                      </Chip>
                    ),
                  },
                  { key: 'date', header: 'Date', render: (r) => <span className="text-ink-600">{dateTime(r.settled_at || r.started_at || r.requested_at)}</span> },
                  {
                    key: 'amt',
                    header: 'Amount',
                    align: 'right',
                    render: (r) => <b>{r.is_redemption ? 'Free' : ugx(r.amount_ugx ?? r.quoted_amount_ugx)}</b>,
                  },
                ]}
              />
            )}
          </Card>
        </div>

        <div className="space-y-6">
          {/* Points */}
          <Card className="overflow-hidden">
            <div className="bg-grad-points-wide p-6 text-white">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-white/85">
                <Star className="size-4 fill-current" /> Your points
              </div>
              {points.isLoading ? (
                <Skeleton className="mt-3 h-10 w-32 bg-white/30" />
              ) : (
                <>
                  <div className="tnum mt-2 text-[36px] font-bold leading-none">{count(p?.balance)}</div>
                  <div className="mt-1 text-[14px] text-white/85">
                    {num(p?.worth_ugx) > 0 ? `Worth ${ugx(p?.worth_ugx)} off a wash` : 'Earn points on every paid wash'}
                  </div>
                </>
              )}
            </div>
            <div className="flex items-center justify-between gap-3 px-6 py-4 text-[13px]">
              <span className="text-ink-600">
                {p?.enabled === false ? 'Points are paused by the car wash' : `${ugx(p?.point_value_ugx)} per point`}
              </span>
              <Link href="/client/points/" className="font-semibold text-violet-600 hover:underline">
                See history
              </Link>
            </div>
          </Card>

          {/* 2-for-1 offer */}
          {promo.data?.available && (
            <Card className="relative overflow-hidden p-6">
              <span className="flex size-10 items-center justify-center rounded-xl bg-tint-warning text-tint-warning-fg">
                <Gift className="size-5" />
              </span>
              <div className="mt-3 text-[17px] font-bold text-ink-900">Wash 2 cars for the price of 1</div>
              <p className="mt-1 text-[13px] text-ink-600">
                Book two cars together — the dearer wash is charged and the other is free. One time only.
              </p>
              <ArtImage name="Full car wash" className="mt-3 h-20 w-full" />
              <Button className="mt-4 w-full" onClick={() => router.push('/client/book/?promo=1')}>
                Book both cars
              </Button>
            </Card>
          )}
        </div>
      </div>

      <PayDialog wash={payWash} open={!!payWash} onClose={closePay} />
      <ReceiptPanel
        wash={receipt}
        onClose={() => setReceipt(null)}
        onPay={(w) => {
          setReceipt(null);
          setPayId(w.id);
        }}
      />
    </div>
  );
}

/** The client's price list as service tiles, one car type at a time. */
function PriceList({ data, loading, error, onRetry }: { data: any; loading: boolean; error: unknown; onRetry: () => void }) {
  const router = useRouter();
  const vcs = ((data?.vehicle_classes || []) as any[]).filter((v) => (v.services || []).some((s: any) => s.has_price));
  const [picked, setPicked] = useState('');
  const vcId = vcs.some((v) => v.id === picked) ? picked : vcs[0]?.id || '';
  const vc = vcs.find((v) => v.id === vcId);
  const services = ((vc?.services || []) as any[]).filter((s) => s.has_price);

  return (
    <Card>
      <CardHeader
        title="Prices"
        sub="Pick a wash to book it"
        action={
          vcs.length > 1 ? (
            <Segmented size="sm" value={vcId} onChange={setPicked} options={vcs.map((v) => ({ value: v.id, label: v.name }))} />
          ) : undefined
        }
      />
      <div className="px-5 pb-5">
        {loading ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-40 rounded-2xl" />
            ))}
          </div>
        ) : error ? (
          <ErrorState error={error} onRetry={onRetry} />
        ) : !services.length ? (
          <EmptyState title="No prices yet" sub="The car wash hasn't set prices for this car type." />
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {services.map((s) => (
              <button
                key={s.id}
                onClick={() => router.push(`/client/book/?vc=${vcId}&service=${s.id}`)}
                className="group flex cursor-pointer flex-col rounded-2xl bg-ink-25 p-4 text-left ring-1 ring-line-soft transition hover:-translate-y-0.5 hover:bg-soft hover:ring-violet-200"
              >
                <ArtImage name={s.name} className="h-20 w-full" />
                <div className="mt-3 text-[14px] font-bold text-ink-900">{s.name}</div>
                <div className="tnum text-[13px] font-semibold text-soft-text">{ugx(s.price_ugx)}</div>
                {num(s.client_points_awarded) > 0 && (
                  <div className="mt-1 text-[12px] text-ink-500">Earns {count(s.client_points_awarded)} points</div>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}
