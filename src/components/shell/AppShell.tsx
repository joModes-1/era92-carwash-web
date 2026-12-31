'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, LogOut, User } from 'lucide-react';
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
  return <img src="/brand/logo.svg" alt="era92 Carwash" className={cx('h-6 w-auto', className)} />;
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

/** Where a page may put its own item on the right of the phone top bar (the client's points pill). */
const TopBarSlot = createContext<HTMLElement | null>(null);

/** Renders its children in the phone top bar, left of the menu button. Phone width only — the bar is lg:hidden. */
export function TopBarRight({ children }: { children: React.ReactNode }) {
  const slot = useContext(TopBarSlot);
  return slot ? createPortal(children, slot) : null;
}

/** The app's three-line menu button: plain dark lines, right-aligned, no background. */
function MenuButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label="Open menu"
      className="flex size-7 shrink-0 cursor-pointer flex-col items-end justify-center gap-1"
    >
      <span className="h-0.5 w-[17px] rounded-[1px] bg-ink-900" />
      <span className="h-0.5 w-[17px] rounded-[1px] bg-ink-900" />
      <span className="h-0.5 w-[17px] rounded-[1px] bg-ink-900" />
    </button>
  );
}

/** The line under the logo, as each role's home in the app words it. */
function contextLine(actor: NonNullable<ReturnType<typeof useAuth>['actor']>) {
  const first = (actor.full_name || '').split(' ')[0] || 'Customer';
  switch (actor.role) {
    case 'client': return actor.branch_name || `Good day, ${first}`;
    case 'worker': return actor.branch_name || 'Car Wash';
    case 'manager': return actor.branch_name || 'Your branch';
    case 'sysadmin': return 'Platform · all organisations';
    default: return actor.org_name || actor.branch_name || '';
  }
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
  const [slot, setSlot] = useState<HTMLElement | null>(null);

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
        {/* The app's top bar (AppTopBar / HomeTopBar): white, logo with the context line under it, the page's
            item, then the menu on the right. Phone and tablet only — on lg the sidebar carries the logo. */}
        <header className="sticky top-0 z-20 flex items-center gap-2 bg-card px-4 pt-2 pb-3 lg:hidden">
          <div className="min-w-0 flex-1">
            <Link href={ROLE_HOME[actor.role]} className="block w-fit">
              {/* eslint-disable-next-line @next/next/no-img-element -- static export, no image optimiser */}
              <img src="/brand/logo.svg" alt="era92 Carwash" className="h-4 w-auto" />
            </Link>
            {actor.role === 'client' && pathname === '/client/' ? (
              <Link href="/client/book/?pick=1" className="mt-px flex w-fit max-w-full items-center gap-1">
                <span className="truncate text-[11px] font-medium text-ink-400">{contextLine(actor)}</span>
                <ChevronDown className="size-[11px] shrink-0 text-ink-400" />
              </Link>
            ) : (
              <div className="mt-px truncate text-[11px] font-medium text-ink-400">{contextLine(actor)}</div>
            )}
          </div>
          <div ref={setSlot} className="flex shrink-0 items-center empty:hidden" />
          <MenuButton onClick={() => setMenu(true)} />
        </header>
        <main className="mx-auto w-full max-w-[1400px] px-4 py-8 md:px-8">
          <TopBarSlot.Provider value={slot}>{children}</TopBarSlot.Provider>
        </main>
      </div>
    </div>
  );
}
