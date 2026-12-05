import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  fetchAdminIssue,
  fetchAdminIssues,
  fetchSupportSummary,
  replyToIssue,
  updateIssue,
} from '../lib/api';
import type {
  IssuePriority,
  IssueStatus,
  SupportIssueDetail,
  SupportIssueSummary,
  SupportSummary,
} from '../../../shared/types';

interface AdminIssuesPanelProps {
  onToast: (message: string) => void;
  refreshSignal: number;
}

type IssueFilter = 'all' | IssueStatus;

const STATUS_LABEL: Record<IssueStatus, string> = {
  open: 'Open',
  in_progress: 'In progress',
  resolved: 'Resolved',
};

const STATUS_OPTIONS: Array<{ value: IssueFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'resolved', label: 'Resolved' },
];

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusTone(status: IssueStatus): string {
  if (status === 'resolved') return 'bg-success-container text-on-success-container';
  if (status === 'in_progress') return 'bg-light-secondary-container text-light-on-secondary-container';
  return 'bg-light-surface-container-high text-light-on-surface-variant';
}

function SummaryCard({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
      <p className="font-body text-label-md text-light-on-surface-variant">{label}</p>
      <p className={`font-headline text-headline-lg tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

export function AdminIssuesPanel({ onToast, refreshSignal }: AdminIssuesPanelProps) {
  const [summary, setSummary] = useState<SupportSummary | null>(null);
  const [issues, setIssues] = useState<SupportIssueSummary[]>([]);
  const [filter, setFilter] = useState<IssueFilter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SupportIssueDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [reply, setReply] = useState('');
  const [isSolution, setIsSolution] = useState(false);
  const [sending, setSending] = useState(false);
  const [updating, setUpdating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [summaryData, issueData] = await Promise.all([
        fetchSupportSummary(),
        fetchAdminIssues(filter),
      ]);
      setSummary(summaryData);
      setIssues(issueData.issues);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load support data.');
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load, refreshSignal]);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    try {
      const data = await fetchAdminIssue(id);
      setDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load the issue.');
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
    else setDetail(null);
  }, [selectedId, loadDetail]);

  async function handleReply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedId || sending || !reply.trim()) return;
    setSending(true);
    setError(null);
    try {
      await replyToIssue(selectedId, reply.trim(), isSolution);
      setReply('');
      setIsSolution(false);
      onToast('Reply sent.');
      await Promise.all([load(), loadDetail(selectedId)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send the reply.');
    } finally {
      setSending(false);
    }
  }

  async function handleUpdate(patch: { status?: IssueStatus; priority?: IssuePriority }) {
    if (!selectedId || updating) return;
    setUpdating(true);
    setError(null);
    try {
      await updateIssue(selectedId, patch);
      onToast('Issue updated.');
      await Promise.all([load(), loadDetail(selectedId)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update the issue.');
    } finally {
      setUpdating(false);
    }
  }

  const authorOf = (authorId: string) => {
    const author = detail?.authors.find((a) => a.id === authorId);
    const ownerId = detail?.issue.user_id;
    if (ownerId && authorId === ownerId) {
      return detail?.issue.user_name || detail?.issue.user_email || 'Member';
    }
    return author?.display_name || author?.email || 'Administrator';
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md">
          <h2 className="font-headline text-title-lg text-light-on-surface">Support overview</h2>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            Live counts
          </span>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <SummaryCard
            label="Total users"
            value={summary?.totalUsers ?? 0}
            tone="text-light-on-surface"
          />
          <SummaryCard
            label="New users (7d)"
            value={summary?.newUsers7d ?? 0}
            tone="text-light-primary"
          />
          <SummaryCard
            label="Open / in progress"
            value={summary?.openIssues ?? 0}
            tone="text-light-secondary"
          />
          <SummaryCard
            label="Resolved"
            value={summary?.resolvedIssues ?? 0}
            tone="text-success"
          />
        </div>
      </section>

      {error ? (
        <div
          role="alert"
          className="rounded border border-light-error bg-light-error-container text-light-on-error-container px-gutter-md py-2.5 flex items-center justify-between gap-gutter-sm font-body text-body-sm"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="underline font-body text-label-md cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.3fr] gap-gutter-lg items-start">
        <section className="flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center gap-gutter-xs">
            {STATUS_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                className={`px-3 py-1.5 rounded-full font-body text-label-md transition-colors cursor-pointer ${
                  filter === option.value
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg text-center font-body text-body-md text-light-on-surface-variant">
              Loading issues...
            </div>
          ) : issues.length === 0 ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg text-center font-body text-body-md text-light-on-surface-variant">
              No issues in this view.
            </div>
          ) : (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md divide-y divide-light-outline-variant">
              {issues.map((issue) => (
                <button
                  key={issue.id}
                  type="button"
                  onClick={() => setSelectedId(issue.id)}
                  className={`w-full text-left p-gutter-md flex flex-col gap-1 hover:bg-light-surface-container-low transition-colors cursor-pointer ${
                    selectedId === issue.id ? 'bg-light-surface-container-low' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <span className="font-body text-body-md text-light-on-surface">
                      {issue.subject}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-mono text-mono-sm whitespace-nowrap ${statusTone(issue.status)}`}
                    >
                      {STATUS_LABEL[issue.status]}
                    </span>
                  </div>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                    {issue.user_name || issue.user_email || issue.user_id}
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    Updated {formatDate(issue.updated_at)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md min-h-[24rem]">
          {!selectedId ? (
            <div className="flex-1 flex items-center justify-center text-center">
              <p className="font-body text-body-md text-light-on-surface-variant">
                Select an issue to read the member&rsquo;s report and provide a solution.
              </p>
            </div>
          ) : detailLoading && !detail ? (
            <p className="font-body text-body-md text-light-on-surface-variant">
              Loading issue...
            </p>
          ) : !detail ? (
            <p className="font-body text-body-md text-light-on-surface-variant">
              Issue could not be loaded.
            </p>
          ) : (
            <>
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <h2 className="font-headline text-title-lg text-light-on-surface">
                    {detail.issue.subject}
                  </h2>
                  <span
                    className={`px-2 py-0.5 rounded-full font-mono text-mono-sm ${statusTone(detail.issue.status)}`}
                  >
                    {STATUS_LABEL[detail.issue.status]}
                  </span>
                </div>
                <span className="font-mono text-mono-sm text-light-on-surface-variant">
                  {detail.issue.user_name || 'Member'} · {detail.issue.user_email}
                </span>
                <span className="font-mono text-mono-sm text-light-on-surface-variant">
                  Opened {formatDate(detail.issue.created_at)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">Status</span>
                  <select
                    value={detail.issue.status}
                    disabled={updating}
                    onChange={(e) => void handleUpdate({ status: e.target.value as IssueStatus })}
                    className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-body text-body-md text-light-on-surface disabled:opacity-60 focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In progress</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">Priority</span>
                  <select
                    value={detail.issue.priority}
                    disabled={updating}
                    onChange={(e) =>
                      void handleUpdate({ priority: e.target.value as IssuePriority })
                    }
                    className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-body text-body-md text-light-on-surface disabled:opacity-60 focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                  </select>
                </label>
              </div>

              <div className="flex flex-col gap-gutter-sm">
                {detail.messages.map((message) => {
                  const fromMember = message.author_id === detail.issue.user_id;
                  return (
                    <div
                      key={message.id}
                      className={`rounded-md border p-gutter-md flex flex-col gap-gutter-xs ${
                        message.is_solution
                          ? 'border-success bg-success-container/40'
                          : fromMember
                            ? 'border-light-outline-variant bg-light-surface-container-lowest'
                            : 'border-light-outline-variant bg-light-surface-container-low'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-gutter-sm">
                        <span className="font-body text-label-md text-light-on-surface">
                          {authorOf(message.author_id)}
                        </span>
                        {fromMember ? (
                          <span className="font-mono text-mono-sm text-light-on-surface-variant">
                            Member
                          </span>
                        ) : (
                          <span className="font-mono text-mono-sm text-light-secondary">
                            Administrator
                          </span>
                        )}
                        {message.is_solution ? (
                          <span className="font-mono text-mono-sm text-success font-semibold">
                            Solution
                          </span>
                        ) : null}
                        <span className="font-mono text-mono-sm text-light-on-surface-variant ml-auto">
                          {formatDate(message.created_at)}
                        </span>
                      </div>
                      <p className="font-body text-body-md text-light-on-surface whitespace-pre-wrap">
                        {message.body}
                      </p>
                    </div>
                  );
                })}
                {detail.messages.length === 0 ? (
                  <p className="font-body text-body-md text-light-on-surface whitespace-pre-wrap">
                    {detail.issue.body}
                  </p>
                ) : null}
              </div>

              <form onSubmit={handleReply} className="flex flex-col gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Reply to member
                  </span>
                  <textarea
                    required
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    rows={4}
                    maxLength={5000}
                    placeholder="Explain the cause and the solution."
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none resize-y"
                  />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <label className="inline-flex items-center gap-gutter-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isSolution}
                      onChange={(e) => setIsSolution(e.target.checked)}
                      className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                    />
                    <span className="font-body text-body-sm text-light-on-surface-variant">
                      Mark as solution and resolve issue
                    </span>
                  </label>
                  <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-body text-label-lg cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      send
                    </span>
                    {sending ? 'Sending...' : 'Send reply'}
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
