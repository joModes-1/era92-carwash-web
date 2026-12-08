'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { ShieldCheck, UserPlus } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction, useApi } from '@/lib/query';
import { ago, phoneDisplay } from '@/lib/format';
import {
  Avatar,
  Button,
  Card,
  Chip,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Notice,
  PageHeader,
  PhoneInput,
  Skeleton,
} from '@/components/ui';
import { dayLabel } from '@/features/platform/meta';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Everyone with full access to every organisation on the platform. */
export default function PlatformAdminsPage() {
  const { actor } = useAuth();
  const admins = useApi<any[]>(['platform-admins'], api.listPlatformAdmins);
  const [adding, setAdding] = useState(false);
  const rows = admins.data || [];

  return (
    <div>
      <PageHeader
        title="Platform admins"
        sub={admins.isLoading ? 'Loading…' : `${rows.length} with full platform access`}
        actions={
          <Button icon={<UserPlus className="size-4" />} onClick={() => setAdding(true)}>
            Add platform admin
          </Button>
        }
      />

      <div className="mb-4">
        <Notice tone="warning">
          Platform admins can create, suspend and run every organisation on the system. Only add people who need that.
        </Notice>
      </div>

      <Card>
        {admins.error ? (
          <ErrorState error={admins.error} onRetry={admins.refetch} />
        ) : admins.isLoading ? (
          <div className="space-y-2 p-5">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : (
          <DataTable
            rows={rows}
            rowKey={(r) => r.id}
            empty={<EmptyState icon={<ShieldCheck className="size-6" />} title="No platform admins" sub="Add one to share platform duties." />}
            columns={[
              {
                key: 'name',
                header: 'Name',
                sort: (r) => String(r.full_name).toLowerCase(),
                render: (r) => (
                  <div className="flex items-center gap-3">
                    <Avatar name={r.full_name} size={34} />
                    <div>
                      <div className="font-semibold text-ink-900">
                        {r.full_name}
                        {r.id === actor?.id && <span className="ml-2 text-[12px] font-semibold text-ink-500">(you)</span>}
                      </div>
                      <div className="text-[12px] text-ink-500">@{r.username}</div>
                    </div>
                  </div>
                ),
              },
              { key: 'phone', header: 'Phone', render: (r) => <span className="tnum">{phoneDisplay(r.phone)}</span> },
              { key: 'email', header: 'Email', render: (r) => r.email || '—' },
              {
                key: 'status',
                header: 'Status',
                render: (r) => (
                  <Chip tone={r.status === 'active' ? 'success' : 'error'} dot>
                    {r.status === 'active' ? 'Active' : 'Suspended'}
                  </Chip>
                ),
              },
              {
                key: 'last',
                header: 'Last signed in',
                sort: (r) => String(r.last_login_at || ''),
                render: (r) => (r.last_login_at ? ago(r.last_login_at) : <span className="text-ink-500">Never</span>),
              },
              { key: 'added', header: 'Added', align: 'right', render: (r) => dayLabel(r.created_at) },
            ]}
          />
        )}
      </Card>

      {adding && <AddPlatformAdmin onClose={() => setAdding(false)} />}
    </div>
  );
}

function AddPlatformAdmin({ onClose }: { onClose: () => void }) {
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const create = useAction(api.createPlatformAdmin, {
    invalidate: [['platform-admins']],
    success: (r: any) => r?.message || 'Platform admin added',
    onSuccess: onClose,
  });

  const submit = () => {
    if (!fullName.trim()) return setError('Enter their name.');
    if (username.trim() && (username.trim().length < 3 || !/^[a-zA-Z0-9._-]+$/.test(username.trim())))
      return setError('Username: at least 3 letters, numbers, dot, underscore or hyphen. Or leave it blank.');
    if (!EMAIL_RE.test(email.trim())) return setError('Enter a valid email.');
    if (phone.length !== 9) return setError('They sign in with their phone and a one-time code, so a full number is required.');
    setError(null);
    create.mutate({
      full_name: fullName.trim(),
      username: username.trim() || undefined,
      email: email.trim(),
      phone: `+256${phone}`,
    });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Add platform admin"
      sub="Full access to every organisation"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={create.isPending}>
            Add admin
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Full name">
          <Input value={fullName} autoFocus placeholder="e.g. Jane Doe" onChange={(e) => setFullName(e.target.value)} />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Username (optional)" hint="Taken from the email if blank.">
            <Input value={username} placeholder="jane" onChange={(e) => setUsername(e.target.value)} />
          </Field>
          <Field label="Email">
            <Input type="email" value={email} placeholder="jane@era92.com" onChange={(e) => setEmail(e.target.value)} />
          </Field>
        </div>
        <Field label="Phone" hint="They sign in with this number and a code sent to it.">
          <PhoneInput value={phone} onChange={setPhone} />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Dialog>
  );
}
