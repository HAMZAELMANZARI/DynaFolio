import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createIssue,
  deleteAccount,
  fetchAccountIssue,
  fetchAccountOverview,
  getStoredSession,
  loginUser,
  sendAccountMessage,
  signOutUser,
  signupUser,
  updateAccountProfile,
} from '../lib/api';
import { UserContentPanel } from '../components/UserContentPanel';
import type {
  AccountOverviewResponse,
  AuthSession,
  IssueStatus,
  SupportIssueDetail,
  SupportIssueSummary,
} from '../../../shared/types';

interface UserAccountProps {
  onNavigate: (path: string) => void;
  initialMode: 'login' | 'signup';
}

const STATUS_LABEL: Record<IssueStatus, string> = {
  open: 'Open',
  in_progress: 'In progress',
  resolved: 'Resolved',
};

function statusTone(status: IssueStatus): string {
  if (status === 'resolved') return 'bg-success-container text-on-success-container';
  if (status === 'in_progress') return 'bg-light-secondary-container text-light-on-secondary-container';
  return 'bg-light-surface-container-high text-light-on-surface-variant';
}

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

function slugFromEmail(email: string): string {
  return (
    email
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'user'
  );
}

function StatusBadge({ status }: { status: IssueStatus }) {
  return (
    <span
      className={`px-2 py-0.5 rounded-full font-mono text-mono-sm whitespace-nowrap ${statusTone(status)}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export function UserAccount({ onNavigate, initialMode }: UserAccountProps) {
  const [session, setSession] = useState<AuthSession | null>(() => getStoredSession());
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [workspaceTab, setWorkspaceTab] = useState<'content' | 'issues'>('content');
  const [publishRequest, setPublishRequest] = useState(0);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [overview, setOverview] = useState<AccountOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);

  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [creating, setCreating] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SupportIssueDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);

  const [removeAccountOpen, setRemoveAccountOpen] = useState(false);
  const [removeStep, setRemoveStep] = useState<'warning' | 'confirm'>('warning');
  const [removeConfirmText, setRemoveConfirmText] = useState('');
  const [removingAccount, setRemovingAccount] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAccountOverview();
      setOverview(data);
      setNameDraft(data.profile?.display_name || '');
    } catch (err) {
      if (err instanceof Error && /authentication|session/i.test(err.message)) {
        setSession(null);
      }
      setError(err instanceof Error ? err.message : 'Unable to load your account.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (session) void loadOverview();
  }, [session, loadOverview]);

  useEffect(() => {
    if (!session || !selectedId) {
      setDetail(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    fetchAccountIssue(selectedId)
      .then((data) => {
        if (active) setDetail(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load the issue.');
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session, selectedId]);

  function showNotice(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice((current) => (current === message ? null : current)), 3200);
  }

  async function handleAuth(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (authBusy) return;
    setAuthError(null);
    if (mode === 'signup') {
      if (password.length < 8) {
        setAuthError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Passwords do not match.');
        return;
      }
    }
    setAuthBusy(true);
    try {
      if (mode === 'signup') {
        const result = await signupUser({ email, password, displayName });
        setPassword('');
        setConfirmPassword('');
        setMode('login');
        showNotice(`Check ${result.email} for a confirmation link, then sign in.`);
        return;
      }
      const next = await loginUser({ email, password });
      setSession(next);
      setPassword('');
      setConfirmPassword('');
      if (next.role === 'admin') {
        showNotice('Signed in as administrator. Use the Admin CMS for management tools.');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSaveName(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (savingName) return;
    setSavingName(true);
    setError(null);
    try {
      await updateAccountProfile(nameDraft);
      showNotice('Display name updated.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update your profile.');
    } finally {
      setSavingName(false);
    }
  }

  async function handleCreateIssue(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (creating) return;
    if (subject.trim().length < 3) {
      setError('Subject must be at least 3 characters.');
      return;
    }
    if (body.trim().length < 1) {
      setError('Please describe the issue.');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const result = await createIssue({ subject: subject.trim(), body: body.trim() });
      setSubject('');
      setBody('');
      showNotice('Issue submitted. The administrator can now review it.');
      await loadOverview();
      setSelectedId(result.issue.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit your issue.');
    } finally {
      setCreating(false);
    }
  }

  async function handleReply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedId || sending || !reply.trim()) return;
    setSending(true);
    setError(null);
    try {
      await sendAccountMessage(selectedId, reply.trim());
      setReply('');
      const data = await fetchAccountIssue(selectedId);
      setDetail(data);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send your message.');
    } finally {
      setSending(false);
    }
  }

  function handleSignOut() {
    signOutUser();
    setSession(null);
    setOverview(null);
    setDetail(null);
    setSelectedId(null);
    onNavigate('/');
  }

  function handlePublishPortfolio() {
    setWorkspaceTab('content');
    setPublishRequest((count) => count + 1);
  }

  function openRemoveAccount() {
    setRemoveStep('warning');
    setRemoveConfirmText('');
    setError(null);
    setRemoveAccountOpen(true);
  }

  async function handleRemoveAccount() {
    if (removingAccount) return;
    if (removeConfirmText.trim().toUpperCase() !== 'DELETE') {
      setError('Type DELETE to confirm account removal.');
      return;
    }
    setRemovingAccount(true);
    setError(null);
    try {
      await deleteAccount('DELETE');
      signOutUser();
      setSession(null);
      setOverview(null);
      setDetail(null);
      setSelectedId(null);
      setRemoveAccountOpen(false);
      onNavigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove your account.');
    } finally {
      setRemovingAccount(false);
    }
  }

  if (!session) {
    return (
      <div className="bg-light-surface-container-low text-light-on-surface font-body antialiased min-h-screen flex flex-col justify-between p-gutter-lg">
        <header className="max-w-6xl w-full mx-auto flex items-center justify-between gap-gutter-md">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-gutter-xs font-body text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              arrow_back
            </span>
            Back to portfolio
          </button>
          <span className="font-mono text-mono-sm text-light-on-surface-variant">
            Account portal
          </span>
        </header>

        <main className="flex-1 flex items-center justify-center py-section">
          <div className="w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center gap-gutter-sm mb-gutter-xs">
                <span className="w-9 h-9 rounded bg-light-primary text-light-on-primary flex items-center justify-center font-mono text-label-lg">
                  E
                </span>
                <span className="font-mono text-mono-sm text-light-secondary">
                  {mode === 'signup' ? 'Create account' : 'Welcome back'}
                </span>
              </div>
              <h1 className="font-headline text-headline-md text-light-on-surface">
                {mode === 'signup' ? 'Create your account' : 'Sign in'}
              </h1>
              <p className="font-body text-body-md text-light-on-surface-variant">
                {mode === 'signup'
                  ? 'Create an account to report issues and follow their resolution.'
                  : 'Sign in to view your issues and replies from the administrator.'}
              </p>
            </div>

            {authError ? (
              <div
                role="alert"
                className="rounded border border-light-error bg-light-error-container text-light-on-error-container px-gutter-md py-2.5 font-body text-body-sm"
              >
                {authError}
              </div>
            ) : null}

            <form onSubmit={handleAuth} className="flex flex-col gap-gutter-md">
              {mode === 'signup' ? (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Display name (optional)
                  </span>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="How should we address you?"
                    autoComplete="name"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </label>
              ) : null}

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="username"
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Password</span>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-gutter-md pr-10 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </label>

              {mode === 'signup' ? (
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">
                    Confirm password
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                </label>
              ) : null}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-body text-label-lg cursor-pointer"
              >
                {authBusy
                  ? 'Please wait...'
                  : mode === 'signup'
                    ? 'Create account'
                    : 'Sign in'}
              </button>
            </form>

            <div className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-xs">
              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'signup' ? 'login' : 'signup');
                  setAuthError(null);
                }}
                className="font-body text-body-sm text-light-primary hover:underline cursor-pointer text-left"
              >
                {mode === 'signup'
                  ? 'Already have an account? Sign in'
                  : 'New here? Create an account'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/admin/login')}
                className="font-body text-body-sm text-light-on-surface-variant hover:text-light-on-surface cursor-pointer text-left"
              >
                Administrator? Open the admin portal
              </button>
            </div>
          </div>
        </main>

        <footer className="max-w-6xl w-full mx-auto text-center">
          <p className="font-body text-body-sm text-light-on-surface-variant">
            Ehtshamul Portfolio CMS · User account portal
          </p>
        </footer>
      </div>
    );
  }

  const issues = overview?.issues || [];
  const counts = overview?.counts || { open: 0, inProgress: 0, resolved: 0 };
  const portfolioSlug = overview?.profile?.portfolio_slug || slugFromEmail(session.email);
  const authorOf = (authorId: string) => {
    const author = detail?.authors.find((a) => a.id === authorId);
    if (authorId === session.userId) return 'You';
    return author?.display_name || author?.email || 'Support';
  };

  return (
    <div className="bg-light-surface-container-low text-light-on-surface font-body antialiased min-h-screen">
      <header className="bg-light-surface-container-lowest border-b border-light-outline-variant">
        <div className="max-w-6xl mx-auto px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <button type="button" onClick={() => onNavigate('/')} className="inline-flex items-center gap-gutter-xs font-body text-label-lg text-light-on-surface-variant hover:text-light-primary cursor-pointer">
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">arrow_back</span>
              Site
            </button>
            <div>
              <h1 className="font-headline text-headline-md text-light-on-surface">User dashboard</h1>
              <p className="font-body text-body-sm text-light-on-surface-variant">{session.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-gutter-sm">
            {session.role === 'admin' ? (
              <button type="button" onClick={() => onNavigate('/admin')} className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 rounded border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container-low font-body text-label-md cursor-pointer">
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">admin_panel_settings</span>
                Admin panel
              </button>
            ) : null}
            <button type="button" onClick={handleSignOut} className="inline-flex items-center gap-gutter-xs px-gutter-md py-2 rounded text-light-error hover:bg-light-error-container font-body text-label-md cursor-pointer">
              <span className="material-symbols-outlined text-body-md" aria-hidden="true">logout</span>
              Sign out
            </button>
          </div>
        </div>
        <div className="max-w-6xl mx-auto px-gutter-lg pb-gutter-md flex flex-wrap gap-gutter-xs">
          {[
            { id: 'content' as const, icon: 'dashboard', label: 'Content manager' },
            { id: 'issues' as const, icon: 'support_agent', label: 'My issues' },
          ].map((tab) => (
            <button key={tab.id} type="button" onClick={() => setWorkspaceTab(tab.id)} className={`inline-flex items-center gap-gutter-xs px-3 py-2 rounded font-body text-label-lg cursor-pointer ${workspaceTab === tab.id ? 'bg-light-surface-container-low text-light-primary' : 'text-light-on-surface-variant hover:bg-light-surface-container-low'}`}>
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-gutter-lg flex flex-col gap-gutter-lg">
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <button
            type="button"
            onClick={handlePublishPortfolio}
            className="group flex flex-col items-start gap-gutter-xs rounded-md border border-light-primary bg-light-primary text-light-on-primary p-gutter-md text-left hover:bg-light-primary-container transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">add_box</span>
            <span className="font-body text-label-lg">Publish portfolio</span>
            <span className="font-body text-body-sm opacity-80">Create a new project entry</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/portfolios')}
            className="group flex flex-col items-start gap-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md text-left hover:bg-light-surface-container-low transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">travel_explore</span>
            <span className="font-body text-label-lg text-light-on-surface">View portfolios</span>
            <span className="font-body text-body-sm text-light-on-surface-variant">Browse the community directory</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate(`/u/${portfolioSlug}`)}
            className="group flex flex-col items-start gap-gutter-xs rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md text-left hover:bg-light-surface-container-low transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-lg text-light-primary" aria-hidden="true">person</span>
            <span className="font-body text-label-lg text-light-on-surface">View my portfolio</span>
            <span className="font-body text-body-sm text-light-on-surface-variant truncate">/u/{portfolioSlug}</span>
          </button>
          <button
            type="button"
            onClick={openRemoveAccount}
            className="group flex flex-col items-start gap-gutter-xs rounded-md border border-light-error bg-light-error-container p-gutter-md text-left hover:opacity-90 transition-opacity cursor-pointer"
          >
            <span className="material-symbols-outlined text-title-lg text-light-error" aria-hidden="true">person_remove</span>
            <span className="font-body text-label-lg text-light-on-error-container">Remove account</span>
            <span className="font-body text-body-sm text-light-on-error-container/80">Permanently delete your account</span>
          </button>
        </section>

        {notice ? (
          <div
            role="status"
            className="rounded border border-success/30 bg-success-container text-on-success-container px-gutter-md py-2.5 font-body text-body-sm"
          >
            {notice}
          </div>
        ) : null}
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

        {workspaceTab === 'content' ? (
          <UserContentPanel
            onToast={showNotice}
            publishToken={publishRequest}
            onPublishHandled={() => setPublishRequest(0)}
          />
        ) : null}

        {workspaceTab === 'issues' ? (
        <>
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
          {[
            { label: 'Open', value: counts.open, tone: 'text-light-primary' },
            { label: 'In progress', value: counts.inProgress, tone: 'text-light-secondary' },
            { label: 'Resolved', value: counts.resolved, tone: 'text-success' },
          ].map((card) => (
            <div key={card.label} className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md">
              <p className="font-body text-label-md text-light-on-surface-variant">{card.label}</p>
              <p className={`font-headline text-headline-lg tabular-nums ${card.tone}`}>{card.value}</p>
            </div>
          ))}
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.25fr] gap-gutter-lg items-start">
          <div className="flex flex-col gap-gutter-lg">
            <form
              onSubmit={handleSaveName}
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm"
            >
              <h2 className="font-headline text-title-lg text-light-on-surface">Profile</h2>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Display name</span>
                <div className="flex gap-gutter-sm">
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    placeholder="Your name"
                    className="flex-1 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingName}
                    className="px-gutter-md py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low disabled:opacity-60 font-body text-label-md cursor-pointer"
                  >
                    {savingName ? 'Saving...' : 'Save'}
                  </button>
                </div>
              </label>
            </form>

            <form
              onSubmit={handleCreateIssue}
              className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm"
            >
              <h2 className="font-headline text-title-lg text-light-on-surface">Report an issue</h2>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Subject</span>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Brief summary"
                  maxLength={200}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-body text-label-md text-light-on-surface">Description</span>
                <textarea
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Describe what happened and what you expected."
                  rows={5}
                  maxLength={5000}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none resize-y"
                />
              </label>
              <button
                type="submit"
                disabled={creating}
                className="self-start inline-flex items-center gap-gutter-xs px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-body text-label-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                  send
                </span>
                {creating ? 'Submitting...' : 'Submit issue'}
              </button>
            </form>

            <section className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-headline text-title-lg text-light-on-surface">My issues</h2>
                <span className="font-mono text-mono-sm text-light-on-surface-variant">
                  {issues.length} total
                </span>
              </div>
              {loading ? (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg text-center font-body text-body-md text-light-on-surface-variant">
                  Loading issues...
                </div>
              ) : issues.length === 0 ? (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg text-center font-body text-body-md text-light-on-surface-variant">
                  You have not reported any issues yet.
                </div>
              ) : (
                <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md divide-y divide-light-outline-variant">
                  {issues.map((issue: SupportIssueSummary) => (
                    <button
                      key={issue.id}
                      type="button"
                      onClick={() => setSelectedId(issue.id)}
                      className={`w-full text-left p-gutter-md flex flex-col gap-gutter-xs hover:bg-light-surface-container-low transition-colors cursor-pointer ${
                        selectedId === issue.id ? 'bg-light-surface-container-low' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-gutter-sm">
                        <span className="font-body text-body-md text-light-on-surface">
                          {issue.subject}
                        </span>
                        <StatusBadge status={issue.status} />
                      </div>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant">
                        Updated {formatDate(issue.updated_at)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md min-h-[24rem]">
            {!selectedId ? (
              <div className="flex-1 flex items-center justify-center text-center">
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Select an issue to view the conversation and the administrator&rsquo;s solution.
                </p>
              </div>
            ) : detailLoading ? (
              <p className="font-body text-body-md text-light-on-surface-variant">
                Loading conversation...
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
                    <StatusBadge status={detail.issue.status} />
                  </div>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    Opened {formatDate(detail.issue.created_at)}
                  </span>
                </div>

                <div className="flex flex-col gap-gutter-sm">
                  {detail.messages.map((message) => {
                    const isAdmin = message.author_id !== session.userId;
                    return (
                      <div
                        key={message.id}
                        className={`rounded-md border p-gutter-md flex flex-col gap-gutter-xs ${
                          message.is_solution
                            ? 'border-success bg-success-container/40'
                            : isAdmin
                              ? 'border-light-outline-variant bg-light-surface-container-low'
                              : 'border-light-outline-variant bg-light-surface-container-lowest'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-gutter-sm">
                          <span className="font-body text-label-md text-light-on-surface">
                            {authorOf(message.author_id)}
                          </span>
                          {isAdmin ? (
                            <span className="font-mono text-mono-sm text-light-secondary">
                              Administrator
                            </span>
                          ) : null}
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
                    <p className="font-body text-body-md text-light-on-surface-variant whitespace-pre-wrap">
                      {detail.issue.body}
                    </p>
                  ) : null}
                </div>

                {detail.issue.status === 'resolved' ? (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    This issue is resolved. If you need more help, open a new issue.
                  </p>
                ) : (
                  <form onSubmit={handleReply} className="flex flex-col gap-gutter-sm">
                    <label className="flex flex-col gap-gutter-xs">
                      <span className="font-body text-label-md text-light-on-surface">
                        Add a reply
                      </span>
                      <textarea
                        required
                        value={reply}
                        onChange={(e) => setReply(e.target.value)}
                        rows={3}
                        maxLength={5000}
                        placeholder="Add more details or ask a follow-up question."
                        className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none resize-y"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={sending}
                      className="self-start inline-flex items-center gap-gutter-xs px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-body text-label-lg cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                        reply
                      </span>
                      {sending ? 'Sending...' : 'Send reply'}
                    </button>
                  </form>
                )}
              </>
            )}
          </section>
        </div>
        </>
        ) : null}
      </main>

      {removeAccountOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-account-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-gutter-md"
          onClick={() => { if (!removingAccount) setRemoveAccountOpen(false); }}
        >
          <div
            className="w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md"
            onClick={(e) => e.stopPropagation()}
          >
            {removeStep === 'warning' ? (
              <>
                <div className="flex items-start gap-gutter-sm">
                  <span className="material-symbols-outlined text-headline-md text-light-error" aria-hidden="true">person_remove</span>
                  <div>
                    <h2 id="remove-account-title" className="font-headline text-title-lg text-light-on-surface">
                      Remove your account?
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant mt-gutter-xs">
                      This permanently deletes your profile, portfolio projects, blog posts, technical stack, contact messages, and support issues. This action cannot be undone.
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm">
                  <button
                    type="button"
                    onClick={() => setRemoveAccountOpen(false)}
                    className="px-gutter-lg py-2 rounded border border-light-outline-variant font-body text-label-lg cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setRemoveStep('confirm')}
                    className="inline-flex items-center gap-gutter-xs px-gutter-lg py-2 rounded bg-light-error text-light-on-error font-body text-label-lg cursor-pointer hover:opacity-90"
                  >
                    Next
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">arrow_forward</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-col gap-gutter-xs">
                  <h2 id="remove-account-title" className="font-headline text-title-lg text-light-on-surface">
                    Confirm account removal
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Type <span className="font-mono text-mono-sm text-light-on-surface">DELETE</span> to permanently remove <span className="font-semibold text-light-on-surface">{session.email}</span>.
                  </p>
                </div>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-body text-label-md text-light-on-surface">Confirmation</span>
                  <input
                    type="text"
                    value={removeConfirmText}
                    onChange={(e) => setRemoveConfirmText(e.target.value)}
                    placeholder="DELETE"
                    autoFocus
                    disabled={removingAccount}
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface placeholder:text-light-outline focus:border-light-error focus:ring-1 focus:ring-light-error focus:outline-none"
                  />
                </label>
                <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm">
                  <button
                    type="button"
                    onClick={() => setRemoveStep('warning')}
                    disabled={removingAccount}
                    className="px-gutter-lg py-2 rounded border border-light-outline-variant font-body text-label-lg cursor-pointer disabled:opacity-60"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveAccount}
                    disabled={removingAccount || removeConfirmText.trim().toUpperCase() !== 'DELETE'}
                    className="px-gutter-lg py-2 rounded bg-light-error text-light-on-error font-body text-label-lg cursor-pointer hover:opacity-90 disabled:opacity-60"
                  >
                    {removingAccount ? 'Removing...' : 'Delete account permanently'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
