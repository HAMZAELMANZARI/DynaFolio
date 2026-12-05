export type PublishStatus = 'Published' | 'Draft';

export type DatabaseMode = 'supabase' | 'supabase-storage' | 'local-preview';

export type TechIconName =
  | 'web'
  | 'dns'
  | 'shield'
  | 'storage'
  | 'terminal'
  | 'cloud'
  | 'code'
  | 'layers';

export interface SiteProfile {
  brandInitial: string;
  brandName: string;
  availabilityText: string;
  heroHeadline: string;
  heroBio: string;
  portraitUrl: string;
  portraitTitle: string;
  portraitSubtitle: string;
  experienceLabel: string;
  projectsHeading: string;
  projectsSubtitle: string;
  skillsHeading: string;
  skillsSubtitle: string;
  blogHeading: string;
  blogSubtitle: string;
  contactHeading: string;
  contactSubtitle: string;
  contactEmail: string;
  githubHandle: string;
  githubUrl: string;
  footerText: string;
  updatedAt: string;
}

export interface TechStackCategory {
  id: string;
  title: string;
  icon: TechIconName;
  description: string;
  skills: string[];
  status: PublishStatus;
  order: number;
  updatedAt: string;
}

export interface Project {
  id: string;
  title: string;
  stack: string;
  description: string;
  imageUrl: string;
  liveUrl: string;
  githubUrl: string;
  status: PublishStatus;
  featured: boolean;
  updatedAt: string;
}

export interface BlogPost {
  id: string;
  title: string;
  summary: string;
  content: string;
  readTime: string;
  reads: number;
  status: PublishStatus;
  featured: boolean;
  publishedAt: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export interface PortfolioOverviewMetrics {
  totalProjects: number;
  publishedProjects: number;
  draftProjects: number;
  totalTechStacks: number;
  publishedTechStacks: number;
  totalBlogs: number;
  publishedBlogs: number;
  totalReads: number;
  unreadMessages: number;
  totalMessages: number;
}

export interface PublicPortfolioUser {
  slug: string;
  name: string;
  headline: string;
}

export interface PublicPortfolioResponse {
  profile: SiteProfile;
  projects: Project[];
  techStacks: TechStackCategory[];
  blogs: BlogPost[];
  portraitUrl?: string;
  databaseMode: DatabaseMode;
  user?: PublicPortfolioUser;
}

export interface PublicDirectoryResponse {
  users: PublicPortfolioUser[];
}

export interface AdminOverviewResponse {
  profile: SiteProfile;
  projects: Project[];
  techStacks: TechStackCategory[];
  blogs: BlogPost[];
  messages: ContactMessage[];
  metrics: PortfolioOverviewMetrics;
  databaseMode: DatabaseMode;
  supabaseUrl?: string;
}

export interface StorageSyncResult {
  buckets: string[];
  uploadedAssets: string[];
  uploadedDataFiles: string[];
  syncedAt: string;
  overview: AdminOverviewResponse;
}

export interface AuthSession {
  token: string;
  email: string;
  expiresAt: number;
  role?: 'admin' | 'reviewer' | 'member';
  userId?: string;
}

export interface AuthStatusResponse {
  needsSetup: boolean;
  adminEmail: string;
  databaseMode: DatabaseMode;
  supabaseUrl: string;
}

export interface SignupResult {
  requiresConfirmation: true;
  email: string;
  userId?: string;
}

export type AppRole = 'admin' | 'reviewer' | 'member';

export interface TeamMember {
  id: string;
  email: string;
  display_name: string | null;
  status: string;
  created_at: string;
  roles: AppRole[];
}

export interface Invitation {
  id: string;
  email: string;
  role: AppRole;
  expires_at: string;
  accepted_at: string | null;
  created_at: string;
}

export interface CreateInvitationResult {
  invitation: { email: string; role: AppRole; expiresAt: string };
  acceptToken: string;
  acceptUrl: string;
}

export type IssueStatus = 'open' | 'in_progress' | 'resolved';
export type IssuePriority = 'low' | 'normal' | 'high';

export interface SupportIssueSummary {
  id: string;
  user_id?: string;
  subject: string;
  status: IssueStatus;
  priority: IssuePriority;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  user_email?: string;
  user_name?: string;
}

export interface SupportMessage {
  id: string;
  author_id: string;
  body: string;
  is_solution: boolean;
  created_at: string;
}

export interface AccountProfile {
  id: string;
  email: string;
  display_name: string;
  status: string;
  created_at: string;
  portfolio_slug?: string | null;
}

export interface AccountOverviewResponse {
  profile: AccountProfile | null;
  issues: SupportIssueSummary[];
  counts: { open: number; inProgress: number; resolved: number };
}

export interface SupportIssueDetail {
  issue: SupportIssueSummary & { body: string };
  messages: SupportMessage[];
  authors: Array<{ id: string; display_name: string; email: string }>;
}

export interface SupportSummary {
  totalUsers: number;
  newUsers7d: number;
  openIssues: number;
  resolvedIssues: number;
}
