import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import 'dotenv/config';
import type {
  AdminOverviewResponse,
  BlogPost,
  ContactMessage,
  DatabaseMode,
  Project,
  PublishStatus,
  SiteProfile,
  StorageSyncResult,
  TechIconName,
  TechStackCategory,
} from './src/types.ts';
import {
  buildStorageAssetUrl,
  computeOverviewMetrics,
  DEFAULT_SITE_PROFILE,
  DEFAULT_TECH_STACKS,
  parseSkillTags,
  PORTFOLIO_ASSETS_BUCKET,
  PORTFOLIO_DATA_BUCKET,
  PORTRAIT_FILENAME,
  transformSchemaDataForStorage,
} from './src/lib/portfolioUtils.ts';

interface StoreData {
  profile: SiteProfile;
  projects: Project[];
  techStacks: TechStackCategory[];
  blogs: BlogPost[];
  messages: ContactMessage[];
}

interface AdminCredentialRecord {
  email: string;
  passwordHash: string;
  claimedAt: string;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

interface JwtPayload {
  sub: string;
  role: 'admin';
  iat: number;
  exp: number;
}

interface AuthedRequest extends Request {
  adminUser?: JwtPayload;
}

interface SupabaseProjectRow {
  id: string;
  title: string;
  stack: string;
  description: string;
  image_url: string;
  live_url: string;
  github_url: string;
  status: string;
  featured: boolean;
  updated_at: string;
}

interface SupabaseBlogRow {
  id: string;
  title: string;
  summary: string;
  content: string;
  read_time: string;
  reads: number;
  status: string;
  featured: boolean;
  published_at: string;
}

interface SupabaseMessageRow {
  id: string;
  name: string;
  email: string;
  message: string;
  read: boolean;
  created_at_label: string;
}

interface SupabaseSiteProfileRow {
  id: string;
  brand_initial: string;
  brand_name: string;
  availability_text: string;
  hero_headline: string;
  hero_bio: string;
  portrait_url: string;
  portrait_title: string;
  portrait_subtitle: string;
  experience_label: string;
  projects_heading: string;
  projects_subtitle: string;
  skills_heading: string;
  skills_subtitle: string;
  blog_heading: string;
  blog_subtitle: string;
  contact_heading: string;
  contact_subtitle: string;
  contact_email: string;
  github_handle: string;
  github_url: string;
  footer_text: string;
  updated_at: string;
}

interface SupabaseTechStackRow {
  id: string;
  title: string;
  icon: string;
  description: string;
  skills: string[];
  status: string;
  display_order: number;
  updated_at: string;
}

const PORT = Number(process.env.PORT) || 3000;
const ENV_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@ehtshamul.dev').trim().toLowerCase();
const ENV_ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || '').trim();
const JWT_SECRET = process.env.JWT_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
const HAS_PRIVILEGED_SUPABASE_KEY = Boolean(
  (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim(),
);
const SUPABASE_KEY = (
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_SECRET_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  ''
).trim();

const supabaseServer: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'portfolio-store.json');
const ADMIN_AUTH_PATH = path.join(DATA_DIR, 'admin-auth.json');
const SCHEMA_SQL_PATH = path.resolve(process.cwd(), 'supabase', 'schema.sql');
const LOCAL_IMAGES_DIR = path.resolve(process.cwd(), 'src', 'assets', 'images');

const SEED_DATA: StoreData = {
  profile: structuredClone(DEFAULT_SITE_PROFILE),
  techStacks: structuredClone(DEFAULT_TECH_STACKS),
  projects: [
    {
      id: 'proj-taskflow',
      title: 'TaskFlow MERN Workspace',
      stack: 'MongoDB · Express · React · JWT',
      description:
        'Collaborative sprint board with role-based access control, optimistic updates, and rate-limited REST endpoints.',
      imageUrl: '/src/assets/images/project_taskflow_1796043858850.jpg',
      liveUrl: 'https://taskflow-demo.ehtshamul.dev',
      githubUrl: 'https://github.com/ehtshamul/taskflow-mern-workspace',
      status: 'Published',
      featured: true,
      updatedAt: 'Nov 24, 2026',
    },
    {
      id: 'proj-shoppulse',
      title: 'ShopPulse Inventory API',
      stack: 'Node.js · MongoDB · Helmet · CORS',
      description:
        'Multi-warehouse order and stock tracking service with aggregation pipelines, webhook alerts, and CSV exports.',
      imageUrl: '/src/assets/images/project_shoppulse_1796043859087.jpg',
      liveUrl: 'https://shoppulse-api.ehtshamul.dev',
      githubUrl: 'https://github.com/ehtshamul/shoppulse-inventory-api',
      status: 'Published',
      featured: true,
      updatedAt: 'Nov 19, 2026',
    },
    {
      id: 'proj-devnotes',
      title: 'DevNotes Markdown CMS',
      stack: 'Express · Mongoose · Bootstrap',
      description:
        'Lightweight publishing engine with draft/published workflows, image fallback handling, and instant search.',
      imageUrl: '/src/assets/images/project_devnotes_1796043859153.jpg',
      liveUrl: 'https://devnotes.ehtshamul.dev',
      githubUrl: 'https://github.com/ehtshamul/devnotes-markdown-cms',
      status: 'Published',
      featured: true,
      updatedAt: 'Nov 11, 2026',
    },
    {
      id: 'proj-authguard',
      title: 'AuthGuard JWT Starter',
      stack: 'Node.js · JWT · Rate Limit',
      description:
        'Hardened authentication microservice featuring HS256 token rotation, sliding-window rate limits, and Helmet headers.',
      imageUrl: '',
      liveUrl: 'https://authguard.ehtshamul.dev',
      githubUrl: 'https://github.com/ehtshamul/authguard-jwt-starter',
      status: 'Draft',
      featured: false,
      updatedAt: 'Nov 28, 2026',
    },
    {
      id: 'proj-pulsestream',
      title: 'PulseStream Webhook Relay',
      stack: 'Express · Redis · MongoDB',
      description:
        'Idempotent webhook delivery queue with exponential backoff retries, signature verification, and dead-letter inspection.',
      imageUrl: '',
      liveUrl: 'https://pulsestream.ehtshamul.dev',
      githubUrl: 'https://github.com/ehtshamul/pulsestream-webhook-relay',
      status: 'Published',
      featured: false,
      updatedAt: 'Nov 02, 2026',
    },
    {
      id: 'proj-ledgersync',
      title: 'LedgerSync Aggregation Engine',
      stack: 'MongoDB · Node.js · React',
      description:
        'Real-time expense reconciliation dashboard built on MongoDB time-series collections and streaming CSV imports.',
      imageUrl: '',
      liveUrl: 'https://ledgersync.ehtshamul.dev',
      githubUrl: 'https://github.com/ehtshamul/ledgersync-engine',
      status: 'Published',
      featured: false,
      updatedAt: 'Oct 21, 2026',
    },
  ],
  blogs: [
    {
      id: 'blog-helmet-cors',
      title: 'Hardening Express APIs with Helmet, CORS, and Rate Limiting',
      summary:
        'A practical checklist for securing public portfolio endpoints and admin mutations against abuse.',
      content: `Securing a production Express API requires layered defenses before a request ever reaches your Mongoose controllers.

1. HTTP Security Headers
Configuring strict security headers blocks MIME-type sniffing, clickjacking frames, and unsafe referrer leakage. Every API and SSR response should emit X-Content-Type-Options: nosniff and X-Frame-Options: SAMEORIGIN.

2. Origin-Scoped CORS
Avoid wildcard Access-Control-Allow-Origin headers on credentialed routes. Whitelist explicit frontend origins and restrict allowed HTTP methods to GET, POST, PATCH, and DELETE.

3. Sliding-Window Rate Limiting
Protect authentication and contact endpoints with tight per-IP budgets—for instance, 5 failed login attempts per 15 minutes—returning clear HTTP 429 Retry-After metadata without leaking internal stack traces.`,
      readTime: '6 min read',
      reads: 640,
      status: 'Published',
      featured: true,
      publishedAt: 'Nov 18, 2026',
    },
    {
      id: 'blog-image-fallbacks',
      title: 'Designing Resilient Image Fallbacks for Dynamic CMS Cards',
      summary:
        'How to keep project and blog grids crisp when uploaded media fails or awaits optimization.',
      content: `Dynamic CMS portfolios frequently mix high-resolution screenshots with draft entries that do not yet have final artwork.

1. Reserve Fixed Aspect Containers
Always lock media slots with aspect-video or aspect-square containers so slow-loading or failed images never trigger Cumulative Layout Shift across the grid.

2. Graceful Error Replacement
Attach an onError handler that swaps the broken image frame for a structured typographic surface showing the project title and stack metadata—never a browser broken-image icon.

3. Referrer Policy Hygiene
Set referrerPolicy="no-referrer" when rendering externally hosted CDN assets to prevent hotlink rejections across strict cross-origin environments.`,
      readTime: '5 min read',
      reads: 412,
      status: 'Published',
      featured: true,
      publishedAt: 'Nov 04, 2026',
    },
    {
      id: 'blog-mongo-indexes',
      title: 'Compound Indexing Strategies for Multi-Tenant MongoDB Queries',
      summary:
        'Follow the Equality-Sort-Range rule to eliminate collection scans under growing document workloads.',
      content: `When querying filtered project lists sorted by update timestamp, unindexed collections degrade linearly as documents grow.

Applying the Equality-Sort-Range (ESR) pattern—indexing { status: 1, featured: -1, updatedAt: -1 }—lets MongoDB satisfy both the filter predicate and sort order directly from memory.`,
      readTime: '7 min read',
      reads: 148,
      status: 'Published',
      featured: false,
      publishedAt: 'Oct 28, 2026',
    },
    {
      id: 'blog-jwt-rotation',
      title: 'Stateless HS256 JWT Validation Without External Dependencies',
      summary:
        'Understanding header, payload, and constant-time HMAC signature verification in Node.js crypto.',
      content: `Using Node's built-in crypto.timingSafeEqual prevents timing side-channel leaks when comparing base64url HMAC-SHA256 signatures. Always validate the algorithm header explicitly and enforce expiration claims on every protected admin route.`,
      readTime: '4 min read',
      reads: 95,
      status: 'Published',
      featured: false,
      publishedAt: 'Oct 15, 2026',
    },
    {
      id: 'blog-react-optimistic',
      title: 'Optimistic State Rollbacks in React CRUD Dashboards',
      summary:
        'Keeping admin table edits instantaneous while safely recovering from validation or network errors.',
      content: `Snapshot the prior list state before issuing a PATCH or DELETE mutation. If the server rejects the payload with 400 or 401, restore the snapshot immediately and surface an inline error banner.`,
      readTime: '5 min read',
      reads: 62,
      status: 'Published',
      featured: false,
      publishedAt: 'Oct 03, 2026',
    },
    {
      id: 'blog-mongoose-lean',
      title: 'Speeding Up Read-Heavy Express Routes with Mongoose Lean Queries',
      summary:
        'Skip full document hydration on public portfolio feeds to cut response serialization overhead.',
      content: `Public read endpoints rarely invoke Mongoose instance methods or setters. Appending .lean() returns plain JavaScript objects directly from the MongoDB driver, lowering memory allocation and p95 latency.`,
      readTime: '4 min read',
      reads: 38,
      status: 'Published',
      featured: false,
      publishedAt: 'Sep 22, 2026',
    },
    {
      id: 'blog-contact-validation',
      title: 'Sanitizing Public Contact Forms Against Payload Bloating',
      summary:
        'Enforcing strict field length caps, email normalization, and JSON body size limits in Express.',
      content: `Set express.json({ limit: '64kb' }) globally and validate every incoming contact field for trimmed non-empty strings before persisting to disk or Supabase.`,
      readTime: '3 min read',
      reads: 25,
      status: 'Published',
      featured: false,
      publishedAt: 'Sep 09, 2026',
    },
    {
      id: 'blog-draft-workflows',
      title: 'Structuring Draft vs Published Content Pipelines in a Portfolio CMS',
      summary:
        'Designing clean public projections so unpublished case studies stay isolated behind JWT auth.',
      content: `Never filter drafts solely on the client. Keep separate /api/public/* projections that return only Published records while reserving full draft visibility for authenticated /api/admin/* endpoints.`,
      readTime: '5 min read',
      reads: 0,
      status: 'Draft',
      featured: false,
      publishedAt: 'Nov 26, 2026',
    },
  ],
  messages: [
    {
      id: 'msg-1',
      name: 'Sara Ahmed',
      email: 'sara@company.io',
      message:
        'Interested in discussing a senior MERN full-stack contract for our Q1 analytics portal.',
      read: false,
      createdAt: '2h ago',
    },
    {
      id: 'msg-2',
      name: 'Tariq Mahmood',
      email: 'tariq@northstar.dev',
      message: 'Loved your write-up on Express rate limiting—would love to connect on GitHub.',
      read: false,
      createdAt: 'Nov 27',
    },
    {
      id: 'msg-3',
      name: 'Nadia Khan',
      email: 'nadia@finledger.co',
      message:
        'We are migrating our inventory API to Node.js and MongoDB and would like to schedule an architecture review.',
      read: false,
      createdAt: 'Nov 25',
    },
    {
      id: 'msg-4',
      name: 'Daniel Brooks',
      email: 'dbrooks@cloudscale.io',
      message:
        'Reaching out regarding a full-stack engineer opening on our developer platform team.',
      read: false,
      createdAt: 'Nov 22',
    },
    {
      id: 'msg-5',
      name: 'Amina Farooq',
      email: 'amina@studio9.pk',
      message: 'Thanks for sharing the DevNotes CMS repo—clean schema validation setup.',
      read: true,
      createdAt: 'Nov 14',
    },
    {
      id: 'msg-6',
      name: 'Omar Siddiqui',
      email: 'omar@metriclabs.dev',
      message: 'Would you be available for a technical consultation on JWT session rotation next month?',
      read: true,
      createdAt: 'Nov 08',
    },
  ],
};

