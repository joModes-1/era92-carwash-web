'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, QrCode, Store } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/query';
import { BranchSelect } from '@/components/filters';
import { Logo } from '@/components/shell/AppShell';
import { Button, Card, EmptyState, ErrorState, PageHeader, Skeleton } from '@/components/ui';
import { branchQrValue } from '@/features/platform/branchQr';

type Branch = { id: string; name: string; code: string };

/** Print only the poster: everything else on the page is hidden for print. */
const PRINT_CSS = `
@media print {
  @page { margin: 12mm; }
  html, body { background: var(--color-card) !important; }
  body * { visibility: hidden !important; }
  #qr-poster, #qr-poster * { visibility: visible !important; }
  #qr-poster {
    position: fixed !important; left: 0; right: 0; top: 0; margin: 0 auto !important;
    max-width: 560px; box-shadow: none !important;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
}`;

/**
 * Branch QR: the poster for a branch's wall, the one code a customer scans to
 * book a wash there. The owner picks any branch; a manager or attendant gets
 * their own branch's.
 */
export default function BranchQrPage() {
  const { actor } = useAuth();
  const role = actor?.role;
  const isOrgAdmin = role === 'orgadmin';
  const isStaff = role === 'orgadmin' || role === 'manager' || role === 'worker';

  // Same cache key as useBranches() so BranchSelect shares it; staff never need the list.
  const branches = useApi<any[]>(['branches'], api.listBranches, { enabled: isOrgAdmin });
  const [picked, setPicked] = useState('');

  let branch: Branch | null = null;
  if (isOrgAdmin) {
    const active = ((branches.data || []) as any[]).filter((b) => b.status !== 'inactive');
    const b = active.find((x) => x.id === picked) || active[0];
    branch = b ? { id: b.id, name: b.name, code: b.code } : null;
  } else if (actor?.branch_id && actor.branch_code) {
    // Staff: their own branch, from their account (kept fresh by refreshActor).
    branch = { id: actor.branch_id, name: actor.branch_name || actor.branch_code, code: actor.branch_code };
  }
  const orgId = actor?.org_id || '';
  const value = branch && orgId ? branchQrValue(orgId, branch.code) : '';

  const qr = useApi<string>(
    ['branch-qr-image', value],
    () => QRCode.toDataURL(value, { width: 720, margin: 1, errorCorrectionLevel: 'M' }),
    { enabled: !!value },
  );

  if (!isStaff) {
    return (
      <div>
        <PageHeader title="Branch QR" />
        <Card>
          <EmptyState
            icon={<QrCode className="size-6" />}
            title="Branch QR codes are for staff"
            sub="Each branch's owner, manager and attendants can open and print its QR poster here."
          />
        </Card>
      </div>
    );
  }

  const loadingBranches = isOrgAdmin && branches.isLoading;

  return (
    <div>
      <style>{PRINT_CSS}</style>
      <PageHeader
        title="Branch QR"
        sub={branch ? `${branch.name} · customers scan this to book a wash` : 'Customers scan this to book a wash'}
        actions={
          <>
            {isOrgAdmin && (
              <BranchSelect value={branch?.id || ''} onChange={setPicked} allLabel={null} className="w-56" />
            )}
            {qr.data && branch && (
              <Button
                variant="secondary"
                icon={<Download className="size-4" />}
                onClick={() => {
                  const a = document.createElement('a');
                  a.href = qr.data!;
                  a.download = `branch-qr-${branch.code}.png`;
                  a.click();
                }}
              >
                Download image
              </Button>
            )}
            <Button icon={<Printer className="size-4" />} disabled={!qr.data} onClick={() => window.print()}>
              Print poster
            </Button>
          </>
        }
      />

      {loadingBranches ? (
        <Skeleton className="mx-auto h-[640px] max-w-[520px] rounded-[28px]" />
      ) : isOrgAdmin && branches.error ? (
        <Card>
          <ErrorState error={branches.error} onRetry={branches.refetch} />
        </Card>
      ) : !branch || !orgId ? (
        <Card>
          <EmptyState
            icon={<Store className="size-6" />}
            title={isOrgAdmin ? 'No branches yet' : 'No branch on your account'}
            sub={isOrgAdmin ? 'Add a branch in Branches and its QR appears here.' : 'Ask your admin to assign you to a branch.'}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,560px)_1fr]">
          <div id="qr-poster" className="flex flex-col items-center rounded-[28px] bg-card px-8 py-9 text-center shadow-card">
            <Logo className="h-8" />
            <h2 className="mt-5 text-[32px] font-extrabold leading-tight text-ink-900">Scan to wash</h2>
            <p className="mt-1.5 max-w-xs text-[14px] text-ink-600">
              Open the Era92 Carwash app, tap “Scan to wash” and point your camera here.
            </p>
            <div className="mt-6 rounded-3xl border-2 border-tint-primary bg-card p-4">
              {qr.data ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr.data} alt={`QR code for ${branch.name}`} className="size-[320px]" />
              ) : qr.error ? (
                <div className="flex size-[320px] items-center justify-center text-sm text-error-text">Could not draw the QR code.</div>
              ) : (
                <Skeleton className="size-[320px]" />
              )}
            </div>
            <div className="mt-6 inline-flex max-w-full items-center gap-2 rounded-full bg-soft px-5 py-2.5 text-soft-text">
              <span className="truncate text-[16px] font-bold">{branch.name}</span>
              <span className="size-1 rounded-full bg-current opacity-50" />
              <span className="text-[16px] font-extrabold tracking-wider">{branch.code}</span>
            </div>
            <p className="mt-3 text-[13px] text-ink-600">
              Camera not working? Enter code <b className="text-ink-900">{branch.code}</b> in the app.
            </p>
            <p className="mt-6 text-[11px] text-ink-500">Product of era92</p>
          </div>

          <Card className="p-6">
            <h3 className="text-[15px] font-bold text-ink-900">How customers use it</h3>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-[14px] text-ink-700">
              <li>Print the poster and put it up where customers wait.</li>
              <li>The customer opens the app, taps “Scan to wash” and scans it.</li>
              <li>The app opens booking at {branch.name} — they pick the car and service.</li>
            </ol>
            <p className="mt-4 text-[13px] text-ink-600">
              If a customer&apos;s camera won&apos;t scan, show them this screen or give them the branch code{' '}
              <b className="text-ink-900">{branch.code}</b>.
            </p>
            <div className="mt-5 rounded-xl bg-ink-25 p-3">
              <div className="text-[12px] font-semibold text-ink-500">The QR opens this link</div>
              <div className="mt-1 break-all font-mono text-[12px] text-ink-700">{value}</div>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
