/**
 * The API client for the desktop web app — a port of mobile/src/api/index.ts.
 * Same endpoints, same function names, same error handling; only storage
 * (localStorage instead of AsyncStorage) and base-URL lookup differ.
 *
 * Browser-only: everything in this app renders on the client.
 */

const PRODUCTION_API = 'https://carwashapi.villacode.site/api/v1';

function resolveApiBase(): string {
  const override = process.env.NEXT_PUBLIC_API_URL;
  if (override) return override.replace(/\/+$/, '');
  if (typeof window !== 'undefined' && /^(localhost|127\.|192\.168\.)/.test(window.location.hostname)) {
    return `http://${window.location.hostname}:3456/api/v1`;
  }
  return PRODUCTION_API;
}

export const API_BASE = resolveApiBase();

const KEYS = { access: 'access_token', refresh: 'refresh_token', actor: 'actor' } as const;

function store(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

let accessToken: string | null = null;
let refreshToken: string | null = null;

export function loadTokens() {
  const s = store();
  accessToken = s?.getItem(KEYS.access) ?? null;
  refreshToken = s?.getItem(KEYS.refresh) ?? null;
}

export function hasSession() {
  return !!(accessToken || refreshToken);
}

export function setTokens(access: string, refresh: string) {
  accessToken = access;
  refreshToken = refresh;
  const s = store();
  s?.setItem(KEYS.access, access);
  s?.setItem(KEYS.refresh, refresh);
}

export function clearTokens() {
  accessToken = null;
  refreshToken = null;
  const s = store();
  s?.removeItem(KEYS.access);
  s?.removeItem(KEYS.refresh);
  s?.removeItem(KEYS.actor);
}

export function getStoredActor(): Actor | null {
  try {
    const raw = store()?.getItem(KEYS.actor);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setStoredActor(actor: Actor) {
  store()?.setItem(KEYS.actor, JSON.stringify(actor));
}

export type Role = 'sysadmin' | 'orgadmin' | 'manager' | 'worker' | 'client';

export interface Actor {
  id?: string;
  type: 'platform' | 'staff' | 'client';
  role: Role;
  full_name?: string;
  phone?: string;
  phone_display?: string;
  org_id?: string | null;
  org_name?: string | null;
  branch_id?: string | null;
  branch_name?: string | null;
  branch_code?: string | null;
  [k: string]: any;
}

export type ApiError = Error & { code?: string; details?: any; status?: number };

let onSessionExpired: (() => void) | null = null;
export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

function isTokenExpiredError(message: string): boolean {
  const msg = message.toLowerCase();
  return (
    msg.includes('token has expired') ||
    msg.includes('token expired') ||
    msg.includes('invalid or expired') ||
    msg.includes('jwt expired') ||
    msg.includes('invalid access token') ||
    msg.includes('missing or invalid authorization')
  );
}

const REQUEST_TIMEOUT_MS = 20000;

let refreshInFlight: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  if (!refreshToken) return false;
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
      let data: any;
      try {
        const res = await fetch(`${API_BASE}/auth/platform/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: refreshToken }),
          signal: ctrl.signal,
        });
        data = await res.json();
      } catch {
        const err = new Error('No internet connection.') as ApiError;
        err.code = 'NETWORK_ERROR';
        throw err;
      } finally {
        clearTimeout(timer);
      }
      if (!data?.ok) return false;
      setTokens(data.data.access_token, data.data.refresh_token);
      return true;
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

function friendlyMessage(code: string | undefined, message: string | undefined, status: number): string {
  if (code === 'VALIDATION_ERROR' && (!message || /^request validation failed/i.test(message))) {
    return "Some of the details aren't right. Check them and try again.";
  }
  if (code === 'INTERNAL_ERROR' || status >= 500) {
    return message && code && code !== 'INTERNAL_ERROR' ? message : 'Something went wrong on our side. Try again in a moment.';
  }
  if (code === 'RATE_LIMITED' || status === 429) return message || 'Too many tries. Wait a few minutes and try again.';
  return message || 'Something went wrong. Try again.';
}

async function rawReq(method: string, path: string, body?: any, extraHeaders?: Record<string, string>): Promise<any> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(extraHeaders || {}) };
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    ctrl.abort();
  }, REQUEST_TIMEOUT_MS);

  let res: Response;
  let data: any;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    data = await res.json().catch((e) => {
      if (timedOut) throw e;
      return { ok: false, error: { code: 'BAD_RESPONSE', message: 'The server is having trouble. Try again in a moment.' } };
    });
  } catch {
    const err = new Error(
      timedOut ? 'This is taking too long. Check your connection and try again.' : 'No internet connection.',
    ) as ApiError;
    err.code = timedOut ? 'TIMEOUT' : 'NETWORK_ERROR';
    throw err;
  } finally {
    clearTimeout(timer);
  }

  if (!data.ok) {
    const err = new Error(friendlyMessage(data.error?.code, data.error?.message, res.status)) as ApiError;
    err.code = data.error?.code;
    err.details = data.error?.details;
    err.status = res.status;
    throw err;
  }
  return data.data;
}

async function req(method: string, path: string, body?: any, extraHeaders?: Record<string, string>): Promise<any> {
  try {
    return await rawReq(method, path, body, extraHeaders);
  } catch (e: any) {
    if (path !== '/auth/platform/refresh' && isTokenExpiredError(e?.message || '')) {
      const refreshed = await tryRefresh();
      if (refreshed) return rawReq(method, path, body, extraHeaders);
      clearTokens();
      onSessionExpired?.();
      throw new Error('Your session has expired. Please sign in again.');
    }
    throw e;
  }
}

function qs(params: Record<string, string | number | undefined | null>) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : '';
}

export const api = {
  // Auth
  phoneStart: (phone: string) => req('POST', '/auth/phone/start', { phone }),
  phoneVerify: (phone: string, code: string, full_name?: string) =>
    req('POST', '/auth/phone/verify', { phone, code, full_name }),
  logout: () => req('POST', '/auth/platform/logout', { refresh_token: refreshToken }).catch(() => {}),
  deleteClientAccount: () => req('POST', '/auth/client/delete-account', {}),

  // Me
  getMe: () => req('GET', '/me'),
  updateMe: (data: { full_name?: string; email?: string; phone?: string }) => req('PATCH', '/me', data),
  setDuty: (on_duty: boolean) => req('PUT', '/me/duty', { on_duty }),

  // Worker points
  myPoints: () => req('GET', '/worker-points/me'),
  leaderboard: (period: 'week' | 'month' | 'all' = 'week') => req('GET', `/worker-points/leaderboard?period=${period}`),

  // Staff
  listStaff: () => req('GET', '/staff'),
  createStaff: (data: {
    full_name: string;
    username: string;
    email?: string;
    phone: string;
    role: 'orgadmin' | 'manager' | 'worker';
    branch_id?: string;
  }) => req('POST', '/staff', data),
  updateStaff: (id: string, data: Record<string, any>) => req('PATCH', `/staff/${id}`, data),
  suspendStaff: (id: string) => req('POST', `/staff/${id}/suspend`),
  activateStaff: (id: string) => req('POST', `/staff/${id}/activate`),

  // Branches
  listBranches: () => req('GET', '/branches'),
  createBranch: (data: { name: string; code: string; address?: string; phone?: string; ready_alert_minutes?: number }) =>
    req('POST', '/branches', data),
  getBranch: (id: string) => req('GET', `/branches/${id}`),
  updateBranch: (
    id: string,
    data: { name?: string; address?: string; phone?: string; ready_alert_minutes?: number; worker_commission_pct?: number },
  ) => req('PATCH', `/branches/${id}`, data),

  // Catalogue
  listVehicleClasses: (branchId?: string) => req('GET', `/vehicle-classes${qs({ branch_id: branchId })}`),
  createVehicleClass: (data: { name: string; sort_order?: number; branch_id?: string | null }) =>
    req('POST', '/vehicle-classes', data),
  updateVehicleClass: (id: string, data: { name?: string; sort_order?: number; active?: boolean }) =>
    req('PATCH', `/vehicle-classes/${id}`, data),
  listServices: (branchId?: string) => req('GET', `/services${qs({ branch_id: branchId })}`),
  createService: (data: { name: string; description?: string; is_default?: boolean; earns_point?: boolean; branch_id?: string | null }) =>
    req('POST', '/services', data),
  updateService: (id: string, data: { name?: string; description?: string; is_default?: boolean; earns_point?: boolean; active?: boolean }) =>
    req('PATCH', `/services/${id}`, data),

  // Prices
  getEffectivePrices: (branchId: string) => req('GET', `/prices/effective?branch_id=${branchId}`),
  getPriceMatrix: (branchId?: string) => req('GET', `/prices${qs({ branch_id: branchId })}`),
  setOrgPrice: (data: { service_id: string; vehicle_class_id: string; price_ugx: number }) => req('PUT', '/prices', data),
  setBranchPrice: (branchId: string, data: { service_id: string; vehicle_class_id: string; price_ugx: number }) =>
    req('PUT', `/prices/branch/${branchId}`, data),
  deleteBranchPrice: (branchId: string, priceId: string) => req('DELETE', `/prices/branch/${branchId}/${priceId}`),
  bulkSetPrices: (prices: Array<{ service_id: string; vehicle_class_id: string; branch_id?: string; price_ugx: number }>) =>
    req('POST', '/prices/bulk', { prices }),
  getPriceHistory: (serviceId?: string, vehicleClassId?: string) =>
    req('GET', `/prices/history${qs({ service_id: serviceId, vehicle_class_id: vehicleClassId })}`),

  // Points & loyalty settings
  getClientPointsSettings: () => req('GET', '/settings/client-points'),
  updateClientPointsSettings: (data: {
    enabled?: boolean;
    point_value_ugx?: number;
    services?: Array<{ id: string; earns_point: boolean; client_points_awarded: number }>;
  }) => req('PUT', '/settings/client-points', data),
  adjustClientPoints: (clientId: string, points: number, reason: string) =>
    req('POST', '/settings/client-points/adjust', { client_id: clientId, points, reason }),
  getWorkerPointsSettings: () => req('GET', '/settings/worker-points'),
  updateWorkerPointsSettings: (data: {
    enabled?: boolean;
    point_value_ugx?: number;
    services?: Array<{ id: string; worker_points_awarded: number }>;
  }) => req('PUT', '/settings/worker-points', data),
  getDispatchSettings: () => req('GET', '/settings/dispatch'),
  updateDispatchSettings: (data: Record<string, any>) => req('PUT', '/settings/dispatch', data),
  getLoyaltyConfig: () => req('GET', '/loyalty-config'),
  updateLoyaltyConfig: (data: { washes_required: number; min_amount_ugx: number; credit_expiry_days?: number | null }) =>
    req('PUT', '/loyalty-config', data),

  // Clients directory
  searchClients: (q?: string, limit = 25, offset = 0) => req('GET', `/clients${qs({ q, limit, offset })}`),
  adjustClientLoyalty: (clientId: string, data: { wash_delta: number; credit_delta: number; reason: string }) =>
    req('POST', `/clients/${clientId}/loyalty/adjust`, data),

  // Audit log
  getAuditLogs: (params?: { action?: string; from?: string; to?: string; limit?: number; offset?: number }) =>
    req('GET', `/audit-logs${qs({ ...(params || {}) })}`),

  // Shifts & cash
  openShift: () => req('POST', '/shifts/open'),
  getCurrentShift: () => req('GET', '/shifts/current'),
  requestCloseShift: (id: string) => req('POST', `/shifts/${id}/request-close`),
  reopenShift: (id: string) => req('POST', `/shifts/${id}/reopen`),
  closeShift: (id: string, counted: number, notes?: string) =>
    req('POST', `/shifts/${id}/close`, { counted_cash_ugx: counted, notes }),
  listShifts: (params?: { from?: string; to?: string; branch_id?: string; worker_id?: string }) =>
    req('GET', `/shifts${qs({ ...(params || {}) })}`),
  listWallets: (branchId?: string) => req('GET', `/wallet${qs({ branch_id: branchId })}`),
  walletLedger: (staffId: string) => req('GET', `/wallet/${staffId}/ledger`),
  receiveCash: (staffId: string, amountUgx: number, note?: string) =>
    req('POST', `/wallet/${staffId}/cash-handover`, { amount_ugx: amountUgx, note }),
  myWallet: () => req('GET', '/wallet/me'),
  // Withdrawing from the account to MTN / Airtel (same calls as the app). Leave
  // `phone` out to send it to the worker's own number; another person's number
  // also needs `code` (from withdrawCode). `request_id` makes a double click or
  // a retry one withdrawal.
  withdrawPreview: (phone: string) => req('POST', '/wallet/withdraw/preview', { phone }),
  withdrawCode: (amountUgx: number, phone: string) =>
    req('POST', '/wallet/withdraw/code', { amount_ugx: amountUgx, phone }),
  withdraw: (data: { amount_ugx: number; request_id: string; phone?: string; code?: string }) =>
    req('POST', '/wallet/withdraw', data),
  // Pay down the cash the worker holds with commission already in their own
  // account. `request_id` makes a double click or a retry one cover.
  coverCash: (amountUgx: number, requestId: string) =>
    req('POST', '/wallet/cash/cover', { amount_ugx: amountUgx, request_id: requestId }),
  myEarnings: () => req('GET', '/washes/mine/earnings'),
  myToday: () => req('GET', '/washes/mine/today'),

  // Washes (staff)
  getQueue: () => req('GET', '/washes/queue'),
  acceptWash: (id: string) => req('POST', `/washes/${id}/accept`),
  startWalkIn: (
    data: { vehicle_class_id: string; service_id: string; plate?: string; vehicle_color?: string; client_phone?: string },
    idempotencyKey: string,
  ) => req('POST', '/washes', data, { 'Idempotency-Key': idempotencyKey }),
  washDone: (id: string) => req('POST', `/washes/${id}/wash-done`),
  // The worker's Take payment sheet (same as the app): a mobile money prompt to the number the client gives, and where that payment is.
  requestWashPayment: (id: string, data: { phone: string; network: 'mtn' | 'airtel' }) => req('POST', `/washes/${id}/request-payment`, data),
  washPayment: (id: string) => req('GET', `/washes/${id}/payment`),
  settle: (id: string, data: any) => req('POST', `/washes/${id}/settle`, data),
  settleByToken: (data: any) => req('POST', '/washes/settle-by-token', data),
  getWash: (id: string) => req('GET', `/washes/${id}`),
  listWashes: (params?: Record<string, string | number | undefined>) => req('GET', `/washes${qs(params || {})}`),
  correctWash: (id: string, data: any) => req('POST', `/washes/${id}/correct`, data),
  reverseWash: (id: string, reason: string) => req('POST', `/washes/${id}/reverse`, { reason }),
  resolveDispute: (id: string, data: any) => req('POST', `/washes/${id}/resolve-dispute`, data),

  // Reports
  daily: (date: string, branch?: string, until?: string) => req('GET', `/reports/daily${qs({ date, branch_id: branch, until })}`),
  workers: (from: string, to: string) => req('GET', `/reports/workers${qs({ from, to })}`),
  cashVariance: (from: string, to: string) => req('GET', `/reports/cash-variance${qs({ from, to })}`),
  handovers: (from: string, to: string) => req('GET', `/reports/handovers${qs({ from, to })}`),
  carTypeMix: (from: string, to: string) => req('GET', `/reports/car-type-mix${qs({ from, to })}`),
  unverified: (from: string, to: string) => req('GET', `/reports/unverified${qs({ from, to })}`),
  cancellations: (from: string, to: string) => req('GET', `/reports/cancellations${qs({ from, to })}`),
  durations: (from: string, to: string) => req('GET', `/reports/durations${qs({ from, to })}`),
  stale: () => req('GET', '/reports/stale'),
  exceptions: (from: string, to: string) => req('GET', `/reports/exceptions${qs({ from, to })}`),
  reviewExceptions: (outcome: 'reviewed' | 'dismissed', items: { wash_id: string; exception_type: string }[]) =>
    req('POST', '/reports/exceptions/review', { outcome, items }),
  branches: (from: string, to: string) => req('GET', `/reports/branches${qs({ from, to })}`),
  trend: (days = 14, branchId?: string) => req('GET', `/reports/trend${qs({ days, branch_id: branchId })}`),
  cashPosition: (branchId?: string) => req('GET', `/reports/cash-position${qs({ branch_id: branchId })}`),
  loyalty: (from: string, to: string) => req('GET', `/reports/loyalty${qs({ from, to })}`),
  priceChanges: (from: string, to: string) => req('GET', `/reports/price-changes${qs({ from, to })}`),

  // Platform
  platformStats: () => req('GET', '/reports/platform/stats'),
  platformOrgs: () => req('GET', '/platform/orgs'),
  platformOrg: (id: string) => req('GET', `/platform/orgs/${id}`),
  createOrg: (data: {
    name: string;
    slug: string;
    phone?: string;
    contact_name?: string;
    admin_name: string;
    admin_email: string;
    admin_phone: string;
  }) => req('POST', '/platform/orgs', data),
  updateOrg: (id: string, data: { name?: string; contact_name?: string; plan?: string }) => req('PATCH', `/platform/orgs/${id}`, data),
  suspendOrg: (id: string, reason: string) => req('POST', `/platform/orgs/${id}/suspend`, { reason }),
  activateOrg: (id: string) => req('POST', `/platform/orgs/${id}/activate`),
  addOrgAdmin: (orgId: string, data: { full_name: string; email: string; phone: string }) =>
    req('POST', `/platform/orgs/${orgId}/admins`, data),
  listPlatformAdmins: () => req('GET', '/platform/admins'),
  createPlatformAdmin: (data: { full_name: string; username?: string; email: string; phone: string }) =>
    req('POST', '/platform/admins', data),
  listPlans: () => req('GET', '/platform/plans'),
  createPlan: (data: {
    code: string;
    name: string;
    price_ugx: number;
    billing_cycle?: 'monthly' | 'quarterly' | 'yearly';
    max_branches?: number | null;
    description?: string;
    sort_order?: number;
  }) => req('POST', '/platform/plans', data),
  updatePlan: (id: string, data: Record<string, any>) => req('PATCH', `/platform/plans/${id}`, data),
  setOrgSubscription: (
    orgId: string,
    data: {
      plan_id?: string | null;
      billing_status?: 'trial' | 'active' | 'past_due' | 'cancelled';
      trial_ends_at?: string | null;
      next_due_at?: string | null;
      billing_notes?: string | null;
    },
  ) => req('PUT', `/platform/orgs/${orgId}/subscription`, data),
  recordOrgPayment: (
    orgId: string,
    data: {
      amount_ugx: number;
      period_start: string;
      period_end: string;
      method?: 'cash' | 'mobile_money' | 'bank_transfer' | 'card' | 'other';
      reference?: string;
      note?: string;
      advance_due_date?: boolean;
    },
  ) => req('POST', `/platform/orgs/${orgId}/payments`, data),
  billingSummary: () => req('GET', '/platform/billing/summary'),
  // Is the Flutterwave balance enough for what workers are owed?
  payoutBalance: () => req('GET', '/platform/payout-balance'),
  checkPayoutBalance: () => req('POST', '/platform/payout-balance/check'),

  // Support
  createIssue: (data: {
    category: 'bug' | 'wrong_data' | 'cannot_do_my_job' | 'suggestion' | 'account_access' | 'other';
    severity?: 'low' | 'normal' | 'high' | 'blocking';
    subject: string;
    body: string;
    context?: Record<string, any>;
  }) => req('POST', '/issues', data),
  listIssues: (status?: string) => req('GET', `/issues${qs({ status })}`),
  updateIssue: (
    id: string,
    data: { status: 'open' | 'in_progress' | 'resolved' | 'closed'; resolution?: string; escalate?: boolean; escalation_note?: string },
  ) => req('PATCH', `/issues/${id}`, data),

  // Client
  clientLoyalty: () => req('GET', '/me/washes/loyalty'),
  clientHistory: () => req('GET', '/me/washes/history'),
  clientActive: () => req('GET', '/me/washes/active'),
  clientActiveList: () => req('GET', '/me/washes/active-list'),
  clientPrices: () => req('GET', '/me/washes/prices'),
  clientPricesForBranch: (branchId: string) => req('GET', `/me/washes/prices?branch_id=${branchId}`),
  clientLedger: () => req('GET', '/me/washes/loyalty/ledger'),
  clientPoints: () => req('GET', '/me/washes/points'),
  clientPointsLedger: () => req('GET', '/me/washes/points/ledger'),
  resolveBranchCode: (code: string, orgId: string) => req('GET', `/me/branches/resolve${qs({ code, org_id: orgId })}`),
  nearbyBranches: (orgId: string, lat?: number, lng?: number) => req('GET', `/me/branches/nearby${qs({ org_id: orgId, lat, lng })}`),
  clientBookWash: (data: {
    branch_id: string;
    vehicle_class_id: string;
    service_id?: string;
    plate?: string;
    vehicle_color?: string;
    use_free_wash?: boolean;
    use_points?: boolean;
    declared_payment_method?: 'cash' | 'mtn' | 'airtel';
    declared_payment_phone?: string;
  }) => req('POST', '/me/washes', data),
  clientBookPromo: (data: {
    branch_id: string;
    cars: Array<{ vehicle_class_id: string; service_id?: string; plate?: string; vehicle_color?: string }>;
    declared_payment_method?: 'cash' | 'mtn' | 'airtel';
    declared_payment_phone?: string;
  }) => req('POST', '/me/washes/promo', data),
  clientPromo: () => req('GET', '/me/washes/promo'),
  declarePaymentIntent: (washId: string, data: { method: 'cash' | 'mtn' | 'airtel'; phone?: string }) =>
    req('POST', `/me/washes/${washId}/payment-intent`, data),
  startPayment: (washId: string, phone: string, network: 'mtn' | 'airtel', returnUrl?: string) =>
    req('POST', '/me/payments', { wash_id: washId, phone, network, return_url: returnUrl }) as Promise<{
      payment_id: string;
      amount_ugx: number;
      status: 'pending' | 'succeeded';
      next_action: 'payment_instruction' | 'redirect_url' | string | null;
      instruction: string | null;
      redirect_url: string | null;
    }>,
  getPayment: (paymentId: string) => req('GET', `/me/payments/${paymentId}`),
  paymentsAvailable: () => req('GET', '/me/payments/available') as Promise<{ online: boolean }>,
  cancelBookingRequest: (washId: string) => req('POST', `/me/washes/${washId}/cancel-request`),
};
