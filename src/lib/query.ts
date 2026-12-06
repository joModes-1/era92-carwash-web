'use client';

import { QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/components/ui';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: (n, e: any) => n < 1 && e?.code !== 'FORBIDDEN' && (e?.status ?? 500) >= 500,
      refetchOnWindowFocus: true,
    },
  },
});

/**
 * Read from the API. `key` is any array; `fn` is an `api.*` call.
 * Pass `poll` (ms) for live screens — the backend has no websockets, so the
 * queue, live jobs and payment status poll like the phone app does.
 */
export function useApi<T = any>(key: unknown[], fn: () => Promise<T>, opts?: { poll?: number; enabled?: boolean }) {
  return useQuery<T>({
    queryKey: key,
    queryFn: fn,
    refetchInterval: opts?.poll,
    enabled: opts?.enabled ?? true,
  });
}

/**
 * Write to the API, then refresh the listed query keys and show a toast.
 * Errors show the server's own message.
 */
export function useAction<V = void, R = any>(
  fn: (vars: V) => Promise<R>,
  opts?: { invalidate?: unknown[][]; success?: string | ((r: R) => string); onSuccess?: (r: R) => void },
) {
  const qc = useQueryClient();
  return useMutation<R, any, V>({
    mutationFn: fn,
    onSuccess: (r) => {
      for (const k of opts?.invalidate || []) qc.invalidateQueries({ queryKey: k });
      const s = typeof opts?.success === 'function' ? opts.success(r) : opts?.success;
      if (s) toast(s);
      opts?.onSuccess?.(r);
    },
    onError: (e) => toast(e?.message || 'That did not work. Try again.', 'error'),
  });
}
