'use client';
/* eslint-disable @typescript-eslint/no-explicit-any -- API rows are untyped JSON, as in the reference page */

import { useMemo, useState } from 'react';
import { LifeBuoy } from 'lucide-react';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/query';
import { ago, dateTime } from '@/lib/format';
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
  SearchInput,
  Segmented,
  SidePanel,
  Skeleton,
  Tabs,
  Textarea,
} from '@/components/ui';
import {
  ISSUE_STATUS,
  ROLE_WORD,
  categoryLabel,
  issueStatus,
  severityMeta,
  type IssueStatus,
} from '@/features/platform/meta';

type Tab = 'active' | IssueStatus | 'all';

/** Problems reported by anyone in any organisation. The platform team is the last stop. */
export default function SupportInbox() {
  const issues = useApi<any[]>(['issues', 'all'], () => api.listIssues(), { poll: 60_000 });
  const [tab, setTab] = useState<Tab>('active');
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<any | null>(null);

  const all = useMemo(() => issues.data || [], [issues.data]);
  const counts = useMemo(() => {
    const c: Record<string, number> = { open: 0, in_progress: 0, resolved: 0, closed: 0 };
    for (const i of all) c[i.status] = (c[i.status] || 0) + 1;
    return c;
  }, [all]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return all.filter((i) => {
      if (tab === 'active' && !(i.status === 'open' || i.status === 'in_progress')) return false;
      if (tab !== 'active' && tab !== 'all' && i.status !== tab) return false;
      if (!needle) return true;
      return [i.reference, i.subject, i.body, i.org_name, i.branch_name, i.reporter_name].some((v) =>
        String(v || '').toLowerCase().includes(needle),
      );
    });
  }, [all, tab, q]);

  const escalated = all.filter((i) => i.escalated_at && (i.status === 'open' || i.status === 'in_progress')).length;

  return (
    <div>
      <PageHeader
        title="Support inbox"
        sub="Problems reported by staff and customers in every organisation"
        actions={<SearchInput value={q} onChange={setQ} placeholder="Search reference, subject, organisation" className="w-80" />}
      />

      {escalated > 0 && (
        <div className="mb-4">
          <Notice tone="warning">
            {escalated} report{escalated === 1 ? ' was' : 's were'} escalated by an org admin who could not fix it — they are at the
            top of the list.
          </Notice>
        </div>
      )}

      <Card>
        <div className="px-5 pt-4">
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'active', label: 'Needs attention', count: counts.open + counts.in_progress },
              { value: 'open', label: ISSUE_STATUS.open.label, count: counts.open },
              { value: 'in_progress', label: ISSUE_STATUS.in_progress.label, count: counts.in_progress },
              { value: 'resolved', label: ISSUE_STATUS.resolved.label, count: counts.resolved },
              { value: 'closed', label: ISSUE_STATUS.closed.label, count: counts.closed },
              { value: 'all', label: 'All', count: all.length },
            ]}
          />
        </div>
        {issues.error ? (
          <ErrorState error={issues.error} onRetry={issues.refetch} />
        ) : issues.isLoading ? (
          <div className="space-y-2 px-5 pb-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : (
          <DataTable
            rows={rows}
            rowKey={(r) => r.id}
            onRowClick={setSelected}
            empty={<EmptyState icon={<LifeBuoy className="size-6" />} title="Nothing here" sub="No reports with this status." />}
            columns={[
              {
                key: 'subject',
                header: 'Report',
                render: (r) => (
                  <div className="min-w-0 max-w-md">
                    <div className="flex items-center gap-2">
                      <span className="text-[12px] font-bold text-ink-500 tnum">{r.reference}</span>
                      {r.escalated_at && <Chip tone="warning">Escalated</Chip>}
                    </div>
                    <div className="truncate font-semibold text-ink-900">{r.subject}</div>
                    <div className="truncate text-[12px] text-ink-500">{r.body}</div>
                  </div>
                ),
              },
              {
                key: 'org',
                header: 'Organisation',
                render: (r) => (
                  <div>
                    <div className="font-semibold">{r.org_name || '—'}</div>
                    {r.branch_name && <div className="text-[12px] text-ink-500">{r.branch_name}</div>}
                  </div>
                ),
              },
              {
                key: 'who',
                header: 'Reported by',
                render: (r) => (
                  <div>
                    <div>{r.reporter_name || '—'}</div>
                    <div className="text-[12px] text-ink-500">{ROLE_WORD[r.reporter_role] || r.reporter_role || ''}</div>
                  </div>
                ),
              },
              { key: 'cat', header: 'Type', render: (r) => categoryLabel(r.category) },
              {
                key: 'sev',
                header: 'Urgency',
                sort: (r) => ['low', 'normal', 'high', 'blocking'].indexOf(r.severity),
                render: (r) => <Chip tone={severityMeta(r.severity).tone}>{severityMeta(r.severity).label}</Chip>,
              },
              {
                key: 'status',
                header: 'Status',
                render: (r) => (
                  <Chip tone={issueStatus(r.status).tone} dot>
                    {issueStatus(r.status).label}
                  </Chip>
                ),
              },
              {
                key: 'when',
                header: 'Reported',
                align: 'right',
                sort: (r) => String(r.created_at),
                render: (r) => <span className="text-ink-600">{ago(r.created_at)}</span>,
              },
            ]}
          />
        )}
      </Card>

      {selected && <TriagePanel key={selected.id} issue={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function TriagePanel({ issue, onClose }: { issue: any; onClose: () => void }) {
  const [status, setStatus] = useState<IssueStatus>(issue.status === 'open' ? 'in_progress' : issue.status);
  const [resolution, setResolution] = useState(issue.resolution || '');
  const [error, setError] = useState<string | null>(null);
  const save = useAction(
    (d: { status: IssueStatus; resolution?: string }) => api.updateIssue(issue.id, d),
    {
      invalidate: [['issues'], ['platform-stats']],
      success: (r: any) =>
        r?.status === 'resolved' || r?.status === 'closed'
          ? 'Saved. The person who reported it will see the outcome.'
          : 'Report updated',
      onSuccess: onClose,
    },
  );
  const closing = status === 'resolved' || status === 'closed';

  const submit = () => {
    if (closing && resolution.trim().length < 3) {
      return setError('Say what was done — this is what the person who reported it will see.');
    }
    setError(null);
    save.mutate({ status, resolution: resolution.trim() || undefined });
  };

  const sev = severityMeta(issue.severity);
  const st = issueStatus(issue.status);

  return (
    <SidePanel
      open
      onClose={onClose}
      width={540}
      title={issue.subject}
      sub={
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-bold tnum">{issue.reference}</span>
          <Chip tone={st.tone} dot>
            {st.label}
          </Chip>
          <Chip tone={sev.tone}>{sev.label}</Chip>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={save.isPending}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[13px]">
          <Meta label="Organisation" value={issue.org_name || '—'} />
          <Meta label="Branch" value={issue.branch_name || '—'} />
          <Meta label="Reported by" value={`${issue.reporter_name || '—'}${issue.reporter_role ? ` · ${ROLE_WORD[issue.reporter_role] || issue.reporter_role}` : ''}`} />
          <Meta label="Email" value={issue.reporter_email && !/@(phone|walkin)\.local$/i.test(issue.reporter_email) ? issue.reporter_email : '—'} />
          <Meta label="Type" value={categoryLabel(issue.category)} />
          <Meta label="Reported" value={dateTime(issue.created_at)} />
        </dl>

        <div>
          <div className="mb-1.5 text-[13px] font-semibold text-ink-700">What they said</div>
          <div className="whitespace-pre-wrap rounded-xl bg-ink-25 p-4 text-[14px] leading-relaxed text-ink-800">{issue.body}</div>
        </div>

        {issue.escalated_at && (
          <Notice tone="warning">
            Escalated by their org admin {ago(issue.escalated_at)}.
            {issue.escalation_note ? ` Note: ${issue.escalation_note}` : ''}
          </Notice>
        )}

        {issue.resolved_at && (
          <Notice tone="success">
            Closed {ago(issue.resolved_at)}
            {issue.resolved_by_type === 'staff' ? ' by their org admin' : issue.resolved_by_type === 'platform' ? ' by the platform team' : ''}.
          </Notice>
        )}

        <div className="border-t border-line-soft pt-5">
          <div className="mb-2 text-[13px] font-semibold text-ink-700">Status</div>
          <Segmented<IssueStatus>
            value={status}
            onChange={setStatus}
            options={(Object.keys(ISSUE_STATUS) as IssueStatus[]).map((k) => ({ value: k, label: ISSUE_STATUS[k].label }))}
          />
        </div>
        <Field
          label={closing ? 'What was done' : 'Note for the reporter (optional)'}
          hint="The person who reported it sees this."
        >
          <Textarea
            value={resolution}
            className="min-h-32"
            placeholder={closing ? 'e.g. Fixed the price for Saloon at Ntinda — it now shows UGX 15,000.' : ''}
            onChange={(e) => setResolution(e.target.value)}
          />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </SidePanel>
  );
}

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] font-semibold text-ink-500">{label}</dt>
      <dd className="truncate text-ink-800">{value}</dd>
    </div>
  );
}
