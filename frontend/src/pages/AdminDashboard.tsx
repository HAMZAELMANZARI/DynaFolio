import { useCallback, useEffect, useState } from 'react';
import { clearStoredSession, fetchSupportSummary, getStoredSession } from '../lib/api';
import { AdminIssuesPanel } from '../components/AdminIssuesPanel';
import { TeamPanel } from '../components/TeamPanel';
import type { SupportSummary } from '../../../shared/types';

type DashboardTab = 'team' | 'issues';

interface AdminDashboardProps {
  onNavigate: (path: string) => void;
}

const EMPTY_SUMMARY: SupportSummary = {
  totalUsers: 0,
  newUsers7d: 0,
  openIssues: 0,
  resolvedIssues: 0,
};

export function AdminDashboard({ onNavigate }: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('team');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [summary, setSummary] = useState<SupportSummary>(EMPTY_SUMMARY);
  const [teamFocusSignal, setTeamFocusSignal] = useState(0);
  const [issuesRefreshSignal, setIssuesRefreshSignal] = useState(0);

  const session = getStoredSession();

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 3200);
  }, []);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSupportSummary();
      setSummary(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load admin data.';
      setError(message);
      if (message.toLowerCase().includes('session') || message.toLowerCase().includes('auth')) {
        clearStoredSession();
        onNavigate('/admin/login');
      }
    } finally {
      setLoading(false);
    }
  }, [onNavigate]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  function handleSignOut() {
    clearStoredSession();
    onNavigate('/admin/login');
  }

  return (
    <div className="bg-light-surface text-light-on-surface font-body antialiased min-h-screen flex flex-col lg:flex-row">
      <aside className="w-full lg:w-60 lg:min-h-screen bg-light-surface-container-lowest border-b lg:border-b-0 lg:border-r border-light-outline-variant flex flex-col justify-between shrink-0">
        <div className="p-gutter-lg flex flex-col gap-gutter-xl">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="w-8 h-8 rounded bg-light-primary text-light-on-primary flex items-center justify-center font-mono text-label-md">E</span>
              <div>
                <p className="font-headline text-title-md text-light-on-surface">Admin Panel</p>
                <p className="font-mono text-mono-sm text-light-on-surface-variant">Team & Issues</p>
              </div>
            </div>
            <div className="flex lg:hidden items-center gap-gutter-xs">
              <button type="button" onClick={() => onNavigate('/')} className="px-2.5 py-1.5 rounded border border-light-outline-variant text-light-on-surface-variant font-body text-label-md cursor-pointer">Site</button>
              <button type="button" onClick={handleSignOut} className="px-2.5 py-1.5 rounded text-light-error hover:bg-light-error-container font-body text-label-md cursor-pointer">Sign out</button>
            </div>
          </div>

          <nav aria-label="Admin sections" className="flex lg:flex-col gap-gutter-xs overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('team')}
              className={`shrink-0 flex items-center gap-gutter-sm px-3 py-2.5 rounded font-body text-label-lg text-left transition-colors duration-state-change ease-out cursor-pointer ${activeTab === 'team' ? 'bg-light-surface-container-low text-light-primary' : 'text-light-on-surface-variant hover:bg-light-surface-container-low'}`}
            >
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">group</span>
              <span>Team</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('issues')}
              className={`shrink-0 flex items-center gap-gutter-sm px-3 py-2.5 rounded font-body text-label-lg text-left transition-colors duration-state-change ease-out cursor-pointer ${activeTab === 'issues' ? 'bg-light-surface-container-low text-light-primary' : 'text-light-on-surface-variant hover:bg-light-surface-container-low'}`}
            >
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">support_agent</span>
              <span>Issues</span>
            </button>
          </nav>
        </div>

        <div className="hidden lg:flex p-gutter-lg border-t border-light-outline-variant flex-col gap-gutter-xs">
          <p className="px-3 py-1 font-mono text-mono-sm text-light-on-surface-variant truncate">{session?.email || 'Administrator'}</p>
          <button type="button" onClick={() => onNavigate('/')} className="flex items-center gap-gutter-sm px-3 py-2 rounded text-light-on-surface-variant hover:bg-light-surface-container-low font-body text-label-lg transition-colors duration-state-change ease-out text-left cursor-pointer">
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">open_in_new</span>
            <span>View live site</span>
          </button>
          <button type="button" onClick={handleSignOut} className="flex items-center gap-gutter-sm px-3 py-2 rounded text-light-error hover:bg-light-error-container font-body text-label-lg transition-colors duration-state-change ease-out text-left cursor-pointer">
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">logout</span>
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-light-surface-container-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <div>
            <h1 className="font-headline text-headline-md text-light-on-surface">Admin management</h1>
            <p className="font-body text-body-sm text-light-on-surface-variant">Manage team access and resolve user support issues.</p>
          </div>
          <div className="flex items-center gap-gutter-md">
            {activeTab === 'team' ? (
              <button
                type="button"
                onClick={() => { setActiveTab('team'); setTeamFocusSignal((n) => n + 1); }}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">person_add</span>
                <span className="font-body text-label-lg">Invite member</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => { setIssuesRefreshSignal((n) => n + 1); void loadSummary(); }}
                className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-out whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">refresh</span>
                <span className="font-body text-label-lg">Refresh</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-gutter-lg flex flex-col gap-gutter-xl max-w-6xl w-full mx-auto">
          {toast ? (
            <div role="status" className="rounded border border-success/30 bg-success-container text-on-success-container px-gutter-md py-2.5 flex items-center justify-between gap-gutter-sm font-body text-body-sm">
              <span>{toast}</span>
              <button type="button" onClick={() => setToast(null)} className="text-on-success-container hover:underline font-body text-label-md cursor-pointer">Dismiss</button>
            </div>
          ) : null}
          {error ? (
            <div role="alert" className="rounded border border-light-error bg-light-error-container text-light-on-error-container px-gutter-md py-2.5 flex items-center justify-between gap-gutter-sm font-body text-body-sm">
              <span>{error}</span>
              <button type="button" onClick={() => setError(null)} className="underline font-body text-label-md cursor-pointer">Close</button>
            </div>
          ) : null}

          <section aria-label="Admin overview metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
            {[
              { label: 'Team members', value: summary.totalUsers, note: `${summary.newUsers7d} new (7d)`, tone: 'text-light-on-surface' },
              { label: 'Open issues', value: summary.openIssues, note: 'Needs attention', tone: 'text-light-primary' },
              { label: 'Resolved issues', value: summary.resolvedIssues, note: 'Closed', tone: 'text-success' },
              { label: 'Admin scope', value: '2', note: 'Team & Issues only', tone: 'text-light-secondary' },
            ].map((card) => (
              <article key={card.label} className="h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface-variant">{card.label}</span>
                <p className={`font-headline text-headline-lg tabular-nums ${card.tone}`}>{card.value}</p>
                <span className="font-mono text-mono-sm text-light-on-surface-variant">{card.note}</span>
              </article>
            ))}
          </section>

          {loading ? (
            <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-md">
              {[1, 2, 3].map((row) => <div key={row} className="h-10 bg-light-surface-container-low rounded animate-pulse" />)}
            </div>
          ) : null}

          {activeTab === 'team' ? <TeamPanel onToast={showToast} focusSignal={teamFocusSignal} /> : null}
          {activeTab === 'issues' ? <AdminIssuesPanel onToast={showToast} refreshSignal={issuesRefreshSignal} /> : null}
        </main>
      </div>
    </div>
  );
}
