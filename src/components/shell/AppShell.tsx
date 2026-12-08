'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LogOut, Menu, User } from 'lucide-react';
import { useAuth, ROLE_HOME } from '@/lib/auth';
import type { Role } from '@/lib/api';
import { Avatar, Loading, cx } from '../ui';
import { NAV, ROLE_LABEL } from './nav';

/** Which URL prefixes each role may open. Shared pages are open to all. */
const ROLE_PREFIX: Record<Role, string> = {
  sysadmin: '/platform',
  orgadmin: '/admin',
  manager: '/manager',
  worker: '/worker',
  client: '/client',
};
const SHARED = ['/profile', '/help', '/branch-qr'];

export function Logo({ className }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/brand/logo.svg" alt="Era92 Carwash" className={cx('h-6 w-auto', className)} />;
}

function isActive(pathname: string, href: string) {
  const p = pathname.endsWith('/') ? pathname : pathname + '/';
  const home = Object.values(ROLE_HOME).includes(href);
  return home ? p === href : p.startsWith(href);
}

/**
 * Pinned to the bottom of the sidebar, so it is always on screen however long the menu is: who is signed in
 * (taps through to Profile), the phone version, and Sign out.
 */
function SidebarAccount({ onClose, roomy }: { onClose: () => void; roomy: boolean }) {
  const { actor, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  if (!actor) return null;
  const name = actor.full_name || ROLE_LABEL[actor.role];
  const where = actor.branch_name || actor.org_name || '';
  const onProfile = pathname.startsWith('/profile');
  return (
    <div className={cx('shrink-0 border-t border-line-soft', roomy ? 'p-3' : 'p-2')}>
      <Link
        href="/profile/"
        onClick={onClose}
        className={cx(
          'flex items-center gap-3 rounded-xl transition', roomy ? 'p-2' : 'p-1.5',
          onProfile ? 'bg-soft' : 'hover:bg-ink-25',
        )}
      >
        <Avatar name={name} size={36} />
        <div className="min-w-0">
          <div className="truncate text-[13px] font-bold leading-tight text-ink-900">{name}</div>
          <div className="truncate text-[11px] leading-tight text-ink-500">
            {ROLE_LABEL[actor.role]}
            {where ? ` · ${where}` : ''}
          </div>
        </div>
        <User className="ml-auto size-4 shrink-0 text-ink-500" />
      </Link>
      <button
        onClick={async () => {
          await logout();
          router.replace('/sign-in/');
        }}
        className={cx(
          'flex w-full items-center gap-3 rounded-xl px-3 font-semibold text-error-text transition hover:bg-error-soft cursor-pointer',
          roomy ? 'mt-2 py-2.5 text-[14px]' : 'mt-1 py-2 text-[13px]',
        )}
      >
        <LogOut className="size-[18px]" strokeWidth={1.8} /> Sign out
      </button>
    </div>
  );
}

function Sidebar({ role, open, onClose }: { role: Role; open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  // Spacious when the whole menu fits comfortably (a customer's five items), compact only when it would not
  // (the owner's sixteen on a laptop), so a short menu never looks squeezed.
  const groups = NAV[role];
  const count = groups.reduce((n, g) => n + g.items.length, 0);
  const [vh, setVh] = useState(() => (typeof window === 'undefined' ? 900 : window.innerHeight));
  useEffect(() => {
    const f = () => setVh(window.innerHeight);
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  const roomy = vh >= 64 + groups.length * 40 + count * 42 + 140;
  return (
    <>
      {open && <div className="fixed inset-0 z-30 bg-ink-950/40 lg:hidden" onClick={onClose} />}
      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-line-soft bg-card transition-transform lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className={cx('flex shrink-0 items-center px-6', roomy ? 'h-16' : 'h-12')}>
          <Link href={ROLE_HOME[role]} onClick={onClose}>
            <Logo />
          </Link>
        </div>
        <nav className="scroll-thin flex-1 overflow-y-auto px-3 pb-6">
          {NAV[role].map((g) => (
            <div key={g.label} className={roomy ? 'mt-5' : 'mt-2'}>
              <div className={cx('px-3 text-[11px] font-semibold uppercase tracking-wider text-ink-500', roomy ? 'pb-2' : 'pb-1')}>{g.label}</div>
              {g.items.map((it) => {
                const active = isActive(pathname, it.href);
                const Icon = it.icon;
                return (
                  <Link
                    key={it.href}
                    href={it.href}
                    onClick={onClose}
                    className={cx(
                      'flex items-center gap-3 rounded-xl px-3 text-[14px] font-semibold transition', roomy ? 'mb-1 py-2.5' : 'mb-px py-[5px]',
                      active ? 'bg-soft text-soft-text' : 'text-ink-600 hover:bg-ink-25 hover:text-ink-900',
                    )}
                  >
                    <Icon className="size-[18px]" strokeWidth={1.8} />
                    {it.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <SidebarAccount onClose={onClose} roomy={roomy} />
      </aside>
    </>
  );
}

/**
 * The signed-in frame: sidebar + top bar + page. Sends signed-out visitors to
 * sign-in and anyone on another role's page back to their own home.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { actor, ready } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [menu, setMenu] = useState(false);

  const allowed =
    !!actor && (SHARED.some((s) => pathname.startsWith(s)) || pathname.startsWith(ROLE_PREFIX[actor.role]));

  useEffect(() => {
    if (!ready) return;
    if (!actor) router.replace('/sign-in/');
    else if (!allowed) router.replace(ROLE_HOME[actor.role]);
  }, [ready, actor, allowed, router]);

  if (!ready || !actor || !allowed) return <Loading />;

  return (
    <div className="min-h-screen">
      <Sidebar role={actor.role} open={menu} onClose={() => setMenu(false)} />
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line-soft bg-page/85 px-4 backdrop-blur md:px-8 lg:hidden">
          <button
            className="rounded-lg p-2 text-ink-600 hover:bg-ink-50 lg:hidden cursor-pointer"
            onClick={() => setMenu(true)}
            aria-label="Open menu"
          >
            <Menu className="size-5" />
          </button>
          <div className="text-[13px] font-semibold text-ink-500">
            {actor.org_name || (actor.role === 'sysadmin' ? 'Era92 Carwash platform' : '')}
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] px-4 py-8 md:px-8">{children}</main>
      </div>
    </div>
  );
}