function normalizeStoreData(parsed: Partial<StoreData>): StoreData {
  const defaultPortrait = SUPABASE_URL
    ? buildStorageAssetUrl(SUPABASE_URL, PORTFOLIO_ASSETS_BUCKET, `images/${PORTRAIT_FILENAME}`)
    : DEFAULT_SITE_PROFILE.portraitUrl;

  const profile: SiteProfile = {
    ...DEFAULT_SITE_PROFILE,
    portraitUrl: defaultPortrait,
    ...(parsed.profile && typeof parsed.profile === 'object' ? parsed.profile : {}),
  };

  const techStacks: TechStackCategory[] = Array.isArray(parsed.techStacks)
    ? parsed.techStacks.map((t, idx) => ({
        ...t,
        icon: sanitizeTechIcon(t.icon),
        skills: Array.isArray(t.skills) ? parseSkillTags(t.skills) : [],
        status: sanitizeStatus(t.status),
        order: Number.isFinite(Number(t.order)) ? Number(t.order) : idx + 1,
      }))
    : structuredClone(DEFAULT_TECH_STACKS);

  return {
    profile,
    techStacks: [...techStacks].sort((a, b) => a.order - b.order),
    projects: Array.isArray(parsed.projects) ? parsed.projects : structuredClone(SEED_DATA.projects),
    blogs: Array.isArray(parsed.blogs) ? parsed.blogs : structuredClone(SEED_DATA.blogs),
    messages: Array.isArray(parsed.messages) ? parsed.messages : structuredClone(SEED_DATA.messages),
  };
}

function ensureStore(): StoreData {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial = normalizeStoreData(SEED_DATA);
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    return normalizeStoreData(parsed);
  } catch {
    const fallback = normalizeStoreData(SEED_DATA);
    fs.writeFileSync(STORE_PATH, JSON.stringify(fallback, null, 2), 'utf8');
    return fallback;
  }
}

function saveStore(data: StoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
}

