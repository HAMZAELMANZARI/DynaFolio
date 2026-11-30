import type {
  BlogPost,
  ContactMessage,
  PortfolioOverviewMetrics,
  Project,
  SiteProfile,
  TechStackCategory,
} from '../types';

export const PORTFOLIO_ASSETS_BUCKET = 'portfolio-assets';
export const PORTFOLIO_DATA_BUCKET = 'portfolio-data';
export const PORTRAIT_FILENAME = 'developer_portrait_1796043857192.jpg';

export const DEFAULT_SITE_PROFILE: SiteProfile = {
  brandInitial: 'E',
  brandName: 'Ehtshamul',
  availabilityText: 'Available for full-stack roles',
  heroHeadline: 'Building resilient MERN applications from database schema to UI.',
  heroBio:
    'I am Ehtshamul, a full-stack web developer specializing in MongoDB, Express.js, React, and Node.js. I ship fast, JWT-secured web products with clean APIs and thoughtful interfaces.',
  portraitUrl: `/src/assets/images/${PORTRAIT_FILENAME}`,
  portraitTitle: 'Ehtshamul',
  portraitSubtitle: 'MERN Stack · REST APIs · JWT Auth',
  experienceLabel: '3+ yrs',
  projectsHeading: 'Selected projects',
  projectsSubtitle: 'Production-ready applications managed dynamically through the portfolio CMS.',
  skillsHeading: 'Technical stack',
  skillsSubtitle:
    'Tools and security practices used across client interfaces, APIs, and data layers.',
  blogHeading: 'Recent writing',
  blogSubtitle:
    'Engineering notes on Express security, MongoDB modeling, and frontend architecture.',
  contactHeading: 'Start a conversation',
  contactSubtitle:
    'Looking for a full-stack MERN developer for your team or product? Send a message directly to my admin inbox—I typically reply within one business day.',
  contactEmail: 'hello@ehtshamul.dev',
  githubHandle: 'github.com/ehtshamul',
  githubUrl: 'https://github.com/ehtshamul',
  footerText: '© 2026 Ehtshamul. Built with MongoDB, Express, React & Node.js.',
  updatedAt: 'Nov 30, 2026',
};

export const DEFAULT_TECH_STACKS: TechStackCategory[] = [
  {
    id: 'tech-frontend',
    title: 'Frontend',
    icon: 'web',
    description:
      'Responsive mobile-first layouts, accessible forms, and dynamic client-side state updates without page reloads.',
    skills: ['React', 'JavaScript ES6+', 'Bootstrap 5', 'CSS3'],
    status: 'Published',
    order: 1,
    updatedAt: 'Nov 30, 2026',
  },
  {
    id: 'tech-backend',
    title: 'Backend & Data',
    icon: 'dns',
    description:
      'Modular REST APIs, schema validation, CRUD controllers, and MongoDB aggregation queries.',
    skills: ['Node.js', 'Express.js', 'MongoDB', 'Mongoose'],
    status: 'Published',
    order: 2,
    updatedAt: 'Nov 30, 2026',
  },
  {
    id: 'tech-security',
    title: 'Auth & Security',
    icon: 'shield',
    description:
      'Hardened Express middleware stacks protecting admin routes and public contact endpoints.',
    skills: ['JWT', 'Helmet', 'Rate Limiting', 'CORS'],
    status: 'Published',
    order: 3,
    updatedAt: 'Nov 30, 2026',
  },
];

export function computeOverviewMetrics(
  projects: Project[],
  blogs: BlogPost[],
  messages: ContactMessage[],
  techStacks: TechStackCategory[] = [],
): PortfolioOverviewMetrics {
  const publishedProjects = projects.filter((p) => p.status === 'Published').length;
  const draftProjects = projects.length - publishedProjects;
  const publishedTechStacks = techStacks.filter((t) => t.status === 'Published').length;
  const publishedBlogs = blogs.filter((b) => b.status === 'Published').length;
  const totalReads = blogs.reduce((sum, b) => sum + (b.reads || 0), 0);
  const unreadMessages = messages.filter((m) => !m.read).length;

  return {
    totalProjects: projects.length,
    publishedProjects,
    draftProjects,
    totalTechStacks: techStacks.length,
    publishedTechStacks,
    totalBlogs: blogs.length,
    publishedBlogs,
    totalReads,
    unreadMessages,
    totalMessages: messages.length,
  };
}

export function filterProjects(projects: Project[], query: string): Project[] {
  const q = query.trim().toLowerCase();
  if (!q) return projects;
  return projects.filter(
    (p) =>
      p.title.toLowerCase().includes(q) ||
      p.stack.toLowerCase().includes(q) ||
      p.status.toLowerCase().includes(q),
  );
}

export function filterTechStacks(
  techStacks: TechStackCategory[],
  query: string,
): TechStackCategory[] {
  const q = query.trim().toLowerCase();
  if (!q) return techStacks;
  return techStacks.filter(
    (item) =>
      item.title.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.status.toLowerCase().includes(q) ||
      item.skills.some((skill) => skill.toLowerCase().includes(q)),
  );
}

