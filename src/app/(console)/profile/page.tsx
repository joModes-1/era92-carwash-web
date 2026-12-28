'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ExternalLink, LogOut, Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { phoneDisplay } from '@/lib/format';
import { ROLE_LABEL } from '@/components/shell/nav';
import { Avatar, Button, Card, CardHeader, Chip, ConfirmDialog, Field, Input, PageHeader, toast } from '@/components/ui';
import { DutyCard } from '@/features/worker/DutyCard';

const SITE = 'https://carwash.villacode.site';
const LINKS = [
  { href: `${SITE}/support.html`, label: 'Help & support', sub: 'Contact the era92 Carwash team' },
  { href: `${SITE}/privacy.html`, label: 'Privacy policy' },
  { href: `${SITE}/terms.html`, label: 'Terms & conditions' },
  { href: `${SITE}/refunds.html`, label: 'Refunds & cancellations' },
];

// Phone-only accounts carry generated placeholders in the email and username
// columns (…@phone.local, u07…). They are not the person's — show nothing.
const isPlaceholderEmail = (e?: string | null) => /@(phone|walkin)\.local$/i.test(e || '');

/** The signed-in person's own account, for every role. */
export default function ProfilePage() {
  const { actor, refreshActor, logout } = useAuth();
  const router = useRouter();
  const baseEmail = isPlaceholderEmail(actor?.email) ? '' : actor?.email || '';
  const [fullName, setFullName] = useState(actor?.full_name || '');
  const [email, setEmail] = useState(baseEmail);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  if (!actor) return null;
  const isClient = actor.role === 'client';
  const dirty = fullName.trim() !== (actor.full_name || '') || email.trim() !== baseEmail;

  const save = async () => {
    if (!fullName.trim()) {
      toast('Your name cannot be empty.', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.updateMe({ full_name: fullName.trim(), email: email.trim() || undefined });
      await refreshActor();
      toast('Your details are saved');
    } catch (e: any) {
      toast(e?.message || 'Could not save. Try again.', 'error');
    }
    setSaving(false);
  };

  const signOut = async () => {
    setSigningOut(true);
    await logout();
    router.replace('/sign-in/');
  };

  const deleteAccount = async () => {
    setDeleting(true);
    try {
      await api.deleteClientAccount();
      await logout();
      toast('Your account and personal details have been removed. Thanks for washing with us.');
      router.replace('/sign-in/');
    } catch (e: any) {
      toast(e?.message || 'Could not delete your account. Try again.', 'error');
      setDeleting(false);
    }
  };

  const where = [actor.org_name, actor.branch_name ? `${actor.branch_name}${actor.branch_code ? ` (${actor.branch_code})` : ''}` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="max-w-4xl">
      <PageHeader title="Profile" sub="Your account on era92 Carwash" />

      <Card className="flex flex-wrap items-center gap-5 p-6">
        <Avatar name={actor.full_name || ROLE_LABEL[actor.role]} size={64} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[20px] font-bold text-ink-900">{actor.full_name || 'Your account'}</div>
          <div className="tnum mt-0.5 text-[14px] text-ink-600">{actor.phone ? phoneDisplay(actor.phone) : 'No phone on file'}</div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Chip tone="primary">{ROLE_LABEL[actor.role]}</Chip>
            {where && <span className="text-[13px] text-ink-600">{where}</span>}
          </div>
        </div>
        <Button variant="secondary" icon={<LogOut className="size-4" />} loading={signingOut} onClick={signOut}>
          Sign out
        </Button>
      </Card>

      {/* Workers switch duty here: they have no Settings page. */}
      {actor.role === 'worker' && (
        <div className="mt-6">
          <DutyCard />
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="Your details" />
          <div className="space-y-4 px-5 pb-5">
            <Field label="Full name">
              <Input value={fullName} placeholder="Your name" onChange={(e) => setFullName(e.target.value)} />
            </Field>
            <Field label="Email (optional)">
              <Input type="email" value={email} placeholder="you@example.com" onChange={(e) => setEmail(e.target.value)} />
            </Field>
            <Field
              label="Phone"
              hint={
                isClient
                  ? 'This is the number you sign in with.'
                  : 'This is the number you sign in with — ask your manager to change it.'
              }
            >
              <Input value={actor.phone ? phoneDisplay(actor.phone) : ''} disabled placeholder="No phone on file" className="tnum" />
            </Field>
            <div className="flex justify-end">
              <Button onClick={save} loading={saving} disabled={!dirty}>
                {dirty ? 'Save changes' : 'No changes'}
              </Button>
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Help & legal" />
          <div className="px-3 pb-3">
            {LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 hover:bg-ink-25"
              >
                <span>
                  <span className="block text-[14px] font-semibold text-ink-800">{l.label}</span>
                  {l.sub && <span className="block text-[12px] text-ink-500">{l.sub}</span>}
                </span>
                <ExternalLink className="size-4 text-ink-500" />
              </a>
            ))}
          </div>
        </Card>
      </div>

      {isClient && (
        <Card className="mt-6 border border-tint-error">
          <CardHeader title="Delete my account" sub="Permanently remove your account and personal details." />
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 pb-5">
            <p className="max-w-xl text-[13px] text-ink-600">
              Your name, phone number, number plates, login details and any unused points are removed. A record that each wash
              happened stays with the business for its accounts, but is no longer linked to you. This cannot be undone.
            </p>
            <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)}>
              Delete my account
            </Button>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={deleteAccount}
        loading={deleting}
        danger
        title="Delete your account?"
        confirmLabel="Delete account"
        body="This permanently removes your name, phone number, number plates and login details, and any unused points. A record that each wash happened stays with the business for its accounts, but is no longer linked to you. This cannot be undone."
      />
    </div>
  );
}
