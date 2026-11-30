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

export interface PublicPortfolioResponse {
  profile: SiteProfile;
  projects: Project[];
  techStacks: TechStackCategory[];
  blogs: BlogPost[];
  portraitUrl?: string;
  databaseMode: DatabaseMode;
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
}

export interface AuthStatusResponse {
  needsSetup: boolean;
  adminEmail: string;
  databaseMode: DatabaseMode;
  supabaseUrl: string;
}