function readClaimedAdmin(): AdminCredentialRecord | null {
  if (!fs.existsSync(ADMIN_AUTH_PATH)) return null;
  try {
    const raw = fs.readFileSync(ADMIN_AUTH_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AdminCredentialRecord>;
    if (typeof parsed.email === 'string' && typeof parsed.passwordHash === 'string') {
      return {
        email: parsed.email.toLowerCase(),
        passwordHash: parsed.passwordHash,
        claimedAt: parsed.claimedAt || '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function isSupabaseSchemaMissing(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const msg = (error.message || '').toLowerCase();
  return (
    error.code === 'PGRST205' ||
    error.code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
}

async function loadStoreFromSupabaseStorage(): Promise<StoreData | null> {
  if (!supabaseServer) return null;
  try {
    const { data, error } = await supabaseServer.storage
      .from(PORTFOLIO_DATA_BUCKET)
      .download('portfolio-store.json');
    if (error || !data) return null;
    const text = await data.text();
    const parsed = JSON.parse(text) as Partial<StoreData>;
    if (!Array.isArray(parsed.projects) || !Array.isArray(parsed.blogs)) return null;
    return normalizeStoreData(parsed);
  } catch {
    return null;
  }
}

async function detectDatabaseMode(): Promise<DatabaseMode> {
  if (!supabaseServer) return 'local-preview';
  try {
    const [projRes, blogRes] = await Promise.all([
      supabaseServer.from('projects').select('id').limit(1),
      supabaseServer.from('blogs').select('id').limit(1),
    ]);
    if (!projRes.error && !blogRes.error) return 'supabase';
  } catch {
    // Fall through to check Supabase Storage
  }
  const storageData = await loadStoreFromSupabaseStorage();
  if (storageData) return 'supabase-storage';
  return 'local-preview';
}

function mapProjectRow(row: SupabaseProjectRow): Project {
  return {
    id: row.id,
    title: row.title,
    stack: row.stack,
    description: row.description,
    imageUrl: row.image_url || '',
    liveUrl: row.live_url || '',
    githubUrl: row.github_url || '',
    status: row.status === 'Draft' ? 'Draft' : 'Published',
    featured: Boolean(row.featured),
    updatedAt: row.updated_at,
  };
}

function mapBlogRow(row: SupabaseBlogRow): BlogPost {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    content: row.content,
    readTime: row.read_time,
    reads: Number(row.reads || 0),
    status: row.status === 'Draft' ? 'Draft' : 'Published',
    featured: Boolean(row.featured),
    publishedAt: row.published_at,
  };
}

function mapMessageRow(row: SupabaseMessageRow): ContactMessage {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    message: row.message,
    read: Boolean(row.read),
    createdAt: row.created_at_label,
  };
}

function mapProfileRow(row: SupabaseSiteProfileRow): SiteProfile {
  return {
    brandInitial: row.brand_initial || DEFAULT_SITE_PROFILE.brandInitial,
    brandName: row.brand_name || DEFAULT_SITE_PROFILE.brandName,
    availabilityText: row.availability_text || DEFAULT_SITE_PROFILE.availabilityText,
    heroHeadline: row.hero_headline || DEFAULT_SITE_PROFILE.heroHeadline,
    heroBio: row.hero_bio || DEFAULT_SITE_PROFILE.heroBio,
    portraitUrl: row.portrait_url || DEFAULT_SITE_PROFILE.portraitUrl,
    portraitTitle: row.portrait_title || DEFAULT_SITE_PROFILE.portraitTitle,
    portraitSubtitle: row.portrait_subtitle || DEFAULT_SITE_PROFILE.portraitSubtitle,
    experienceLabel: row.experience_label || DEFAULT_SITE_PROFILE.experienceLabel,
    projectsHeading: row.projects_heading || DEFAULT_SITE_PROFILE.projectsHeading,
    projectsSubtitle: row.projects_subtitle || DEFAULT_SITE_PROFILE.projectsSubtitle,
    skillsHeading: row.skills_heading || DEFAULT_SITE_PROFILE.skillsHeading,
    skillsSubtitle: row.skills_subtitle || DEFAULT_SITE_PROFILE.skillsSubtitle,
    blogHeading: row.blog_heading || DEFAULT_SITE_PROFILE.blogHeading,
    blogSubtitle: row.blog_subtitle || DEFAULT_SITE_PROFILE.blogSubtitle,
    contactHeading: row.contact_heading || DEFAULT_SITE_PROFILE.contactHeading,
    contactSubtitle: row.contact_subtitle || DEFAULT_SITE_PROFILE.contactSubtitle,
    contactEmail: row.contact_email || DEFAULT_SITE_PROFILE.contactEmail,
    githubHandle: row.github_handle || DEFAULT_SITE_PROFILE.githubHandle,
    githubUrl: row.github_url || DEFAULT_SITE_PROFILE.githubUrl,
    footerText: row.footer_text || DEFAULT_SITE_PROFILE.footerText,
    updatedAt: row.updated_at || DEFAULT_SITE_PROFILE.updatedAt,
  };
}

function mapTechStackRow(row: SupabaseTechStackRow): TechStackCategory {
  return {
    id: row.id,
    title: row.title,
    icon: sanitizeTechIcon(row.icon),
    description: row.description,
    skills: Array.isArray(row.skills) ? parseSkillTags(row.skills) : [],
    status: row.status === 'Draft' ? 'Draft' : 'Published',
    order: Number(row.display_order || 1),
    updatedAt: row.updated_at,
  };
}

async function loadAllFromSupabase(): Promise<StoreData | null> {
  if (!supabaseServer) return null;
  const [projectsRes, blogsRes, messagesRes, profileRes, techRes] = await Promise.all([
    supabaseServer.from('projects').select('*').order('created_at', { ascending: false }),
    supabaseServer.from('blogs').select('*').order('created_at', { ascending: false }),
    supabaseServer.from('messages').select('*').order('created_at', { ascending: false }),
    supabaseServer.from('site_profile').select('*').eq('id', 'primary').maybeSingle(),
    supabaseServer.from('tech_stacks').select('*').order('display_order', { ascending: true }),
  ]);

  if (
    isSupabaseSchemaMissing(projectsRes.error) ||
    isSupabaseSchemaMissing(blogsRes.error) ||
    isSupabaseSchemaMissing(messagesRes.error)
  ) {
    return null;
  }

  if (projectsRes.error) throw new Error(projectsRes.error.message);
  if (blogsRes.error) throw new Error(blogsRes.error.message);
  if (messagesRes.error) throw new Error(messagesRes.error.message);

  const profile =
    !profileRes.error && profileRes.data
      ? mapProfileRow(profileRes.data as SupabaseSiteProfileRow)
      : structuredClone(DEFAULT_SITE_PROFILE);

  const techStacks =
    !techRes.error && Array.isArray(techRes.data) && techRes.data.length > 0
      ? (techRes.data as SupabaseTechStackRow[]).map(mapTechStackRow)
      : structuredClone(DEFAULT_TECH_STACKS);

  return {
    profile,
    techStacks,
    projects: ((projectsRes.data || []) as SupabaseProjectRow[]).map(mapProjectRow),
    blogs: ((blogsRes.data || []) as SupabaseBlogRow[]).map(mapBlogRow),
    messages: ((messagesRes.data || []) as SupabaseMessageRow[]).map(mapMessageRow),
  };
}

async function uploadStoreBundleToSupabaseStorage(store: StoreData): Promise<string[]> {
  if (!supabaseServer) {
    throw new Error('Supabase client is not configured.');
  }
  const bundle = transformSchemaDataForStorage(store, SUPABASE_URL);
  const files: Array<{ name: string; content: unknown }> = [
    { name: 'portfolio-store.json', content: bundle },
    { name: 'profile.json', content: bundle.profile },
    { name: 'tech-stacks.json', content: bundle.techStacks },
    { name: 'projects.json', content: bundle.projects },
    { name: 'blogs.json', content: bundle.blogs },
    { name: 'messages.json', content: bundle.messages },
  ];

  const uploaded: string[] = [];
  for (const file of files) {
    const body = Buffer.from(JSON.stringify(file.content, null, 2), 'utf8');
    const { error } = await supabaseServer.storage
      .from(PORTFOLIO_DATA_BUCKET)
      .upload(file.name, body, {
        contentType: 'application/json; charset=utf-8',
        upsert: true,
      });
    if (error) {
      throw new Error(
        error.message || `Failed uploading ${file.name} to Supabase Storage bucket ${PORTFOLIO_DATA_BUCKET}.`,
      );
    }
    uploaded.push(`${PORTFOLIO_DATA_BUCKET}/${file.name}`);
  }
  return uploaded;
}

async function mirrorToStorageIfConfigured(store: StoreData): Promise<void> {
  if (!supabaseServer || !HAS_PRIVILEGED_SUPABASE_KEY) return;
  try {
    await uploadStoreBundleToSupabaseStorage(store);
  } catch {
    // Non-blocking best-effort mirror when Storage bucket is not provisioned yet
  }
}

async function ensureStorageBucketsIfPrivileged(): Promise<string[]> {
  if (!supabaseServer) return [];
  const buckets = [
    {
      id: PORTFOLIO_ASSETS_BUCKET,
      public: true,
      fileSizeLimit: 5 * 1024 * 1024,
      allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
    },
    {
      id: PORTFOLIO_DATA_BUCKET,
      public: false,
      fileSizeLimit: 5 * 1024 * 1024,
      allowedMimeTypes: ['application/json'],
    },
  ];
  const activeBuckets: string[] = [];
  for (const b of buckets) {
    if (HAS_PRIVILEGED_SUPABASE_KEY) {
      const { error } = await supabaseServer.storage.createBucket(b.id, {
        public: b.public,
        fileSizeLimit: b.fileSizeLimit,
        allowedMimeTypes: b.allowedMimeTypes,
      });
      if (!error || /already exists/i.test(error.message || '')) {
        activeBuckets.push(b.id);
      }
    } else {
      activeBuckets.push(b.id);
    }
  }
  return activeBuckets;
}

async function syncAllSchemaDataToStorage(): Promise<StorageSyncResult> {
  if (!supabaseServer || !SUPABASE_URL) {
    throw new Error('Supabase URL and key are required to sync to Supabase Storage.');
  }

  const buckets = await ensureStorageBucketsIfPrivileged();

  // Read current source of truth (SQL if active, else Storage, else local store)
  let currentStore: StoreData | null = null;
  try {
    currentStore = await loadAllFromSupabase();
  } catch {
    currentStore = null;
  }
  const sqlWasActive = Boolean(currentStore);
  if (!currentStore) {
    currentStore = (await loadStoreFromSupabaseStorage()) || ensureStore();
  }

  // Upload all local images from src/assets/images into portfolio-assets/images/*
  const uploadedAssets: string[] = [];
  if (fs.existsSync(LOCAL_IMAGES_DIR)) {
    const entries = fs.readdirSync(LOCAL_IMAGES_DIR);
    for (const filename of entries) {
      if (!/\.(jpg|jpeg|png|webp)$/i.test(filename)) continue;
      const filePath = path.join(LOCAL_IMAGES_DIR, filename);
      const buffer = fs.readFileSync(filePath);
      const ext = path.extname(filename).toLowerCase();
      const contentType =
        ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      const objectPath = `images/${filename}`;
      const { error } = await supabaseServer.storage
        .from(PORTFOLIO_ASSETS_BUCKET)
        .upload(objectPath, buffer, { contentType, upsert: true });
      if (error) {
        throw new Error(
          `Supabase Storage upload failed for ${filename}: ${error.message}. Make sure SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY is configured and schema.sql buckets exist.`,
        );
      }
      uploadedAssets.push(buildStorageAssetUrl(SUPABASE_URL, PORTFOLIO_ASSETS_BUCKET, objectPath));
    }
  }

  // Transform schema records so image URLs reference Supabase Storage
  const bundle = transformSchemaDataForStorage(currentStore, SUPABASE_URL);
  const transformedStore: StoreData = {
    profile: bundle.profile,
    techStacks: bundle.techStacks,
    projects: bundle.projects,
    blogs: bundle.blogs,
    messages: bundle.messages,
  };

  // Update SQL project image_urls if SQL tables are live
  if (sqlWasActive) {
    for (const proj of transformedStore.projects) {
      if (proj.imageUrl) {
        await supabaseServer
          .from('projects')
          .update({ image_url: proj.imageUrl })
          .eq('id', proj.id);
      }
    }
  }

  // Keep local store synchronized as well
  saveStore(transformedStore);

  // Upload transformed JSON schema files into portfolio-data bucket
  const uploadedDataFiles = await uploadStoreBundleToSupabaseStorage(transformedStore);

  return {
    buckets,
    uploadedAssets,
    uploadedDataFiles,
    syncedAt: bundle.transformedAt,
    overview: await getCurrentOverview(),
  };
}

function formatShortDate(date = new Date()): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function signJwt(payload: JwtPayload): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = base64UrlEncode(
    crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest(),
  );
  return `${header}.${body}.${signature}`;
}

function verifyJwt(token: string): JwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  if (!header || !body || !sig) return null;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest(),
  );
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsedHeader = JSON.parse(base64UrlDecode(header)) as { alg?: string; typ?: string };
    if (parsedHeader.alg !== 'HS256') return null;
    const payload = JSON.parse(base64UrlDecode(body)) as JwtPayload;
    if (!payload.exp || Date.now() >= payload.exp * 1000) return null;
    if (payload.role !== 'admin') return null;
    return payload;
  } catch {
    return null;
  }
}

