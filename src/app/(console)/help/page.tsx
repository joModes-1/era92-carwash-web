'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import Link from 'next/link';
import { useState } from 'react';
import { CheckCircle2, LifeBuoy, Send } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useAction, useApi } from '@/lib/query';
import { ago } from '@/lib/format';
import {
  Button,
  Card,
  CardHeader,
  Chip,
  EmptyState,
  ErrorState,
  Field,
  Input,
  Notice,
  PageHeader,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui';
import {
  CLIENT_ISSUE_CATEGORIES,
  ISSUE_CATEGORIES,
  ISSUE_SEVERITIES,
  ROLE_WORD,
  categoryLabel,
  issueStatus,
  severityMeta,
  type IssueCategory,
  type IssueSeverity,
} from '@/features/platform/meta';

// Mirrors the server's createSchema (subject min 3, body min 10).
const MIN_SUBJECT = 3;
const MIN_BODY = 10;

/** Report a problem — the one page every role shares. */
export default function HelpPage() {
  const { actor } = useAuth();
  const role = actor?.role || 'client';
  const isClient = role === 'client';
  // Customers get their own wording and none of the staff-only options.
  const categories = isClient ? CLIENT_ISSUE_CATEGORIES : ISSUE_CATEGORIES;
  const severities = isClient ? ISSUE_SEVERITIES.filter((s) => s.value !== 'blocking') : ISSUE_SEVERITIES;
  const sharedList = role === 'orgadmin' || role === 'sysadmin';

  const issues = useApi<any[]>(['issues', 'mine'], () => api.listIssues());
  const [category, setCategory] = useState<IssueCategory>(isClient ? 'bug' : 'cannot_do_my_job');
  const [severity, setSeverity] = useState<IssueSeverity>('normal');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sentRef, setSentRef] = useState<string | null>(null);

  const send = useAction(api.createIssue, {
    invalidate: [['issues']],
    success: 'Report sent — thanks, we have it.',
    onSuccess: (r: any) => {
      setSentRef(r?.reference || null);
      setSubject('');
      setBody('');
      setSeverity('normal');
    },
  });

  const submit = () => {
    const t = subject.trim().length;
    if (t < MIN_SUBJECT) {
      return setError(t === 0 ? 'Add a short title — one line describing what went wrong.' : `The title needs at least ${MIN_SUBJECT} characters. Add ${MIN_SUBJECT - t} more.`);
    }
    const b = body.trim().length;
    if (b < MIN_BODY) {
      return setError(b === 0 ? 'Describe what you were doing and what happened instead.' : `Please write at least ${MIN_BODY} characters — ${MIN_BODY - b} more to go.`);
    }
    setError(null);
    setSentRef(null);
    send.mutate({
      category,
      severity,
      subject: subject.trim(),
      body: body.trim(),
      context: {
        page: 'web',
        platform: 'web',
        role,
        url: typeof window !== 'undefined' ? window.location.href : undefined,
        user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
      },
    });
  };

  const list = issues.data || [];
  const openCount = list.filter((i) => i.status === 'open' || i.status === 'in_progress').length;
  const inbox = role === 'orgadmin' ? '/admin/support/' : role === 'sysadmin' ? '/platform/support/' : null;

  return (
    <div>
      <PageHeader
        title="Report a problem"
        sub={
          isClient
            ? 'Something not right with a wash, a payment or the app? Tell us and we will look into it.'
            : 'Something stopping your work or showing the wrong numbers? Tell the team that can fix it.'
        }
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="New report" sub="We attach your role and browser automatically, so you don't have to." />
          <div className="space-y-4 px-5 pb-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="What kind of problem?">
                <Select value={category} onChange={(e) => setCategory(e.target.value as IssueCategory)}>
                  {categories.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="How urgent?">
                <Select value={severity} onChange={(e) => setSeverity(e.target.value as IssueSeverity)}>
                  {severities.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Title" hint="One line, e.g. “Ntinda prices show the wrong amount”.">
              <Input value={subject} maxLength={200} placeholder="What went wrong?" onChange={(e) => setSubject(e.target.value)} />
            </Field>
            <Field label="What happened?" hint="What you were doing, what you expected, and what happened instead.">
              <Textarea value={body} maxLength={4000} className="min-h-40" onChange={(e) => setBody(e.target.value)} />
            </Field>
            {error && <Notice tone="error">{error}</Notice>}
            {sentRef && (
              <Notice tone="success">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="size-4" />
                  Report sent. Your reference is <b className="tnum">{sentRef}</b> — quote it if you need to follow up.
                </span>
              </Notice>
            )}
            <div className="flex justify-end">
              <Button icon={<Send className="size-4" />} onClick={submit} loading={send.isPending}>
                Send report
              </Button>
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title={role === 'sysadmin' ? 'All reports' : role === 'orgadmin' ? 'Reports from your business' : 'My reports'}
            sub={issues.isLoading ? undefined : `${openCount} still open`}
            action={
              inbox ? (
                <Link href={inbox} className="text-[13px] font-semibold text-violet-600 hover:underline">
                  Open support inbox
                </Link>
              ) : undefined
            }
          />
          <div className="px-3 pb-3">
            {issues.error ? (
              <ErrorState error={issues.error} onRetry={issues.refetch} />
            ) : issues.isLoading ? (
              <div className="space-y-2 px-2 pb-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-16" />
                ))}
              </div>
            ) : list.length === 0 ? (
              <EmptyState icon={<LifeBuoy className="size-6" />} title="No reports yet" sub="Anything you send shows here with its progress." />
            ) : (
              <ul className="scroll-thin max-h-[640px] space-y-1 overflow-y-auto">
                {list.map((i) => {
                  const st = issueStatus(i.status);
                  const sev = severityMeta(i.severity);
                  return (
                    <li key={i.id} className="rounded-xl px-3 py-3 hover:bg-ink-25">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate text-[14px] font-semibold text-ink-900">{i.subject}</div>
                          <div className="mt-0.5 text-[12px] text-ink-500">
                            <span className="tnum font-semibold">{i.reference}</span> · {categoryLabel(i.category)} · {ago(i.created_at)}
                            {sharedList && i.reporter_name
                              ? ` · ${i.reporter_name}${i.reporter_role ? ` (${ROLE_WORD[i.reporter_role] || i.reporter_role})` : ''}`
                              : ''}
                          </div>
                        </div>
                        <Chip tone={st.tone} dot>
                          {st.label}
                        </Chip>
                      </div>
                      {sev.tone === 'error' || sev.tone === 'warning' ? (
                        <div className="mt-1.5">
                          <Chip tone={sev.tone}>{sev.label}</Chip>
                        </div>
                      ) : null}
                      {i.resolution && (
                        <div className="mt-2 rounded-lg bg-tint-success px-3 py-2 text-[13px] text-tint-success-text">
                          <b>What was done:</b> {i.resolution}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
