'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useState } from 'react';
import { ArrowUpRight, LifeBuoy } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/query';
import { ago, dateTime, titleCase, type Tone } from '@/lib/format';
import {
  Button,
  Card,
  Chip,
  DataTable,
  EmptyState,
  ErrorState,
  Field,
  Notice,
  PageHeader,
  Select,
  SidePanel,
  Skeleton,
  Tabs,
  Textarea,
} from '@/components/ui';
import { InfoRow, PanelSection, STAFF_ROLE_LABEL } from './common';

type Status = 'open' | 'in_progress' | 'resolved' | 'closed';

const STATUS_LABEL: Record<Status, string> = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved', closed: 'Closed' };
const STATUS_TONE: Record<Status, Tone> = { open: 'warning', in_progress: 'info', resolved: 'success', closed: 'neutral' };
const SEVERITY_TONE: Record<string, Tone> = { blocking: 'error', high: 'warning', normal: 'neutral', low: 'neutral' };
const CATEGORY_LABEL: Record<string, string> = {
  bug: 'Something broke',
  wrong_data: 'Wrong numbers',
  cannot_do_my_job: "Can't do my job",
  suggestion: 'Suggestion',
  account_access: 'Account access',
  other: 'Other',
};
const REPORTER_LABEL: Record<string, string> = { ...STAFF_ROLE_LABEL, client: 'Customer', sysadmin: 'Platform admin' };

/**
 * Problems reported from anywhere in the organisation. The owner fixes what
 * they can and escalates the rest to the platform team.
 */
export function SupportPage() {
  const [status, setStatus] = useState<Status>('open');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const list = useApi<any[]>(['issues', status], () => api.listIssues(status));
  const everything = useApi<any[]>(['issues', 'all'], () => api.listIssues());
  const counts: Record<string, number> = {};
  for (const r of (everything.data || []) as any[]) counts[r.status] = (counts[r.status] || 0) + 1;
  const rows = (list.data || []) as any[];
  const selected = rows.find((r) => r.id === selectedId) || ((everything.data || []) as any[]).find((r) => r.id === selectedId) || null;

  return (
    <div>
      <PageHeader title="Support inbox" sub="Problems your staff and customers reported" />
      <Tabs
        value={status}
        onChange={setStatus}
        tabs={(['open', 'in_progress', 'resolved', 'closed'] as Status[]).map((s) => ({
          value: s,
          label: STATUS_LABEL[s],
          count: everything.data ? counts[s] || 0 : undefined,
        }))}
      />
      <Card>
        {list.isLoading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : list.error ? (
          <ErrorState error={list.error} onRetry={list.refetch} />
        ) : (
          <DataTable
            rows={rows}
            rowKey={(r) => r.id}
            onRowClick={(r) => setSelectedId(r.id)}
            empty={
              <EmptyState
                icon={<LifeBuoy className="size-6" />}
                title={`No ${STATUS_LABEL[status].toLowerCase()} reports`}
                sub={status === 'open' ? 'Nothing waiting for you.' : undefined}
              />
            }
            columns={[
              { key: 'ref', header: 'Reference', render: (r) => <span className="font-mono text-[12px] font-semibold text-ink-700">{r.reference}</span> },
              {
                key: 'subject',
                header: 'Subject',
                render: (r) => (
                  <div className="min-w-0 max-w-[360px]">
                    <div className="truncate font-semibold">{r.subject}</div>
                    <div className="truncate text-[12px] text-ink-500">{CATEGORY_LABEL[r.category] || titleCase(r.category)}</div>
                  </div>
                ),
              },
              {
                key: 'who',
                header: 'Reported by',
                render: (r) => (
                  <div>
                    <div className="font-semibold">{r.reporter_name || 'Unknown'}</div>
                    <div className="text-[12px] text-ink-500">{REPORTER_LABEL[r.reporter_role] || titleCase(r.reporter_role)}</div>
                  </div>
                ),
              },
              { key: 'branch', header: 'Branch', render: (r) => r.branch_name || <span className="text-ink-500">—</span> },
              {
                key: 'severity',
                header: 'Severity',
                render: (r) => (
                  <div className="flex flex-wrap gap-1">
                    <Chip tone={SEVERITY_TONE[r.severity] || 'neutral'}>{titleCase(r.severity)}</Chip>
                    {r.escalated_at && <Chip tone="primary">Escalated</Chip>}
                  </div>
                ),
              },
              {
                key: 'created',
                header: 'Reported',
                align: 'right',
                sort: (r) => new Date(r.created_at).getTime(),
                render: (r) => <span className="text-ink-600">{ago(r.created_at)}</span>,
              },
            ]}
          />
        )}
      </Card>

      <SidePanel
        open={!!selected}
        onClose={() => setSelectedId(null)}
        width={540}
        title={selected?.subject || ''}
        sub={selected ? `${selected.reference} · reported ${dateTime(selected.created_at)}` : undefined}
      >
        {selected && <IssueDetail key={`${selected.id}-${selected.status}-${selected.escalated_at}`} issue={selected} />}
      </SidePanel>
    </div>
  );
}

