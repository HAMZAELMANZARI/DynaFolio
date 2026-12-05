import type {
  AccountOverviewResponse,
  AdminOverviewResponse,
  AppRole,
  AuthSession,
  AuthStatusResponse,
  BlogPost,
  CreateInvitationResult,
  Invitation,
  IssuePriority,
  IssueStatus,
  Project,
  PublicDirectoryResponse,
  PublicPortfolioResponse,
  PublicPortfolioUser,
  PublishStatus,
  SignupResult,
  SiteProfile,
  StorageSyncResult,
  SupportIssueDetail,
  SupportIssueSummary,
  SupportMessage,
  SupportSummary,
  TeamMember,
  TechIconName,
  TechStackCategory,
} from '../../../shared/types';

export type { PublicPortfolioUser } from '../../../shared/types';

const SESSION_STORAGE_KEY = 'portfolio.auth.session';

function isSessionValid(session: AuthSession | null): session is AuthSession {
  return Boolean(session && Number.isFinite(session.expiresAt) && Date.now() < session.expiresAt);
}

function sessionMetadata(session: AuthSession): AuthSession {
  return { ...session, token: '' };
}

function readPersistedSession(): AuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (!isSessionValid(parsed)) {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      return null;
    }
    return sessionMetadata(parsed);
  } catch {
    return null;
  }
}

let memorySession: AuthSession | null = readPersistedSession();

export function getStoredSession(): AuthSession | null {
  if (!isSessionValid(memorySession)) {
    clearStoredSession();
    return null;
  }
  return memorySession;
}

export function saveStoredSession(session: AuthSession): void {
  memorySession = sessionMetadata(session);
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(memorySession));
  } catch {
    // Persistence is best-effort; the in-memory session still works.
  }
}

export function clearStoredSession(): void {
  memorySession = null;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  requireAuth = false,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (requireAuth && !getStoredSession()) {
    throw new ApiError('Authentication required.', 401);
  }

  const res = await fetch(url, { ...options, headers, credentials: 'include' });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    if (res.status === 401 && requireAuth) {
      clearStoredSession();
    }
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data;
}

export async function fetchPublicPortfolio(userSlug?: string): Promise<PublicPortfolioResponse> {
  const q = userSlug ? `?user=${encodeURIComponent(userSlug)}` : '';
  return apiRequest<PublicPortfolioResponse>(`/api/public/portfolio${q}`);
}

export async function fetchPublicDirectory(): Promise<PublicDirectoryResponse> {
  return apiRequest<PublicDirectoryResponse>('/api/public/users');
}

export async function recordBlogRead(blogId: string, userSlug?: string): Promise<{ reads: number }> {
  const q = userSlug ? `?user=${encodeURIComponent(userSlug)}` : '';
  return apiRequest<{ reads: number }>(`/api/public/blogs/${encodeURIComponent(blogId)}/read${q}`, {
    method: 'POST',
  });
}

export async function submitContactMessage(payload: {
  name: string;
  email: string;
  message: string;
}, userSlug?: string): Promise<void> {
  const q = userSlug ? `?user=${encodeURIComponent(userSlug)}` : '';
  await apiRequest(`/api/messages${q}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  return apiRequest<AuthStatusResponse>('/api/auth/status');
}

export async function setupAdminAccount(payload: {
  email: string;
  password: string;
  keepSession: boolean;
}): Promise<AuthSession> {
  const session = await apiRequest<AuthSession>('/api/auth/setup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  saveStoredSession(session);
  return session;
}

export async function loginAdmin(payload: {
  email: string;
  password: string;
  keepSession: boolean;
}): Promise<AuthSession> {
  const session = await apiRequest<AuthSession>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  saveStoredSession(session);
  return session;
}

export async function acceptInvitation(payload: {
  token: string;
  password: string;
}): Promise<AuthSession> {
  const session = await apiRequest<AuthSession>('/api/auth/accept-invite', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  saveStoredSession(session);
  return session;
}

export async function fetchTeamMembers(): Promise<{ users: TeamMember[] }> {
  return apiRequest<{ users: TeamMember[] }>('/api/admin/users', {}, true);
}

export async function fetchInvitations(): Promise<{ invitations: Invitation[] }> {
  return apiRequest<{ invitations: Invitation[] }>('/api/admin/invitations', {}, true);
}

export async function createInvitation(payload: {
  email: string;
  role: AppRole;
}): Promise<CreateInvitationResult> {
  return apiRequest<CreateInvitationResult>('/api/admin/invitations', {
    method: 'POST',
    body: JSON.stringify(payload),
  }, true);
}

export async function revokeInvitation(id: string): Promise<void> {
  await apiRequest<void>(
    `/api/admin/invitations/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    true,
  );
}