export function filterBlogs(blogs: BlogPost[], query: string): BlogPost[] {
  const q = query.trim().toLowerCase();
  if (!q) return blogs;
  return blogs.filter(
    (b) =>
      b.title.toLowerCase().includes(q) ||
      b.summary.toLowerCase().includes(q) ||
      b.status.toLowerCase().includes(q),
  );
}

export function filterMessages(messages: ContactMessage[], query: string): ContactMessage[] {
  const q = query.trim().toLowerCase();
  if (!q) return messages;
  return messages.filter(
    (m) =>
      m.name.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.message.toLowerCase().includes(q),
  );
}

export function parseSkillTags(input: string | string[]): string[] {
  const rawList = Array.isArray(input) ? input : input.split(/[,·\n]+/);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of rawList) {
    const trimmed = String(item || '').trim().slice(0, 40);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (result.length >= 20) break;
  }
  return result;
}

export function toggleStackToken(currentStack: string, skill: string): string {
  const target = skill.trim();
  if (!target) return currentStack;
  const tokens = currentStack
    .split(/[·,]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const exists = tokens.some((t) => t.toLowerCase() === target.toLowerCase());
  const next = exists
    ? tokens.filter((t) => t.toLowerCase() !== target.toLowerCase())
    : [...tokens, target];
  return next.join(' · ');
}

export function validateContactForm(input: {
  name: string;
  email: string;
  message: string;
}): { valid: boolean; error?: string } {
  const name = input.name.trim();
  const email = input.email.trim();
  const message = input.message.trim();

  if (name.length < 2 || name.length > 100) {
    return { valid: false, error: 'Please enter your full name (2–100 characters).' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
    return { valid: false, error: 'Please enter a valid email address.' };
  }
  if (message.length < 5 || message.length > 2000) {
    return { valid: false, error: 'Message must be between 5 and 2,000 characters.' };
  }
  return { valid: true };
}

export function buildStorageAssetUrl(
  supabaseUrl: string,
  bucket: string,
  objectPath: string,
): string {
  const base = supabaseUrl.trim().replace(/\/+$/, '');
  const cleanPath = objectPath.replace(/^\/+/, '');
  if (!base || !cleanPath) return '';
  return `${base}/storage/v1/object/public/${bucket}/${cleanPath}`;
}

export function resolveLocalFallbackImage(imageUrl: string): string | undefined {
  if (!imageUrl) return undefined;
  if (imageUrl.startsWith('/src/assets/images/')) return undefined;
  const marker = `/storage/v1/object/public/${PORTFOLIO_ASSETS_BUCKET}/images/`;
  const idx = imageUrl.indexOf(marker);
  if (idx === -1) return undefined;
  const filename = imageUrl.slice(idx + marker.length).split('?')[0];
  if (!filename || filename.includes('..') || filename.includes('/')) return undefined;
  return `/src/assets/images/${filename}`;
}

export interface TransformedStorageBundle {
  schemaVersion: number;
  transformedAt: string;
  buckets: {
    assets: string;
    data: string;
  };
  assets: {
    portraitUrl: string;
  };
  profile: SiteProfile;
  projects: Project[];
  techStacks: TechStackCategory[];
  blogs: BlogPost[];
  messages: ContactMessage[];
  metrics: PortfolioOverviewMetrics;
}

export function transformSchemaDataForStorage(
  input: {
    profile?: SiteProfile;
    projects: Project[];
    techStacks?: TechStackCategory[];
    blogs: BlogPost[];
    messages: ContactMessage[];
  },
  supabaseUrl: string,
  transformedAt = new Date().toISOString(),
): TransformedStorageBundle {
  const rewriteAssetUrl = (url: string): string => {
    if (!url) return '';
    if (url.startsWith('/src/assets/images/') && supabaseUrl.trim()) {
      const filename = url.slice('/src/assets/images/'.length);
      return buildStorageAssetUrl(supabaseUrl, PORTFOLIO_ASSETS_BUCKET, `images/${filename}`);
    }
    return url;
  };

  const projects = input.projects.map((p) => ({
    ...p,
    imageUrl: rewriteAssetUrl(p.imageUrl),
  }));

  const rawProfile = input.profile ? { ...DEFAULT_SITE_PROFILE, ...input.profile } : { ...DEFAULT_SITE_PROFILE };
  const portraitUrl = rawProfile.portraitUrl
    ? rewriteAssetUrl(rawProfile.portraitUrl)
    : supabaseUrl.trim()
      ? buildStorageAssetUrl(supabaseUrl, PORTFOLIO_ASSETS_BUCKET, `images/${PORTRAIT_FILENAME}`)
      : `/src/assets/images/${PORTRAIT_FILENAME}`;

  const profile: SiteProfile = {
    ...rawProfile,
    portraitUrl,
  };

  const techStacks = [...(input.techStacks ?? DEFAULT_TECH_STACKS)].sort((a, b) => a.order - b.order);

  return {
    schemaVersion: 2,
    transformedAt,
    buckets: {
      assets: PORTFOLIO_ASSETS_BUCKET,
      data: PORTFOLIO_DATA_BUCKET,
    },
    assets: {
      portraitUrl,
    },
    profile,
    projects,
    techStacks,
    blogs: input.blogs,
    messages: input.messages,
    metrics: computeOverviewMetrics(projects, input.blogs, input.messages, techStacks),
  };
}