function IssueDetail({ issue }: { issue: any }) {
  const [status, setStatus] = useState<Status>(issue.status === 'open' ? 'in_progress' : issue.status);
  const [resolution, setResolution] = useState<string>(issue.resolution || '');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const update = useAction(
    () => api.updateIssue(issue.id, { status, resolution: resolution.trim() || undefined }),
    { invalidate: [['issues']], success: `${issue.reference} marked ${STATUS_LABEL[status].toLowerCase()}` },
  );
  const escalate = useAction(
    () =>
      api.updateIssue(issue.id, {
        status: issue.status === 'open' ? 'in_progress' : issue.status,
        escalate: true,
        escalation_note: note.trim() || undefined,
      }),
    { invalidate: [['issues']], success: `${issue.reference} sent to the platform team` },
  );

  const submit = () => {
    if ((status === 'resolved' || status === 'closed') && !resolution.trim()) {
      return setError('Say what was done — the reporter sees it in the app.');
    }
    setError(null);
    update.mutate();
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap gap-2">
        <Chip tone={STATUS_TONE[issue.status as Status] || 'neutral'} dot>
          {STATUS_LABEL[issue.status as Status] || titleCase(issue.status)}
        </Chip>
        <Chip tone={SEVERITY_TONE[issue.severity] || 'neutral'}>{titleCase(issue.severity)} severity</Chip>
        <Chip tone="neutral">{CATEGORY_LABEL[issue.category] || titleCase(issue.category)}</Chip>
        {issue.escalated_at && <Chip tone="primary">Escalated {ago(issue.escalated_at)}</Chip>}
      </div>

      <PanelSection title="What they said">
        <div className="whitespace-pre-wrap rounded-xl bg-ink-25 px-4 py-3 text-sm leading-relaxed text-ink-800">{issue.body}</div>
      </PanelSection>

      <PanelSection title="Reporter">
        <InfoRow label="Name">{issue.reporter_name || 'Unknown'}</InfoRow>
        <InfoRow label="Role">{REPORTER_LABEL[issue.reporter_role] || titleCase(issue.reporter_role)}</InfoRow>
        {issue.reporter_email && !/@phone\.local$/.test(issue.reporter_email) && <InfoRow label="Email">{issue.reporter_email}</InfoRow>}
        <InfoRow label="Branch">{issue.branch_name || '—'}</InfoRow>
      </PanelSection>

      {issue.resolution && (issue.status === 'resolved' || issue.status === 'closed') && (
        <PanelSection title="Resolution">
          <div className="whitespace-pre-wrap rounded-xl bg-tint-success px-4 py-3 text-sm text-tint-success-text">{issue.resolution}</div>
          {issue.resolved_at && (
            <div className="mt-1.5 text-[12px] text-ink-500">
              {dateTime(issue.resolved_at)}
              {issue.resolved_by_type === 'platform' ? ' · by the platform team' : ''}
            </div>
          )}
        </PanelSection>
      )}

      <PanelSection title="Update">
        <div className="space-y-4">
          <Field label="Status">
            <Select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
              {(Object.keys(STATUS_LABEL) as Status[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Resolution" hint="What was done. The reporter sees this in the app.">
            <Textarea value={resolution} onChange={(e) => setResolution(e.target.value)} maxLength={2000} placeholder="e.g. Price corrected for Ntinda Bay" />
          </Field>
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex justify-end">
            <Button onClick={submit} loading={update.isPending}>
              Save update
            </Button>
          </div>
        </div>
      </PanelSection>

      <PanelSection title="Escalate to the platform team">
        {issue.escalated_at ? (
          <Notice tone="info">
            Escalated {dateTime(issue.escalated_at)}.{issue.escalation_note ? ` Note: “${issue.escalation_note}”` : ''}
          </Notice>
        ) : (
          <div className="space-y-3">
            <p className="text-[13px] text-ink-500">For problems you can&apos;t fix yourself — a bug in the app, or something only Era92 Carwash can change.</p>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} placeholder="What have you tried? What do you need from them?" className="min-h-20" />
            <div className="flex justify-end">
              <Button variant="secondary" icon={<ArrowUpRight className="size-4" />} onClick={() => escalate.mutate()} loading={escalate.isPending}>
                Escalate
              </Button>
            </div>
          </div>
        )}
      </PanelSection>
    </div>
  );
}