export async function updateUserRole(
  userId: string,
  role: AppRole,
): Promise<{ ok: boolean; role: AppRole }> {
  return apiRequest<{ ok: boolean; role: AppRole }>(
    `/api/admin/users/${encodeURIComponent(userId)}/role`,
    { method: 'PATCH', body: JSON.stringify({ role }) },
    true,
  );
}

export async function verifyAdminSession(): Promise<boolean> {
  const session = getStoredSession();
  if (!session) return false;
  try {
    await apiRequest('/api/auth/me', {}, true);
    return true;
  } catch {
    return false;
  }
}

export async function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>('/api/admin/overview', {}, true);
}

export async function fetchAccountDashboard(): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>('/api/account/dashboard', {}, true);
}

export async function fetchSupabaseSchema(): Promise<string> {
  const res = await apiRequest<{ sql: string }>('/api/admin/supabase-schema', {}, true);
  return res.sql;
}

export async function syncSchemaToStorage(): Promise<StorageSyncResult> {
  return apiRequest<StorageSyncResult>(
    '/api/admin/storage/sync',
    {
      method: 'POST',
    },
    true,
  );
}

export async function uploadImageToStorage(payload: {
  filename: string;
  mimeType: string;
  dataBase64: string;
}): Promise<{ publicUrl: string; path: string }> {
  return apiRequest<{ publicUrl: string; path: string }>(
    '/api/account/storage/upload',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    true,
  );
}

export interface ProjectInput {
  title: string;
  stack: string;
  description: string;
  imageUrl: string;
  liveUrl: string;
  githubUrl: string;
  status: PublishStatus;
  featured: boolean;
}

export async function createProject(input: ProjectInput): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    '/api/account/projects',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    true,
  );
}

export async function updateProject(
  id: string,
  input: Partial<ProjectInput>,
): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    `/api/account/projects/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
    true,
  );
}

export async function deleteProject(id: string): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    `/api/account/projects/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    true,
  );
}

export interface BlogInput {
  title: string;
  summary: string;
  content: string;
  readTime: string;
  status: PublishStatus;
  featured: boolean;
}

export async function createBlog(input: BlogInput): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    '/api/account/blogs',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    true,
  );
}

export async function updateBlog(
  id: string,
  input: Partial<BlogInput>,
): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    `/api/account/blogs/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
    true,
  );
}

export async function deleteBlog(id: string): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    `/api/account/blogs/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    true,
  );
}

export async function toggleMessageRead(
  id: string,
  read: boolean,
): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    `/api/account/messages/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ read }),
    },
    true,
  );
}

export async function markAllMessagesRead(): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    '/api/account/messages/mark-all-read',
    {
      method: 'POST',
    },
    true,
  );
}

export async function deleteMessage(id: string): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    `/api/account/messages/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    true,
  );
}

export type SiteProfileInput = Omit<SiteProfile, 'updatedAt'>;

export async function updateSiteProfile(
  input: Partial<SiteProfileInput>,
): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    '/api/account/site-profile',
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
    true,
  );
}

