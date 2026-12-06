import { AppShell } from '@/components/shell/AppShell';

/** Every signed-in page sits in the sidebar + top bar shell. */
export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
