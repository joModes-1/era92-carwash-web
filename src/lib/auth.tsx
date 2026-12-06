'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  api,
  clearTokens,
  getStoredActor,
  hasSession,
  loadTokens,
  setSessionExpiredHandler,
  setStoredActor,
  setTokens,
  type Actor,
  type Role,
} from './api';

interface AuthValue {
  actor: Actor | null;
  ready: boolean;
  /** Stores tokens from /auth/phone/verify and builds the actor, like RegisterScreen. */
  signIn: (verify: any) => Promise<Actor>;
  logout: () => Promise<void>;
  refreshActor: () => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

/** Where each role lands after signing in. */
export const ROLE_HOME: Record<Role, string> = {
  sysadmin: '/platform/',
  orgadmin: '/admin/',
  manager: '/manager/',
  worker: '/worker/',
  client: '/client/',
};

async function buildActor(accountType: string, role?: string): Promise<Actor> {
  const me = await api.getMe();
  if (accountType === 'platform') return { ...me, type: 'platform', role: 'sysadmin' };
  if (accountType === 'staff') return { ...me, type: 'staff', role: (role || me.role) as Role };
  return { ...me, type: 'client', role: 'client' };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [actor, setActor] = useState<Actor | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    loadTokens();
    setSessionExpiredHandler(() => setActor(null));
    const stored = getStoredActor();
    if (stored && hasSession()) setActor(stored);
    setReady(true);
    return () => setSessionExpiredHandler(null);
  }, []);

  const refreshActor = useCallback(async () => {
    const current = getStoredActor();
    if (!current) return;
    try {
      const next = await buildActor(current.type, current.role);
      setStoredActor(next);
      setActor(next);
    } catch {
      /* keep the stored actor; a failed refresh is not a sign-out */
    }
  }, []);

  // Keep names/branch up to date once per load.
  useEffect(() => {
    if (ready && actor) refreshActor();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const signIn = useCallback(async (verify: any) => {
    setTokens(verify.access_token, verify.refresh_token);
    const next = await buildActor(verify.account_type, verify.role);
    setStoredActor(next);
    setActor(next);
    return next;
  }, []);

  const logout = useCallback(async () => {
    await api.logout();
    clearTokens();
    setActor(null);
  }, []);

  const value = useMemo(() => ({ actor, ready, signIn, logout, refreshActor }), [actor, ready, signIn, logout, refreshActor]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