export interface TechStackInput {
  title: string;
  icon: TechIconName;
  description: string;
  skills: string[];
  status: PublishStatus;
  order: number;
}

export async function createTechStack(input: TechStackInput): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    '/api/account/tech-stacks',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
    true,
  );
}

export async function updateTechStack(
  id: string,
  input: Partial<TechStackInput>,
): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    `/api/account/tech-stacks/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
    true,
  );
}

export async function deleteTechStack(id: string): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    `/api/account/tech-stacks/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    true,
  );
}

export type { Project, BlogPost, SiteProfile, TechStackCategory };

export async function signupUser(payload: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<SignupResult> {
  return apiRequest<SignupResult>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthSession> {
  const session = await apiRequest<AuthSession>('/api/auth/user-login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  saveStoredSession(session);
  return session;
}

export function signOutUser(): void {
  clearStoredSession();
  if (typeof window === 'undefined') return;
  void fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
}

export async function fetchAccountOverview(): Promise<AccountOverviewResponse> {
  return apiRequest<AccountOverviewResponse>('/api/account/overview', {}, true);
}

export async function updateAccountProfile(displayName: string): Promise<void> {
  await apiRequest('/api/account/profile', {
    method: 'PATCH',
    body: JSON.stringify({ displayName }),
  }, true);
}

export async function deleteAccount(confirm: string): Promise<void> {
  await apiRequest('/api/account', {
    method: 'DELETE',
    body: JSON.stringify({ confirm }),
  }, true);
}

export async function createIssue(payload: {
  subject: string;
  body: string;
}): Promise<{ issue: SupportIssueSummary }> {
  return apiRequest<{ issue: SupportIssueSummary }>('/api/account/issues', {
    method: 'POST',
    body: JSON.stringify(payload),
  }, true);
}

export async function fetchAccountIssue(id: string): Promise<SupportIssueDetail> {
  return apiRequest<SupportIssueDetail>(
    `/api/account/issues/${encodeURIComponent(id)}`,
    {},
    true,
  );
}

export async function sendAccountMessage(
  issueId: string,
  body: string,
): Promise<{ message: SupportMessage }> {
  return apiRequest<{ message: SupportMessage }>(
    `/api/account/issues/${encodeURIComponent(issueId)}/messages`,
    { method: 'POST', body: JSON.stringify({ body }) },
    true,
  );
}

export async function fetchSupportSummary(): Promise<SupportSummary> {
  return apiRequest<SupportSummary>('/api/admin/support/summary', {}, true);
}

export async function fetchAdminIssues(status?: IssueStatus | 'all'): Promise<{
  issues: SupportIssueSummary[];
}> {
  const query =
    status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
  return apiRequest<{ issues: SupportIssueSummary[] }>(
    `/api/admin/issues${query}`,
    {},
    true,
  );
}

export async function fetchAdminIssue(id: string): Promise<SupportIssueDetail> {
  return apiRequest<SupportIssueDetail>(
    `/api/admin/issues/${encodeURIComponent(id)}`,
    {},
    true,
  );
}

export async function replyToIssue(
  id: string,
  body: string,
  isSolution = false,
): Promise<{ message: SupportMessage; issue: SupportIssueSummary }> {
  return apiRequest<{ message: SupportMessage; issue: SupportIssueSummary }>(
    `/api/admin/issues/${encodeURIComponent(id)}/messages`,
    { method: 'POST', body: JSON.stringify({ body, isSolution }) },
    true,
  );
}

export async function updateIssue(
  id: string,
  patch: { status?: IssueStatus; priority?: IssuePriority },
): Promise<{ issue: SupportIssueSummary }> {
  return apiRequest<{ issue: SupportIssueSummary }>(
    `/api/admin/issues/${encodeURIComponent(id)}`,
    { method: 'PATCH', body: JSON.stringify(patch) },
    true,
  );
}