const loginAttempts = new Map<string, RateLimitBucket>();
const contactAttempts = new Map<string, RateLimitBucket>();
const WINDOW_MS = 15 * 60 * 1000;

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(
  buckets: Map<string, RateLimitBucket>,
  key: string,
  maxCount: number,
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || now > current.resetAt) {
    return { allowed: true, remaining: maxCount, retryAfterSec: 0 };
  }
  if (current.count >= maxCount) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, remaining: maxCount - current.count, retryAfterSec: 0 };
}

function recordAttempt(buckets: Map<string, RateLimitBucket>, key: string): void {
  const now = Date.now();
  const current = buckets.get(key);
  if (!current || now > current.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    current.count += 1;
  }
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyJwt(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
    return;
  }
  req.adminUser = payload;
  next();
}

function computeOverview(store: StoreData, databaseMode: DatabaseMode): AdminOverviewResponse {
  return {
    profile: store.profile,
    techStacks: [...store.techStacks].sort((a, b) => a.order - b.order),
    projects: store.projects,
    blogs: store.blogs,
    messages: store.messages,
    metrics: computeOverviewMetrics(
      store.projects,
      store.blogs,
      store.messages,
      store.techStacks,
    ),
    databaseMode,
    supabaseUrl: SUPABASE_URL || undefined,
  };
}

function sanitizeStatus(value: unknown): PublishStatus {
  return value === 'Draft' ? 'Draft' : 'Published';
}

function sanitizeTechIcon(value: unknown): TechIconName {
  const allowed: TechIconName[] = [
    'web',
    'dns',
    'shield',
    'storage',
    'terminal',
    'cloud',
    'code',
    'layers',
  ];
  return typeof value === 'string' && allowed.includes(value as TechIconName)
    ? (value as TechIconName)
    : 'web';
}

function sanitizeUrl(value: unknown, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed.slice(0, 1000);
  }
  return fallback;
}

async function getCurrentOverview(): Promise<AdminOverviewResponse> {
  if (supabaseServer) {
    try {
      const sbData = await loadAllFromSupabase();
      if (sbData) {
        return computeOverview(sbData, 'supabase');
      }
    } catch {
      // Fall through to check Supabase Storage
    }
    const storageData = await loadStoreFromSupabaseStorage();
    if (storageData) {
      return computeOverview(storageData, 'supabase-storage');
    }
  }
  return computeOverview(ensureStore(), 'local-preview');
}

