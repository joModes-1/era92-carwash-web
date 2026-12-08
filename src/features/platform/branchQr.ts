/**
 * What a branch's wall QR holds — identical to mobile/src/utils/branchQr.ts,
 * which the client's BranchScanScreen parses (parseBranchQr reads `branch=`
 * and `org=` from the query string). A code like "NTD" is only unique within
 * one organisation, so the QR carries both. It is written as a link to the
 * web app so a phone's own camera app opens Era92 Carwash rather than raw text.
 */
const SCAN_BASE = 'https://carwash.villacode.site/scan';

export function branchQrValue(orgId: string, branchCode: string): string {
  return `${SCAN_BASE}?org=${encodeURIComponent(orgId)}&branch=${encodeURIComponent(branchCode)}`;
}

/** Reads a scanned code back: the link (org + branch), or a bare code, as the phone app does (parseBranchQr). */
export function parseBranchQr(raw: string): { code: string; orgId?: string } {
  const text = String(raw || '').trim();
  const m = /[?&]branch=([^&#]+)/i.exec(text);
  if (m) {
    const org = /[?&]org=([^&#]+)/i.exec(text);
    return { code: decodeURIComponent(m[1]), orgId: org ? decodeURIComponent(org[1]) : undefined };
  }
  return { code: text };
}
