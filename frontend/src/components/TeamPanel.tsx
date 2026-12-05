import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  createInvitation,
  fetchInvitations,
  fetchTeamMembers,
  getStoredSession,
  revokeInvitation,
  updateUserRole,
} from '../lib/api';
import type { AppRole, CreateInvitationResult, Invitation, TeamMember } from '../../../shared/types';

interface TeamPanelProps {
  onToast: (message: string) => void;
  focusSignal: number;
}

const ROLE_OPTIONS: Array<{ value: AppRole; label: string }> = [
  { value: 'member', label: 'Member' },
  { value: 'reviewer', label: 'Reviewer' },
  { value: 'admin', label: 'Admin' },
];

const ROLE_WEIGHT: Record<AppRole, number> = { member: 0, reviewer: 1, admin: 2 };

function highestRole(roles: AppRole[]): AppRole {
  return roles.reduce<AppRole>(
    (best, role) => (ROLE_WEIGHT[role] > ROLE_WEIGHT[best] ? role : best),
    'member',
  );
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function RoleBadge({ role }: { role: AppRole }) {
  const tone =
    role === 'admin'
      ? 'bg-light-primary text-light-on-primary'
      : role === 'reviewer'
        ? 'bg-light-secondary text-light-on-secondary'
        : 'bg-light-surface-container-high text-light-on-surface-variant';
  return (
    <span className={`px-2 py-0.5 rounded-full font-mono text-mono-sm capitalize ${tone}`}>
      {role}
    </span>
  );
}

export function TeamPanel({ onToast, focusSignal }: TeamPanelProps) {
  const currentEmail = getStoredSession()?.email ?? '';
  const emailInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [users, setUsers] = useState<TeamMember[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<AppRole>('member');
  const [inviting, setInviting] = useState(false);
  const [created, setCreated] = useState<{ result: CreateInvitationResult; url: string } | null>(
    null,
  );

  const [roleBusyId, setRoleBusyId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [members, pending] = await Promise.all([fetchTeamMembers(), fetchInvitations()]);
      setUsers(members.users);
      setInvitations(pending.invitations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load team data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (focusSignal > 0) emailInputRef.current?.focus();
  }, [focusSignal]);

  const pendingInvitations = invitations.filter((invite) => !invite.accepted_at);

  async function handleInvite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (inviting) return;
    setError(null);
    const email = inviteEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    setInviting(true);
    try {
      const result = await createInvitation({ email, role: inviteRole });
      const url = `${window.location.origin}${result.acceptUrl}`;
      setCreated({ result, url });
      setInviteEmail('');
      onToast(`Invitation created for ${email}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create invitation.');
    } finally {
      setInviting(false);
    }
  }

  async function handleRevoke(id: string, email: string) {
    if (revokingId) return;
    setError(null);
    setRevokingId(id);
    try {
      await revokeInvitation(id);
      onToast(`Revoked invitation for ${email}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke invitation.');
    } finally {
      setRevokingId(null);
    }
  }

  async function handleRoleChange(member: TeamMember, role: AppRole) {
    if (role === highestRole(member.roles)) return;
    setError(null);
    setRoleBusyId(member.id);
    try {
      await updateUserRole(member.id, role);
      onToast(`${member.email} is now ${role}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update role.');
    } finally {
      setRoleBusyId(null);
    }
  }

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      onToast('Invite link copied to clipboard.');
    } catch {
      setError('Copy failed. Select the link and copy it manually.');
    }
  }

  return (
    <div className="flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md">
          <h2 className="font-headline text-title-lg text-light-on-surface">Invite a teammate</h2>
          <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
            {users.length} member{users.length === 1 ? '' : 's'}
          </span>
        </div>

        <form
          onSubmit={handleInvite}
          className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md"
        >
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-gutter-md sm:items-end">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-body text-label-md text-light-on-surface">Email address</span>
              <input
                ref={emailInputRef}
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="teammate@example.com"
                autoComplete="off"
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-body text-body-md text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-gutter-xs sm:w-48">
              <span className="font-body text-label-md text-light-on-surface">Role</span>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as AppRole)}
                className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-body text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
              >
                {ROLE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex items-center justify-between gap-gutter-md">
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Invitees set their own password. Links are single-use and expire in 7 days.
            </p>
            <button
              type="submit"
              disabled={inviting}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-2 rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container disabled:opacity-60 font-body text-label-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                person_add
              </span>
              {inviting ? 'Creating...' : 'Create invite'}
            </button>
          </div>
        </form>

        {created ? (
          <div className="rounded-md border border-light-primary bg-light-surface-container p-gutter-lg flex flex-col gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-body-lg text-light-primary" aria-hidden="true">
                check_circle
              </span>
              <span className="font-body text-label-lg text-light-on-surface">
                Invite ready for {created.result.invitation.email}
              </span>
              <RoleBadge role={created.result.invitation.role} />
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Share this single-use link now — it will not be shown again. Expires{' '}
              {formatDate(created.result.invitation.expiresAt)}.
            </p>
            <div className="flex flex-col sm:flex-row gap-gutter-sm">
              <input
                readOnly
                value={created.url}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-2 font-mono text-mono-sm text-light-on-surface"
              />
              <button
                type="button"
                onClick={() => void copyLink(created.url)}
                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-2 rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low font-body text-label-lg cursor-pointer"
              >
                <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
                  content_copy
                </span>
                Copy link
              </button>
            </div>
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="rounded border border-light-error bg-light-error-container text-light-on-error-container px-gutter-md py-2.5 font-body text-body-sm"
          >
            {error}
          </div>
        ) : null}
      </section>

      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md">
          <h2 className="font-headline text-title-lg text-light-on-surface">Pending invitations</h2>
          <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
            {pendingInvitations.length} pending
          </span>
        </div>

        {loading ? (
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center">
            <p className="font-body text-body-md text-light-on-surface-variant">Loading team...</p>
          </div>
        ) : pendingInvitations.length === 0 ? (
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-xl text-center">
            <p className="font-body text-body-md text-light-on-surface-variant">
              No pending invitations.
            </p>
          </div>
        ) : (
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md divide-y divide-light-outline-variant">
            {pendingInvitations.map((invite) => (
              <div
                key={invite.id}
                className="p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm"
              >
                <div className="flex flex-col gap-1 min-w-0">
                  <span className="font-body text-body-md text-light-on-surface truncate">
                    {invite.email}
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface-variant">
                    Expires {formatDate(invite.expires_at)}
                  </span>
                </div>
                <div className="flex items-center gap-gutter-sm shrink-0">
                  <RoleBadge role={invite.role} />
                  <button
                    type="button"
                    onClick={() => void handleRevoke(invite.id, invite.email)}
                    disabled={revokingId === invite.id}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded border border-light-outline-variant text-light-error hover:bg-light-error-container disabled:opacity-60 font-body text-label-md cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-body-md" aria-hidden="true">
                      cancel
                    </span>
                    {revokingId === invite.id ? 'Revoking...' : 'Revoke'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="font-body text-body-sm text-light-on-surface-variant">
          For security, invite links are stored only as hashes. To reissue a lost link, revoke the
          invitation and create a new one.
        </p>
      </section>

      <section className="flex flex-col gap-gutter-md">
        <h2 className="font-headline text-title-lg text-light-on-surface">Members & roles</h2>
        {loading ? null : (
          <div className="bg-light-surface-container-lowest border border-light-outline-variant rounded-md divide-y divide-light-outline-variant">
            {users.map((member) => {
              const role = highestRole(member.roles);
              const isSelf = member.email === currentEmail;
              const statusTone =
                member.status === 'active'
                  ? 'text-light-primary'
                  : member.status === 'suspended'
                    ? 'text-light-error'
                    : 'text-light-on-surface-variant';
              return (
                <div
                  key={member.id}
                  className="p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
                >
                  <div className="flex flex-col gap-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <span className="font-headline text-title-md text-light-on-surface truncate">
                        {member.display_name || member.email.split('@')[0]}
                      </span>
                      {isSelf ? (
                        <span className="font-mono text-mono-sm text-light-on-surface-variant">
                          you
                        </span>
                      ) : null}
                    </div>
                    <span className="font-mono text-mono-sm text-light-on-surface-variant truncate">
                      {member.email}
                    </span>
                    <div className="flex flex-wrap items-center gap-gutter-sm">
                      <span className={`font-mono text-mono-sm capitalize ${statusTone}`}>
                        {member.status}
                      </span>
                      <span className="font-mono text-mono-sm text-light-on-surface-variant">
                        Joined {formatDate(member.created_at)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-gutter-sm shrink-0">
                    <select
                      value={role}
                      disabled={roleBusyId === member.id || isSelf}
                      onChange={(e) => void handleRoleChange(member, e.target.value as AppRole)}
                      aria-label={`Role for ${member.email}`}
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-1.5 font-body text-label-md text-light-on-surface disabled:opacity-60 focus:border-light-primary focus:ring-1 focus:ring-light-primary focus:outline-none"
                    >
                      {ROLE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    {roleBusyId === member.id ? (
                      <span className="font-mono text-mono-sm text-light-on-surface-variant">
                        Saving...
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
