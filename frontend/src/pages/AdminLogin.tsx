import { useEffect, useState, type FormEvent } from 'react';
import { acceptInvitation, fetchAuthStatus, loginAdmin, setupAdminAccount } from '../lib/api';

interface AdminLoginProps {
  onNavigate: (path: string) => void;
}

export function AdminLogin({ onNavigate }: AdminLoginProps) {
  const [inviteToken] = useState(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const token = hashParams.get('invite') || '';
    if (token) window.history.replaceState(null, '', window.location.pathname);
    return token;
  });
  const inviteMode = inviteToken.length > 0;
  const [email, setEmail] = useState('admin@ehtshamul.dev');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepSession, setKeepSession] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (inviteMode) {
      setLoadingStatus(false);
      return () => {
        active = false;
      };
    }
    fetchAuthStatus()
      .then((status) => {
        if (!active) return;
        setNeedsSetup(status.needsSetup);
        if (status.adminEmail) {
          setEmail(status.adminEmail);
        }
      })
      .catch(() => {
        // Fallback to standard login state if status check fails
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting || loadingStatus) return;
    setError(null);

    if (inviteMode) {
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      try {
        const session = await acceptInvitation({ token: inviteToken, password });
        onNavigate(session.role === 'admin' ? '/admin' : '/account');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to accept invitation.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (needsSetup) {
      if (password.length < 8) {
        setError('Admin password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      setSubmitting(true);
      try {
        await setupAdminAccount({ email, password, keepSession });
        onNavigate('/admin');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to claim admin account.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSubmitting(true);
    try {
      await loginAdmin({ email, password, keepSession });
      onNavigate('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-light-surface-container-low text-light-on-surface font-body antialiased min-h-screen flex flex-col justify-between p-gutter-lg">
      <header className="max-w-6xl w-full mx-auto flex items-center justify-between gap-gutter-md">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-gutter-xs font-body text-label-lg text-light-on-surface-variant hover:text-light-primary transition-colors duration-state-change ease-out shrink-0 cursor-pointer"
        >
          <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
            arrow_back
          </span>
          <span>Back to portfolio</span>
        </button>
        <span className="font-mono text-mono-sm text-light-on-surface-variant">
          Supabase Auth · Rate Limited
        </span>
      </header>

      <main className="flex-1 flex items-center justify-center py-section">
        <div className="w-full max-w-md bg-light-surface-container-lowest border border-light-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-col gap-gutter-xs">
            <div className="flex items-center gap-gutter-sm mb-gutter-xs">
              <span className="w-9 h-9 rounded bg-light-primary text-light-on-primary flex items-center justify-center font-mono text-label-lg">
                E
              </span>
              <span className="font-mono text-mono-sm text-light-secondary">Admin Portal</span>
            </div>
            <h1 className="font-headline text-headline-md text-light-on-surface">
              {inviteMode
                ? 'Accept your invitation'
                : needsSetup
                  ? 'Claim admin access'
                  : 'Sign in to dashboard'}
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              {inviteMode
                ? 'Choose a password to activate your account and enter the workspace.'
                : needsSetup
                  ? 'First-run setup: set your admin password to secure this CMS and lock setup.'
                  : 'Authenticate with your admin credentials to manage projects, blog posts, and messages.'}
            </p>
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded border border-light-error bg-light-error-container text-light-on-error-container px-gutter-md py-2.5 font-body text-body-sm"
            >
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
            {inviteMode ? null : (
              <label className="flex flex-col gap-gutter-xs w-full">
                <span className="font-body text-label-md text-light-on-surface">Admin email</span>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined text-body-lg text-light-outline absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  >
                    mail
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@ehtshamul.dev"
                    inputMode="email"
                    autoComplete="username"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none transition-colors duration-state-change ease-out"
                  />
                </div>
              </label>
            )}

            <label className="flex flex-col gap-gutter-xs w-full">
              <span className="font-body text-label-md text-light-on-surface">
                {needsSetup || inviteMode ? 'Create password' : 'Password'}
              </span>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined text-body-lg text-light-outline absolute left-3 pointer-events-none"
                  aria-hidden="true"
                >
                  lock
                </span>
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    needsSetup || inviteMode ? 'Minimum 8 characters' : 'Enter admin password'
                  }
                  autoComplete={needsSetup || inviteMode ? 'new-password' : 'current-password'}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-10 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none transition-colors duration-state-change ease-out"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer"
                >
                  <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </label>

            {needsSetup || inviteMode ? (
              <label className="flex flex-col gap-gutter-xs w-full">
                <span className="font-body text-label-md text-light-on-surface">
                  Confirm password
                </span>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined text-body-lg text-light-outline absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  >
                    lock
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter admin password"
                    autoComplete="new-password"
                    className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest pl-10 pr-gutter-md py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none transition-colors duration-state-change ease-out"
                  />
                </div>
              </label>
            ) : null}

            <div className="flex items-center justify-between gap-gutter-sm">
              {inviteMode ? (
                <span className="font-body text-body-sm text-light-on-surface-variant">
                  Single-use invitation
                </span>
              ) : (
                <label className="inline-flex items-center gap-gutter-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={keepSession}
                    onChange={(e) => setKeepSession(e.target.checked)}
                    className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                  />
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    Keep session for 24h
                  </span>
                </label>
              )}
              <span className="font-mono text-mono-sm text-light-on-surface-variant">
                Supabase Session
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting || loadingStatus}
              className="w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2.5 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-out cursor-pointer"
            >
              <span className="font-body text-label-lg">
                {loadingStatus
                  ? 'Checking status...'
                  : submitting
                    ? inviteMode
                      ? 'Activating account...'
                      : 'Authenticating...'
                    : inviteMode
                      ? 'Activate account'
                      : needsSetup
                        ? 'Save password & enter dashboard'
                        : 'Sign in to dashboard'}
              </span>
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </form>

          <div className="pt-gutter-md border-t border-light-outline-variant flex flex-col gap-gutter-sm text-light-on-surface-variant">
            <div className="flex items-center gap-gutter-sm">
              <span
                className="material-symbols-outlined text-body-lg text-light-primary shrink-0"
                aria-hidden="true"
              >
                verified_user
              </span>
              <p className="font-body text-body-sm">
                Protected by Supabase Auth, Express rate limiting (max 5 attempts / 15 min), and
                HTTP security headers.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="font-body text-body-sm text-light-primary hover:underline cursor-pointer text-left"
            >
              Regular user? Go to account portal
            </button>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Admin access is hidden from public pages. Open <span className="font-mono">/admin/login</span> directly.
            </p>
          </div>
        </div>
      </main>

      <footer className="max-w-6xl w-full mx-auto text-center">
        <p className="font-body text-body-sm text-light-on-surface-variant">
          Ehtshamul Portfolio CMS · Supabase PostgreSQL
        </p>
      </footer>
    </div>
  );
}
