import {
  Activity,
  AlertTriangle,
  BadgeDollarSign,
  BarChart3,
  Building2,
  CalendarClock,
  Car,
  ClipboardList,
  CreditCard,
  Gauge,
  History,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  QrCode,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Star,
  Tags,
  Trophy,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { Role } from '@/lib/api';

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}
export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Grouped like the phone app's drawer: Today / Reports / Manage / You. */
export const NAV: Record<Role, NavGroup[]> = {
  orgadmin: [
    {
      label: 'Today',
      items: [
        { href: '/admin/', label: 'Overview', icon: LayoutDashboard },
        { href: '/admin/live/', label: 'Live jobs', icon: Activity },
        { href: '/admin/cash/', label: 'Cash', icon: Wallet },
      ],
    },
    {
      label: 'Reports',
      items: [
        { href: '/admin/reports/', label: 'Reports', icon: BarChart3 },
        { href: '/admin/exceptions/', label: 'Exceptions', icon: AlertTriangle },
        { href: '/admin/audit/', label: 'Audit log', icon: ScrollText },
      ],
    },
    {
      label: 'Manage',
      items: [
        { href: '/admin/branches/', label: 'Branches', icon: Building2 },
        { href: '/admin/staff/', label: 'Staff', icon: Users },
        { href: '/admin/catalogue/', label: 'Catalogue', icon: Car },
        { href: '/admin/prices/', label: 'Prices', icon: Tags },
        { href: '/admin/points/', label: 'Points & loyalty', icon: Sparkles },
        { href: '/admin/customers/', label: 'Customers', icon: UserCog },
        { href: '/admin/support/', label: 'Support inbox', icon: LifeBuoy },
      ],
    },
    {
      label: 'You',
      items: [
        { href: '/branch-qr/', label: 'Branch QR', icon: QrCode },
        { href: '/help/', label: 'Report a problem', icon: LifeBuoy },
      ],
    },
  ],
  manager: [
    {
      label: 'Today',
      items: [
        { href: '/manager/', label: 'Home', icon: LayoutDashboard },
        { href: '/manager/live/', label: 'Live jobs', icon: Activity },
        { href: '/manager/cash/', label: 'Cash handover', icon: Wallet },
      ],
    },
    {
      label: 'Reports',
      items: [
        { href: '/manager/reports/', label: 'Reports', icon: BarChart3 },
        { href: '/manager/exceptions/', label: 'Exceptions', icon: AlertTriangle },
      ],
    },
    {
      label: 'Manage',
      items: [
        { href: '/manager/staff/', label: 'Staff', icon: Users },
        { href: '/manager/catalogue/', label: 'Catalogue', icon: Car },
        { href: '/manager/prices/', label: 'Prices', icon: Tags },
      ],
    },
    {
      label: 'You',
      items: [
        { href: '/branch-qr/', label: 'Branch QR', icon: QrCode },
        { href: '/help/', label: 'Report a problem', icon: LifeBuoy },
      ],
    },
  ],
  sysadmin: [
    {
      label: 'Platform',
      items: [
        { href: '/platform/', label: 'Overview', icon: Gauge },
        { href: '/platform/orgs/', label: 'Organisations', icon: Building2 },
        { href: '/platform/billing/', label: 'Billing', icon: CreditCard },
        { href: '/platform/plans/', label: 'Plans', icon: BadgeDollarSign },
        { href: '/platform/admins/', label: 'Platform admins', icon: ShieldCheck },
        { href: '/platform/support/', label: 'Support inbox', icon: LifeBuoy },
      ],
    },
    {
      label: 'You',
      items: [{ href: '/help/', label: 'Report a problem', icon: LifeBuoy }],
    },
  ],
  worker: [
    {
      label: 'Today',
      items: [
        { href: '/worker/', label: 'Car queue', icon: ListChecks },
        { href: '/worker/earnings/', label: 'My account', icon: Wallet },
      ],
    },
    {
      label: 'Rewards',
      items: [
        { href: '/worker/points/', label: 'My points', icon: Star },
        { href: '/worker/leaderboard/', label: 'Leaderboard', icon: Trophy },
      ],
    },
    {
      label: 'You',
      items: [
        { href: '/branch-qr/', label: 'Branch QR', icon: QrCode },
        { href: '/help/', label: 'Report a problem', icon: LifeBuoy },
      ],
    },
  ],
  client: [
    {
      label: 'Washes',
      items: [
        { href: '/client/', label: 'Home', icon: LayoutDashboard },
        { href: '/client/book/', label: 'Book a wash', icon: CalendarClock },
        { href: '/client/washes/', label: 'My washes', icon: History },
        { href: '/client/points/', label: 'Points', icon: Star },
      ],
    },
    {
      label: 'You',
      items: [{ href: '/help/', label: 'Report a problem', icon: ClipboardList }],
    },
  ],
};

export const ROLE_LABEL: Record<Role, string> = {
  sysadmin: 'Platform admin',
  orgadmin: 'Owner',
  manager: 'Branch manager',
  worker: 'Attendant',
  client: 'Customer',
};
