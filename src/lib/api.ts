import type {
  AdminOverviewResponse,
  AuthSession,
  AuthStatusResponse,
  BlogPost,
  Project,
  PublicPortfolioResponse,
  PublishStatus,
  SiteProfile,
  StorageSyncResult,
  TechIconName,
  TechStackCategory,
} from '../types';

let memorySession: AuthSession | null = null;

export function getStoredSession(): AuthSession | null {
  if (!memorySession) return null;
  if (Date.now() >= memorySession.expiresAt) {
    memorySession = null;
    return null;
  }
  return memorySession;
}

export function saveStoredSession(session: AuthSession): void {
  memorySession = session;
}

export function clearStoredSession(): void {
  memorySession = null;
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
  if (requireAuth) {
    const session = getStoredSession();
    if (!session) {
      throw new ApiError('Authentication required.', 401);
    }
    headers.set('Authorization', `Bearer ${session.token}`);
  }

  const res = await fetch(url, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    if (res.status === 401 && requireAuth) {
      clearStoredSession();
    }
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status);
  }
  return data;
}

export async function fetchPublicPortfolio(): Promise<PublicPortfolioResponse> {
  return apiRequest<PublicPortfolioResponse>('/api/public/portfolio');
}

export async function recordBlogRead(blogId: string): Promise<{ reads: number }> {
  return apiRequest<{ reads: number }>(`/api/public/blogs/${encodeURIComponent(blogId)}/read`, {
    method: 'POST',
  });
}

export async function submitContactMessage(payload: {
  name: string;
  email: string;
  message: string;
}): Promise<void> {
  await apiRequest('/api/messages', {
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
    '/api/admin/storage/upload',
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
    '/api/admin/projects',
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
    `/api/admin/projects/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
    true,
  );
}

export async function deleteProject(id: string): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    `/api/admin/projects/${encodeURIComponent(id)}`,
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
    '/api/admin/blogs',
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
    `/api/admin/blogs/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
    true,
  );
}

export async function deleteBlog(id: string): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    `/api/admin/blogs/${encodeURIComponent(id)}`,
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
    `/api/admin/messages/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ read }),
    },
    true,
  );
}

export async function markAllMessagesRead(): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    '/api/admin/messages/mark-all-read',
    {
      method: 'POST',
    },
    true,
  );
}

export async function deleteMessage(id: string): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    `/api/admin/messages/${encodeURIComponent(id)}`,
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
    '/api/admin/profile',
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
    '/api/admin/tech-stacks',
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
    `/api/admin/tech-stacks/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
    true,
  );
}

export async function deleteTechStack(id: string): Promise<AdminOverviewResponse> {
  return apiRequest<AdminOverviewResponse>(
    `/api/admin/tech-stacks/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
    true,
  );
}

export type { Project, BlogPost, SiteProfile, TechStackCategory };