async function startServer() {
  ensureStore();
  const app = express();

  app.disable('x-powered-by');
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    if (origin && host) {
      try {
        const parsedOrigin = new URL(origin);
        if (parsedOrigin.host === host) {
          res.setHeader('Access-Control-Allow-Origin', origin);
          res.setHeader('Vary', 'Origin');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
        }
      } catch {
        // Ignore malformed origin header
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  // Public Portfolio Endpoints
  app.get('/api/public/portfolio', async (_req: Request, res: Response) => {
    const storagePortraitUrl = SUPABASE_URL
      ? buildStorageAssetUrl(SUPABASE_URL, PORTFOLIO_ASSETS_BUCKET, `images/${PORTRAIT_FILENAME}`)
      : `/src/assets/images/${PORTRAIT_FILENAME}`;

    if (supabaseServer) {
      try {
        const [projRes, blogRes, profileRes, techRes] = await Promise.all([
          supabaseServer
            .from('projects')
            .select('*')
            .eq('status', 'Published')
            .order('created_at', { ascending: false }),
          supabaseServer
            .from('blogs')
            .select('*')
            .eq('status', 'Published')
            .order('created_at', { ascending: false }),
          supabaseServer.from('site_profile').select('*').eq('id', 'primary').maybeSingle(),
          supabaseServer
            .from('tech_stacks')
            .select('*')
            .eq('status', 'Published')
            .order('display_order', { ascending: true }),
        ]);

        if (
          !isSupabaseSchemaMissing(projRes.error) &&
          !isSupabaseSchemaMissing(blogRes.error) &&
          !projRes.error &&
          !blogRes.error
        ) {
          const profile =
            !profileRes.error && profileRes.data
              ? mapProfileRow(profileRes.data as SupabaseSiteProfileRow)
              : { ...DEFAULT_SITE_PROFILE, portraitUrl: storagePortraitUrl };
          const techStacks =
            !techRes.error && Array.isArray(techRes.data) && techRes.data.length > 0
              ? (techRes.data as SupabaseTechStackRow[]).map(mapTechStackRow)
              : DEFAULT_TECH_STACKS;

          res.json({
            profile,
            projects: ((projRes.data || []) as SupabaseProjectRow[]).map(mapProjectRow),
            techStacks,
            blogs: ((blogRes.data || []) as SupabaseBlogRow[]).map(mapBlogRow),
            portraitUrl: profile.portraitUrl || storagePortraitUrl,
            databaseMode: 'supabase',
          });
          return;
        }
      } catch {
        // Fall through to Supabase Storage / local preview store
      }

      const storageData = await loadStoreFromSupabaseStorage();
      if (storageData) {
        res.json({
          profile: storageData.profile,
          projects: storageData.projects.filter((p) => p.status === 'Published'),
          techStacks: storageData.techStacks
            .filter((t) => t.status === 'Published')
            .sort((a, b) => a.order - b.order),
          blogs: storageData.blogs.filter((b) => b.status === 'Published'),
          portraitUrl: storageData.profile.portraitUrl || storagePortraitUrl,
          databaseMode: 'supabase-storage',
        });
        return;
      }
    }

    const store = ensureStore();
    res.json({
      profile: store.profile,
      projects: store.projects.filter((p) => p.status === 'Published'),
      techStacks: store.techStacks
        .filter((t) => t.status === 'Published')
        .sort((a, b) => a.order - b.order),
      blogs: store.blogs.filter((b) => b.status === 'Published'),
      portraitUrl: store.profile.portraitUrl || `/src/assets/images/${PORTRAIT_FILENAME}`,
      databaseMode: 'local-preview',
    });
  });

  app.post('/api/public/blogs/:id/read', async (req: Request, res: Response) => {
    const mode = await detectDatabaseMode();
    if (mode === 'supabase' && supabaseServer) {
      try {
        const { data, error } = await supabaseServer.rpc('increment_blog_read', {
          blog_id: req.params.id,
        });
        if (!error && typeof data === 'number') {
          res.json({ reads: data });
          return;
        }
      } catch {
        // Fall through
      }
    }

    if (mode === 'supabase-storage') {
      const storageData = await loadStoreFromSupabaseStorage();
      if (storageData) {
        const blog = storageData.blogs.find((b) => b.id === req.params.id && b.status === 'Published');
        if (!blog) {
          res.status(404).json({ error: 'Article not found.' });
          return;
        }
        blog.reads += 1;
        await mirrorToStorageIfConfigured(storageData);
        res.json({ reads: blog.reads });
        return;
      }
    }

    const store = ensureStore();
    const blog = store.blogs.find((b) => b.id === req.params.id && b.status === 'Published');
    if (!blog) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    blog.reads += 1;
    saveStore(store);
    res.json({ reads: blog.reads });
  });

  app.post('/api/messages', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const limit = checkRateLimit(contactAttempts, ip, 10);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({
        error: `Too many contact submissions. Please wait ${Math.ceil(limit.retryAfterSec / 60)} min.`,
      });
      return;
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';

    if (name.length < 2 || name.length > 100) {
      res.status(400).json({ error: 'Please enter your full name (2–100 characters).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (message.length < 5 || message.length > 2000) {
      res.status(400).json({ error: 'Message must be between 5 and 2,000 characters.' });
      return;
    }

    recordAttempt(contactAttempts, ip);
    const newMessage: ContactMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      name,
      email,
      message,
      read: false,
      createdAt: 'Just now',
    };

    const mode = await detectDatabaseMode();
    if (mode === 'supabase' && supabaseServer) {
      try {
        const { error } = await supabaseServer.from('messages').insert({
          id: newMessage.id,
          name: newMessage.name,
          email: newMessage.email,
          message: newMessage.message,
          read: false,
          created_at_label: newMessage.createdAt,
        });
        if (!error) {
          const updated = await loadAllFromSupabase();
          if (updated) await mirrorToStorageIfConfigured(updated);
          res.status(201).json({ message: newMessage });
          return;
        }
      } catch {
        // Fall through
      }
    }

    if (mode === 'supabase-storage') {
      const storageData = await loadStoreFromSupabaseStorage();
      if (storageData) {
        storageData.messages.unshift(newMessage);
        await uploadStoreBundleToSupabaseStorage(storageData);
        res.status(201).json({ message: newMessage });
        return;
      }
    }

    const store = ensureStore();
    store.messages.unshift(newMessage);
    saveStore(store);
    res.status(201).json({ message: newMessage });
  });

  // Auth Status & First-Run Setup Endpoints
  app.get('/api/auth/status', async (_req: Request, res: Response) => {
    const claimed = readClaimedAdmin();
    const needsSetup = !ENV_ADMIN_PASSWORD && !claimed;
    const databaseMode = await detectDatabaseMode();
    res.json({
      needsSetup,
      adminEmail: claimed?.email || ENV_ADMIN_EMAIL,
      databaseMode,
      supabaseUrl: SUPABASE_URL,
    });
  });

  app.post('/api/auth/setup', (req: Request, res: Response) => {
    const claimed = readClaimedAdmin();
    if (ENV_ADMIN_PASSWORD || claimed) {
      res.status(409).json({ error: 'Admin account is already configured.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const keepSession = Boolean(req.body?.keepSession);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) {
      res.status(400).json({ error: 'Please enter a valid admin email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Admin password must be between 8 and 128 characters.' });
      return;
    }

    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const record: AdminCredentialRecord = {
      email,
      passwordHash: hashPassword(password),
      claimedAt: new Date().toISOString(),
    };
    fs.writeFileSync(ADMIN_AUTH_PATH, JSON.stringify(record, null, 2), 'utf8');

    const nowSec = Math.floor(Date.now() / 1000);
    const ttlSeconds = keepSession ? 24 * 60 * 60 : 4 * 60 * 60;
    const exp = nowSec + ttlSeconds;
    const token = signJwt({ sub: email, role: 'admin', iat: nowSec, exp });

    res.status(201).json({
      token,
      email,
      expiresAt: exp * 1000,
    });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const limit = checkRateLimit(loginAttempts, ip, 5);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({
        error: `Rate limit exceeded (max 5 attempts / 15 min). Try again in ${Math.ceil(limit.retryAfterSec / 60)} min.`,
      });
      return;
    }

    const claimed = readClaimedAdmin();
    if (!ENV_ADMIN_PASSWORD && !claimed) {
      res.status(409).json({ error: 'First-run admin setup required. Create your password first.' });
      return;
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const keepSession = Boolean(req.body?.keepSession);

    const expectedEmail = ENV_ADMIN_PASSWORD ? ENV_ADMIN_EMAIL : claimed!.email;
    const emailMatch = email === expectedEmail;

    let passwordMatch = false;
    if (ENV_ADMIN_PASSWORD) {
      const pwdBuf = Buffer.from(password);
      const expectedBuf = Buffer.from(ENV_ADMIN_PASSWORD);
      passwordMatch =
        pwdBuf.length === expectedBuf.length && crypto.timingSafeEqual(pwdBuf, expectedBuf);
    } else if (claimed) {
      passwordMatch = verifyPasswordHash(password, claimed.passwordHash);
    }

    if (!emailMatch || !passwordMatch) {
      recordAttempt(loginAttempts, ip);
      const updated = checkRateLimit(loginAttempts, ip, 5);
      res.status(401).json({
        error:
          updated.remaining > 0
            ? `Invalid admin email or password. ${updated.remaining} attempt(s) remaining.`
            : 'Rate limit exceeded (max 5 attempts / 15 min).',
      });
      return;
    }

    loginAttempts.delete(ip);
    const nowSec = Math.floor(Date.now() / 1000);
    const ttlSeconds = keepSession ? 24 * 60 * 60 : 4 * 60 * 60;
    const exp = nowSec + ttlSeconds;
    const token = signJwt({ sub: expectedEmail, role: 'admin', iat: nowSec, exp });

    res.json({
      token,
      email: expectedEmail,
      expiresAt: exp * 1000,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    res.json({
      email: req.adminUser?.sub,
      role: req.adminUser?.role,
      expiresAt: (req.adminUser?.exp || 0) * 1000,
    });
  });

  // Protected Admin Endpoints
  app.get('/api/admin/supabase-schema', requireAuth, (_req: AuthedRequest, res: Response) => {
    try {
      const sql = fs.readFileSync(SCHEMA_SQL_PATH, 'utf8');
      res.json({ sql });
    } catch {
      res.status(404).json({ error: 'Schema file not found.' });
    }
  });

  app.post('/api/admin/storage/sync', requireAuth, async (_req: AuthedRequest, res: Response) => {
    try {
      const result = await syncAllSchemaDataToStorage();
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to sync schema data to Supabase Storage.',
      });
    }
  });

  app.post(
    '/api/admin/storage/upload',
    express.json({ limit: '6mb' }),
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      if (!supabaseServer || !SUPABASE_URL) {
        res.status(400).json({ error: 'Supabase Storage is not configured.' });
        return;
      }
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : '';
      const rawName = typeof req.body?.filename === 'string' ? req.body.filename.trim() : 'image.jpg';
      const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64.trim() : '';

      const allowedMimes: Record<string, string> = {
        'image/jpeg': '.jpg',
        'image/png': '.png',
        'image/webp': '.webp',
      };
      const ext = allowedMimes[mimeType];
      if (!ext) {
        res.status(400).json({ error: 'Only JPEG, PNG, and WebP images are supported.' });
        return;
      }

      const cleanBase64 = dataBase64.replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
        res.status(400).json({ error: 'Image size must be under 4 MB.' });
        return;
      }

      const safeStem = path
        .basename(rawName, path.extname(rawName))
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .slice(0, 40) || 'asset';
      const objectPath = `uploads/${safeStem}-${crypto.randomUUID().slice(0, 8)}${ext}`;

      try {
        await ensureStorageBucketsIfPrivileged();
        const { error } = await supabaseServer.storage
          .from(PORTFOLIO_ASSETS_BUCKET)
          .upload(objectPath, buffer, { contentType: mimeType, upsert: true });
        if (error) {
          res.status(403).json({
            error: `Storage upload failed: ${error.message}. Ensure SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY is configured.`,
          });
          return;
        }
        res.status(201).json({
          path: `${PORTFOLIO_ASSETS_BUCKET}/${objectPath}`,
          publicUrl: buildStorageAssetUrl(SUPABASE_URL, PORTFOLIO_ASSETS_BUCKET, objectPath),
        });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unable to upload image to Supabase Storage.',
        });
      }
    },
  );

  app.get('/api/admin/overview', requireAuth, async (_req: AuthedRequest, res: Response) => {
    const overview = await getCurrentOverview();
    res.json(overview);
  });

  async function loadMutableNonSqlStore(): Promise<{
    store: StoreData;
    mode: 'supabase-storage' | 'local-preview';
  }> {
    const storageData = await loadStoreFromSupabaseStorage();
    if (storageData) {
      return { store: storageData, mode: 'supabase-storage' };
    }
    return { store: ensureStore(), mode: 'local-preview' };
  }

  async function persistNonSqlStore(
    store: StoreData,
    mode: 'supabase-storage' | 'local-preview',
  ): Promise<AdminOverviewResponse> {
    saveStore(store);
    if (mode === 'supabase-storage') {
      await uploadStoreBundleToSupabaseStorage(store);
    }
    return computeOverview(store, mode);
  }

  async function mirrorSqlToStorage(): Promise<AdminOverviewResponse> {
    const overview = await getCurrentOverview();
    if (overview.databaseMode === 'supabase') {
      await mirrorToStorageIfConfigured({
        profile: overview.profile,
        techStacks: overview.techStacks,
        projects: overview.projects,
        blogs: overview.blogs,
        messages: overview.messages,
      });
    }
    return overview;
  }

  app.post('/api/admin/projects', requireAuth, async (req: AuthedRequest, res: Response) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const stack = typeof req.body?.stack === 'string' ? req.body.stack.trim() : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';

    if (title.length < 2 || title.length > 120) {
      res.status(400).json({ error: 'Project title must be 2–120 characters.' });
      return;
    }
    if (stack.length < 2 || stack.length > 120) {
      res.status(400).json({ error: 'Tech stack must be 2–120 characters.' });
      return;
    }
    if (description.length < 10 || description.length > 500) {
      res.status(400).json({ error: 'Description must be 10–500 characters.' });
      return;
    }

    const project: Project = {
      id: `proj-${crypto.randomUUID().slice(0, 8)}`,
      title,
      stack,
      description,
      imageUrl: sanitizeUrl(req.body?.imageUrl),
      liveUrl: sanitizeUrl(req.body?.liveUrl, 'https://demo.ehtshamul.dev'),
      githubUrl: sanitizeUrl(req.body?.githubUrl, 'https://github.com/ehtshamul'),
      status: sanitizeStatus(req.body?.status),
      featured: req.body?.featured !== false,
      updatedAt: formatShortDate(),
    };

    const mode = await detectDatabaseMode();
    if (mode === 'supabase' && supabaseServer) {
      const { error } = await supabaseServer.from('projects').insert({
        id: project.id,
        title: project.title,
        stack: project.stack,
        description: project.description,
        image_url: project.imageUrl,
        live_url: project.liveUrl,
        github_url: project.githubUrl,
        status: project.status,
        featured: project.featured,
        updated_at: project.updatedAt,
      });
      if (error) {
        res.status(403).json({
          error:
            error.code === '42501'
              ? 'Supabase RLS blocked admin write. Configure SUPABASE_SERVICE_ROLE_KEY in your server environment.'
              : error.message,
        });
        return;
      }
      res.status(201).json(await mirrorSqlToStorage());
      return;
    }

    const nonSql = await loadMutableNonSqlStore();
    nonSql.store.projects.unshift(project);
    res.status(201).json(await persistNonSqlStore(nonSql.store, nonSql.mode));
  });

  app.patch('/api/admin/projects/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const mode = await detectDatabaseMode();
    if (mode === 'supabase' && supabaseServer) {
      const updates: Partial<SupabaseProjectRow> = { updated_at: formatShortDate() };
      if (typeof req.body?.title === 'string') {
        const title = req.body.title.trim();
        if (title.length < 2 || title.length > 120) {
          res.status(400).json({ error: 'Project title must be 2–120 characters.' });
          return;
        }
        updates.title = title;
      }
      if (typeof req.body?.stack === 'string') {
        const stack = req.body.stack.trim();
        if (stack.length < 2 || stack.length > 120) {
          res.status(400).json({ error: 'Tech stack must be 2–120 characters.' });
          return;
        }
        updates.stack = stack;
      }
      if (typeof req.body?.description === 'string') {
        const description = req.body.description.trim();
        if (description.length < 10 || description.length > 500) {
          res.status(400).json({ error: 'Description must be 10–500 characters.' });
          return;
        }
        updates.description = description;
      }
      if (req.body?.imageUrl !== undefined) updates.image_url = sanitizeUrl(req.body.imageUrl);
      if (req.body?.liveUrl !== undefined) updates.live_url = sanitizeUrl(req.body.liveUrl);
      if (req.body?.githubUrl !== undefined) updates.github_url = sanitizeUrl(req.body.githubUrl);
      if (req.body?.status !== undefined) updates.status = sanitizeStatus(req.body.status);
      if (typeof req.body?.featured === 'boolean') updates.featured = req.body.featured;

      const { error } = await supabaseServer
        .from('projects')
        .update(updates)
        .eq('id', req.params.id);
      if (error) {
        res.status(403).json({
          error:
            error.code === '42501'
              ? 'Supabase RLS blocked admin update. Configure SUPABASE_SERVICE_ROLE_KEY in your server environment.'
              : error.message,
        });
        return;
      }
      res.json(await mirrorSqlToStorage());
      return;
    }

    const nonSql = await loadMutableNonSqlStore();
    const project = nonSql.store.projects.find((p) => p.id === req.params.id);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }

    if (typeof req.body?.title === 'string') {
      const title = req.body.title.trim();
      if (title.length < 2 || title.length > 120) {
        res.status(400).json({ error: 'Project title must be 2–120 characters.' });
        return;
      }
      project.title = title;
    }
    if (typeof req.body?.stack === 'string') {
      const stack = req.body.stack.trim();
      if (stack.length < 2 || stack.length > 120) {
        res.status(400).json({ error: 'Tech stack must be 2–120 characters.' });
        return;
      }
      project.stack = stack;
    }
    if (typeof req.body?.description === 'string') {
      const description = req.body.description.trim();
      if (description.length < 10 || description.length > 500) {
        res.status(400).json({ error: 'Description must be 10–500 characters.' });
        return;
      }
      project.description = description;
    }
    if (req.body?.imageUrl !== undefined) project.imageUrl = sanitizeUrl(req.body.imageUrl);
    if (req.body?.liveUrl !== undefined) project.liveUrl = sanitizeUrl(req.body.liveUrl, project.liveUrl);
    if (req.body?.githubUrl !== undefined) {
      project.githubUrl = sanitizeUrl(req.body.githubUrl, project.githubUrl);
    }
    if (req.body?.status !== undefined) project.status = sanitizeStatus(req.body.status);
    if (typeof req.body?.featured === 'boolean') project.featured = req.body.featured;
    project.updatedAt = formatShortDate();
    res.json(await persistNonSqlStore(nonSql.store, nonSql.mode));
  });

  app.delete('/api/admin/projects/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const mode = await detectDatabaseMode();
    if (mode === 'supabase' && supabaseServer) {
      const { error } = await supabaseServer.from('projects').delete().eq('id', req.params.id);
      if (error) {
        res.status(403).json({
          error:
            error.code === '42501'
              ? 'Supabase RLS blocked admin deletion. Configure SUPABASE_SERVICE_ROLE_KEY in your server environment.'
              : error.message,
        });
        return;
      }
      res.json(await mirrorSqlToStorage());
      return;
    }

    const nonSql = await loadMutableNonSqlStore();
    const before = nonSql.store.projects.length;
    nonSql.store.projects = nonSql.store.projects.filter((p) => p.id !== req.params.id);
    if (nonSql.store.projects.length === before) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    res.json(await persistNonSqlStore(nonSql.store, nonSql.mode));
  });

  app.post('/api/admin/blogs', requireAuth, async (req: AuthedRequest, res: Response) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const summary = typeof req.body?.summary === 'string' ? req.body.summary.trim() : '';
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
    const readTime = typeof req.body?.readTime === 'string' ? req.body.readTime.trim() : '5 min read';

    if (title.length < 4 || title.length > 160) {
      res.status(400).json({ error: 'Article title must be 4–160 characters.' });
      return;
    }
    if (summary.length < 10 || summary.length > 350) {
      res.status(400).json({ error: 'Article summary must be 10–350 characters.' });
      return;
    }
    if (content.length < 20 || content.length > 15000) {
      res.status(400).json({ error: 'Article body must be at least 20 characters.' });
      return;
    }

    const blog: BlogPost = {
      id: `blog-${crypto.randomUUID().slice(0, 8)}`,
      title,
      summary,
      content,
      readTime: readTime || '5 min read',
      reads: 0,
      status: sanitizeStatus(req.body?.status),
      featured: req.body?.featured !== false,
      publishedAt: formatShortDate(),
    };

    const mode = await detectDatabaseMode();
    if (mode === 'supabase' && supabaseServer) {
      const { error } = await supabaseServer.from('blogs').insert({
        id: blog.id,
        title: blog.title,
        summary: blog.summary,
        content: blog.content,
        read_time: blog.readTime,
        reads: 0,
        status: blog.status,
        featured: blog.featured,
        published_at: blog.publishedAt,
      });
      if (error) {
        res.status(403).json({
          error:
            error.code === '42501'
              ? 'Supabase RLS blocked blog creation. Configure SUPABASE_SERVICE_ROLE_KEY in your server environment.'
              : error.message,
        });
        return;
      }
      res.status(201).json(await mirrorSqlToStorage());
      return;
    }

    const nonSql = await loadMutableNonSqlStore();
    nonSql.store.blogs.unshift(blog);
    res.status(201).json(await persistNonSqlStore(nonSql.store, nonSql.mode));
  });

  app.patch('/api/admin/blogs/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const mode = await detectDatabaseMode();
    if (mode === 'supabase' && supabaseServer) {
      const updates: Partial<SupabaseBlogRow> = {};
      if (typeof req.body?.title === 'string') {
        const title = req.body.title.trim();
        if (title.length < 4 || title.length > 160) {
          res.status(400).json({ error: 'Article title must be 4–160 characters.' });
          return;
        }
        updates.title = title;
      }
      if (typeof req.body?.summary === 'string') {
        const summary = req.body.summary.trim();
        if (summary.length < 10 || summary.length > 350) {
          res.status(400).json({ error: 'Article summary must be 10–350 characters.' });
          return;
        }
        updates.summary = summary;
      }
      if (typeof req.body?.content === 'string') {
        const content = req.body.content.trim();
        if (content.length < 20 || content.length > 15000) {
          res.status(400).json({ error: 'Article body must be at least 20 characters.' });
          return;
        }
        updates.content = content;
      }
      if (typeof req.body?.readTime === 'string' && req.body.readTime.trim()) {
        updates.read_time = req.body.readTime.trim().slice(0, 30);
      }
      if (req.body?.status !== undefined) updates.status = sanitizeStatus(req.body.status);
      if (typeof req.body?.featured === 'boolean') updates.featured = req.body.featured;

      const { error } = await supabaseServer.from('blogs').update(updates).eq('id', req.params.id);
      if (error) {
        res.status(403).json({
          error:
            error.code === '42501'
              ? 'Supabase RLS blocked blog update. Configure SUPABASE_SERVICE_ROLE_KEY in your server environment.'
              : error.message,
        });
        return;
      }
      res.json(await mirrorSqlToStorage());
      return;
    }

    const nonSql = await loadMutableNonSqlStore();
    const blog = nonSql.store.blogs.find((b) => b.id === req.params.id);
    if (!blog) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }

    if (typeof req.body?.title === 'string') {
      const title = req.body.title.trim();
      if (title.length < 4 || title.length > 160) {
        res.status(400).json({ error: 'Article title must be 4–160 characters.' });
        return;
      }
      blog.title = title;
    }
    if (typeof req.body?.summary === 'string') {
      const summary = req.body.summary.trim();
      if (summary.length < 10 || summary.length > 350) {
        res.status(400).json({ error: 'Article summary must be 10–350 characters.' });
        return;
      }
      blog.summary = summary;
    }
    if (typeof req.body?.content === 'string') {
      const content = req.body.content.trim();
      if (content.length < 20 || content.length > 15000) {
        res.status(400).json({ error: 'Article body must be at least 20 characters.' });
        return;
      }
      blog.content = content;
    }
    if (typeof req.body?.readTime === 'string' && req.body.readTime.trim()) {
      blog.readTime = req.body.readTime.trim().slice(0, 30);
    }
    if (req.body?.status !== undefined) blog.status = sanitizeStatus(req.body.status);
    if (typeof req.body?.featured === 'boolean') blog.featured = req.body.featured;
    res.json(await persistNonSqlStore(nonSql.store, nonSql.mode));
  });

  app.delete('/api/admin/blogs/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const mode = await detectDatabaseMode();
    if (mode === 'supabase' && supabaseServer) {
      const { error } = await supabaseServer.from('blogs').delete().eq('id', req.params.id);
      if (error) {
        res.status(403).json({
          error:
            error.code === '42501'
              ? 'Supabase RLS blocked blog deletion. Configure SUPABASE_SERVICE_ROLE_KEY in your server environment.'
              : error.message,
        });
        return;
      }
      res.json(await mirrorSqlToStorage());
      return;
    }

    const nonSql = await loadMutableNonSqlStore();
    const before = nonSql.store.blogs.length;
    nonSql.store.blogs = nonSql.store.blogs.filter((b) => b.id !== req.params.id);
    if (nonSql.store.blogs.length === before) {
      res.status(404).json({ error: 'Article not found.' });
      return;
    }
    res.json(await persistNonSqlStore(nonSql.store, nonSql.mode));
  });

  app.patch('/api/admin/messages/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const mode = await detectDatabaseMode();
    if (mode === 'supabase' && supabaseServer) {
      const readVal = typeof req.body?.read === 'boolean' ? req.body.read : true;
      const { error } = await supabaseServer
        .from('messages')
        .update({ read: readVal })
        .eq('id', req.params.id);
      if (error) {
        res.status(403).json({
          error:
            error.code === '42501'
              ? 'Supabase RLS blocked message update. Configure SUPABASE_SERVICE_ROLE_KEY in your server environment.'
              : error.message,
        });
        return;
      }
      res.json(await mirrorSqlToStorage());
      return;
    }

    const nonSql = await loadMutableNonSqlStore();
    const msg = nonSql.store.messages.find((m) => m.id === req.params.id);
    if (!msg) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    msg.read = typeof req.body?.read === 'boolean' ? req.body.read : !msg.read;
    res.json(await persistNonSqlStore(nonSql.store, nonSql.mode));
  });

  app.post('/api/admin/messages/mark-all-read', requireAuth, async (_req: AuthedRequest, res: Response) => {
    const mode = await detectDatabaseMode();
    if (mode === 'supabase' && supabaseServer) {
      const { error } = await supabaseServer
        .from('messages')
        .update({ read: true })
        .eq('read', false);
      if (error) {
        res.status(403).json({
          error:
            error.code === '42501'
              ? 'Supabase RLS blocked bulk message update. Configure SUPABASE_SERVICE_ROLE_KEY in your server environment.'
              : error.message,
        });
        return;
      }
      res.json(await mirrorSqlToStorage());
      return;
    }

    const nonSql = await loadMutableNonSqlStore();
    for (const msg of nonSql.store.messages) {
      msg.read = true;
    }
    res.json(await persistNonSqlStore(nonSql.store, nonSql.mode));
  });

  app.delete('/api/admin/messages/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const mode = await detectDatabaseMode();
    if (mode === 'supabase' && supabaseServer) {
      const { error } = await supabaseServer.from('messages').delete().eq('id', req.params.id);
      if (error) {
        res.status(403).json({
          error:
            error.code === '42501'
              ? 'Supabase RLS blocked message deletion. Configure SUPABASE_SERVICE_ROLE_KEY in your server environment.'
              : error.message,
        });
        return;
      }
      res.json(await mirrorSqlToStorage());
      return;
    }

    const nonSql = await loadMutableNonSqlStore();
    const before = nonSql.store.messages.length;
    nonSql.store.messages = nonSql.store.messages.filter((m) => m.id !== req.params.id);
    if (nonSql.store.messages.length === before) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    res.json(await persistNonSqlStore(nonSql.store, nonSql.mode));
  });

  app.patch('/api/admin/profile', requireAuth, async (req: AuthedRequest, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const pickText = (key: keyof SiteProfile, maxLen: number, minLen = 0): string | undefined => {
      const val = body[key];
      if (typeof val !== 'string') return undefined;
      const trimmed = val.trim().slice(0, maxLen);
      if (trimmed.length < minLen) return undefined;
      return trimmed;
    };

    const brandName = pickText('brandName', 60, 2);
    const heroHeadline = pickText('heroHeadline', 200, 5);
    const heroBio = pickText('heroBio', 600, 10);
    const contactEmail = pickText('contactEmail', 160, 3);

    if (body.brandName !== undefined && !brandName) {
      res.status(400).json({ error: 'Display name must be 2–60 characters.' });
      return;
    }
    if (body.heroHeadline !== undefined && !heroHeadline) {
      res.status(400).json({ error: 'Hero headline must be 5–200 characters.' });
      return;
    }
    if (body.heroBio !== undefined && !heroBio) {
      res.status(400).json({ error: 'Hero bio must be 10–600 characters.' });
      return;
    }
    if (contactEmail !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
      res.status(400).json({ error: 'Please provide a valid contact email address.' });
      return;
    }

    const buildUpdatedProfile = (existing: SiteProfile): SiteProfile => ({
      ...existing,
      brandInitial: (pickText('brandInitial', 4, 1) ?? existing.brandInitial).toUpperCase(),
      brandName: brandName ?? existing.brandName,
      availabilityText: pickText('availabilityText', 100, 2) ?? existing.availabilityText,
      heroHeadline: heroHeadline ?? existing.heroHeadline,
      heroBio: heroBio ?? existing.heroBio,
      portraitUrl:
        body.portraitUrl !== undefined
          ? sanitizeUrl(body.portraitUrl, existing.portraitUrl)
          : existing.portraitUrl,
      portraitTitle: pickText('portraitTitle', 80, 1) ?? existing.portraitTitle,
      portraitSubtitle: pickText('portraitSubtitle', 120, 1) ?? existing.portraitSubtitle,
      experienceLabel: pickText('experienceLabel', 40, 1) ?? existing.experienceLabel,
      projectsHeading: pickText('projectsHeading', 80, 2) ?? existing.projectsHeading,
      projectsSubtitle: pickText('projectsSubtitle', 220, 0) ?? existing.projectsSubtitle,
      skillsHeading: pickText('skillsHeading', 80, 2) ?? existing.skillsHeading,
      skillsSubtitle: pickText('skillsSubtitle', 220, 0) ?? existing.skillsSubtitle,
      blogHeading: pickText('blogHeading', 80, 2) ?? existing.blogHeading,
      blogSubtitle: pickText('blogSubtitle', 220, 0) ?? existing.blogSubtitle,
      contactHeading: pickText('contactHeading', 80, 2) ?? existing.contactHeading,
      contactSubtitle: pickText('contactSubtitle', 350, 0) ?? existing.contactSubtitle,
      contactEmail: contactEmail ?? existing.contactEmail,
      githubHandle: pickText('githubHandle', 120, 2) ?? existing.githubHandle,
      githubUrl:
        body.githubUrl !== undefined
          ? sanitizeUrl(body.githubUrl, existing.githubUrl)
          : existing.githubUrl,
      footerText: pickText('footerText', 200, 2) ?? existing.footerText,
      updatedAt: formatShortDate(),
    });

    const mode = await detectDatabaseMode();
    if (mode === 'supabase' && supabaseServer) {
      const current = await loadAllFromSupabase();
      const next = buildUpdatedProfile(current?.profile ?? DEFAULT_SITE_PROFILE);
      const { error } = await supabaseServer.from('site_profile').upsert({
        id: 'primary',
        brand_initial: next.brandInitial,
        brand_name: next.brandName,
        availability_text: next.availabilityText,
        hero_headline: next.heroHeadline,
        hero_bio: next.heroBio,
        portrait_url: next.portraitUrl,
        portrait_title: next.portraitTitle,
        portrait_subtitle: next.portraitSubtitle,
        experience_label: next.experienceLabel,
        projects_heading: next.projectsHeading,
        projects_subtitle: next.projectsSubtitle,
        skills_heading: next.skillsHeading,
        skills_subtitle: next.skillsSubtitle,
        blog_heading: next.blogHeading,
        blog_subtitle: next.blogSubtitle,
        contact_heading: next.contactHeading,
        contact_subtitle: next.contactSubtitle,
        contact_email: next.contactEmail,
        github_handle: next.githubHandle,
        github_url: next.githubUrl,
        footer_text: next.footerText,
        updated_at: next.updatedAt,
      });
      if (!error) {
        res.json(await mirrorSqlToStorage());
        return;
      }
    }

    const nonSql = await loadMutableNonSqlStore();
    nonSql.store.profile = buildUpdatedProfile(nonSql.store.profile);
    res.json(await persistNonSqlStore(nonSql.store, nonSql.mode));
  });

  app.post('/api/admin/tech-stacks', requireAuth, async (req: AuthedRequest, res: Response) => {
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    const skills = parseSkillTags(
      Array.isArray(req.body?.skills)
        ? req.body.skills
        : typeof req.body?.skills === 'string'
          ? req.body.skills
          : [],
    );

    if (title.length < 2 || title.length > 80) {
      res.status(400).json({ error: 'Category title must be 2–80 characters.' });
      return;
    }
    if (description.length < 5 || description.length > 300) {
      res.status(400).json({ error: 'Category description must be 5–300 characters.' });
      return;
    }
    if (skills.length === 0) {
      res.status(400).json({ error: 'Please include at least one skill tag.' });
      return;
    }

    const item: TechStackCategory = {
      id: `tech-${crypto.randomUUID().slice(0, 8)}`,
      title,
      icon: sanitizeTechIcon(req.body?.icon),
      description,
      skills,
      status: sanitizeStatus(req.body?.status),
      order: Math.max(1, Math.min(99, Number(req.body?.order) || 1)),
      updatedAt: formatShortDate(),
    };

    const mode = await detectDatabaseMode();
    if (mode === 'supabase' && supabaseServer) {
      const { error } = await supabaseServer.from('tech_stacks').insert({
        id: item.id,
        title: item.title,
        icon: item.icon,
        description: item.description,
        skills: item.skills,
        status: item.status,
        display_order: item.order,
        updated_at: item.updatedAt,
      });
      if (!error) {
        res.status(201).json(await mirrorSqlToStorage());
        return;
      }
    }

    const nonSql = await loadMutableNonSqlStore();
    nonSql.store.techStacks.push(item);
    nonSql.store.techStacks.sort((a, b) => a.order - b.order);
    res.status(201).json(await persistNonSqlStore(nonSql.store, nonSql.mode));
  });

  app.patch('/api/admin/tech-stacks/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const mode = await detectDatabaseMode();
    if (mode === 'supabase' && supabaseServer) {
      const updates: Partial<SupabaseTechStackRow> = { updated_at: formatShortDate() };
      if (typeof req.body?.title === 'string') {
        const title = req.body.title.trim();
        if (title.length < 2 || title.length > 80) {
          res.status(400).json({ error: 'Category title must be 2–80 characters.' });
          return;
        }
        updates.title = title;
      }
      if (typeof req.body?.description === 'string') {
        const description = req.body.description.trim();
        if (description.length < 5 || description.length > 300) {
          res.status(400).json({ error: 'Category description must be 5–300 characters.' });
          return;
        }
        updates.description = description;
      }
      if (req.body?.skills !== undefined) {
        const skills = parseSkillTags(
          Array.isArray(req.body.skills) ? req.body.skills : String(req.body.skills || ''),
        );
        if (skills.length === 0) {
          res.status(400).json({ error: 'Please include at least one skill tag.' });
          return;
        }
        updates.skills = skills;
      }
      if (req.body?.icon !== undefined) updates.icon = sanitizeTechIcon(req.body.icon);
      if (req.body?.status !== undefined) updates.status = sanitizeStatus(req.body.status);
      if (req.body?.order !== undefined) {
        updates.display_order = Math.max(1, Math.min(99, Number(req.body.order) || 1));
      }

      const { error } = await supabaseServer
        .from('tech_stacks')
        .update(updates)
        .eq('id', req.params.id);
      if (!error) {
        res.json(await mirrorSqlToStorage());
        return;
      }
    }

    const nonSql = await loadMutableNonSqlStore();
    const item = nonSql.store.techStacks.find((t) => t.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Technical stack category not found.' });
      return;
    }

    if (typeof req.body?.title === 'string') {
      const title = req.body.title.trim();
      if (title.length < 2 || title.length > 80) {
        res.status(400).json({ error: 'Category title must be 2–80 characters.' });
        return;
      }
      item.title = title;
    }
    if (typeof req.body?.description === 'string') {
      const description = req.body.description.trim();
      if (description.length < 5 || description.length > 300) {
        res.status(400).json({ error: 'Category description must be 5–300 characters.' });
        return;
      }
      item.description = description;
    }
    if (req.body?.skills !== undefined) {
      const skills = parseSkillTags(
        Array.isArray(req.body.skills) ? req.body.skills : String(req.body.skills || ''),
      );
      if (skills.length === 0) {
        res.status(400).json({ error: 'Please include at least one skill tag.' });
        return;
      }
      item.skills = skills;
    }
    if (req.body?.icon !== undefined) item.icon = sanitizeTechIcon(req.body.icon);
    if (req.body?.status !== undefined) item.status = sanitizeStatus(req.body.status);
    if (req.body?.order !== undefined) {
      item.order = Math.max(1, Math.min(99, Number(req.body.order) || 1));
    }
    item.updatedAt = formatShortDate();
    nonSql.store.techStacks.sort((a, b) => a.order - b.order);
    res.json(await persistNonSqlStore(nonSql.store, nonSql.mode));
  });

  app.delete('/api/admin/tech-stacks/:id', requireAuth, async (req: AuthedRequest, res: Response) => {
    const mode = await detectDatabaseMode();
    if (mode === 'supabase' && supabaseServer) {
      const { error } = await supabaseServer.from('tech_stacks').delete().eq('id', req.params.id);
      if (!error) {
        res.json(await mirrorSqlToStorage());
        return;
      }
    }

    const nonSql = await loadMutableNonSqlStore();
    const before = nonSql.store.techStacks.length;
    nonSql.store.techStacks = nonSql.store.techStacks.filter((t) => t.id !== req.params.id);
    if (nonSql.store.techStacks.length === before) {
      res.status(404).json({ error: 'Technical stack category not found.' });
      return;
    }
    res.json(await persistNonSqlStore(nonSql.store, nonSql.mode));
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
