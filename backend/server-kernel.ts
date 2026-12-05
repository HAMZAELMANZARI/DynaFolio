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
} from '../shared/types.ts';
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
} from '../shared/portfolioUtils.ts';
import { logger } from './server/logger.ts';

interface StoreData {
  profile: SiteProfile;
  projects: Project[];
  techStacks: TechStackCategory[];
  blogs: BlogPost[];
  messages: ContactMessage[];
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

type AppRole = 'admin' | 'reviewer' | 'member';

interface AuthUser {
  id: string;
  email: string;
  role: AppRole;
  exp: number;
}

interface AuthedRequest extends Request {
  authUser?: AuthUser;
}

interface SupabaseProjectRow {
  id: string; owner_id?: string | null; title: string; stack: string; description: string;
  image_url: string; live_url: string; github_url: string; status: string; featured: boolean; updated_at: string;
}
interface SupabaseBlogRow {
  id: string; owner_id?: string | null; title: string; summary: string; content: string; read_time: string; reads: number;
  status: string; featured: boolean; published_at: string;
}
interface SupabaseMessageRow {
  id: string; owner_id?: string | null; name: string; email: string; message: string; read: boolean; created_at_label: string;
}
interface SupabaseSiteProfileRow {
  id: string; owner_id?: string | null; brand_initial: string; brand_name: string; availability_text: string; hero_headline: string; hero_bio: string;
  portrait_url: string; portrait_title: string; portrait_subtitle: string; experience_label: string; projects_heading: string; projects_subtitle: string;
  skills_heading: string; skills_subtitle: string; blog_heading: string; blog_subtitle: string; contact_heading: string; contact_subtitle: string;
  contact_email: string; github_handle: string; github_url: string; footer_text: string; updated_at: string;
}
interface SupabaseTechStackRow {
  id: string; owner_id?: string | null; title: string; icon: string; description: string; skills: string[] | string | null;
  status: string; display_order: number; updated_at: string;
}

const PORT = Number(process.env.PORT) || 3000;
const ENV_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@ehtshamul.dev').trim().toLowerCase();

function readTrustProxy(): boolean | number | string {
  const raw = (process.env.TRUST_PROXY || '').trim().toLowerCase();
  if (!raw || raw === 'false') return false;
  if (raw === 'true') return true;
  if (/^\d+$/.test(raw)) return Number(raw);
  return raw;
}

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

const SUPABASE_AUTH_KEY = (
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  ''
).trim();

// Publishable client used only for password sign-in (returns the user's JWT).
const supabaseAuth: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_AUTH_KEY
    ? createClient(SUPABASE_URL, SUPABASE_AUTH_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

const SCHEMA_SQL_PATH = path.resolve(import.meta.dirname, '..', 'supabase', 'schema.sql');
const LOCAL_IMAGES_DIR = path.resolve(import.meta.dirname, '..', 'frontend', 'src', 'assets', 'images');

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
    projects: Array.isArray(parsed.projects) ? parsed.projects : [],
    blogs: Array.isArray(parsed.blogs) ? parsed.blogs : [],
    messages: Array.isArray(parsed.messages) ? parsed.messages : [],
  };
}

function defaultUserStore(email: string, displayName?: string): StoreData {
  const base = normalizeStoreData({});
  const name = (displayName || email.split('@')[0] || 'User').trim().slice(0, 60);
  base.profile = {
    ...base.profile,
    brandName: name,
    brandInitial: (name[0] || 'U').toUpperCase(),
    portraitTitle: name,
    contactEmail: email,
    githubHandle: `github.com/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    githubUrl: `https://github.com/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    heroHeadline: `${name}'s portfolio`,
    heroBio: `Welcome to ${name}'s portfolio. Update this profile from your dashboard.`,
    updatedAt: formatShortDate(),
  };
  base.projects = [];
  base.blogs = [];
  base.messages = [];
  return base;
}

function userSlugFromEmail(email: string): string {
  return email.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'user';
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

function dataObjectPath(filename: string, ownerId?: string): string {
  const safeOwner = (ownerId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  return safeOwner ? `owners/${safeOwner}/${filename}` : filename;
}

async function loadStoreFromSupabaseStorage(ownerId?: string): Promise<StoreData | null> {
  if (!supabaseServer) return null;
  try {
    const { data, error } = await supabaseServer.storage
      .from(PORTFOLIO_DATA_BUCKET)
      .download(dataObjectPath('portfolio-store.json', ownerId));
    if (error || !data) return null;
    const text = await data.text();
    const parsed = JSON.parse(text) as Partial<StoreData>;
    if (!Array.isArray(parsed.projects) || !Array.isArray(parsed.blogs)) return null;
    return normalizeStoreData(parsed);
  } catch (err) {
    logger.warn('Unable to load Supabase storage bundle', { error: err instanceof Error ? err.message : String(err) });
    return null;
  }
}

async function ensureStore(): Promise<StoreData> {
  return (await loadStoreFromSupabaseStorage()) ?? normalizeStoreData({});
}

async function saveStore(data: StoreData): Promise<void> {
  await uploadStoreBundleToSupabaseStorage(data);
}

async function ensureUserStore(
  userId: string,
  email = '',
  displayName = '',
): Promise<StoreData> {
  return (await loadStoreFromSupabaseStorage(userId)) ?? defaultUserStore(email, displayName);
}

async function saveUserStore(userId: string, data: StoreData): Promise<void> {
  await uploadStoreBundleToSupabaseStorage(data, userId);
}

async function getPublicUserStoreBySlug(
  slug: string,
): Promise<{ userId: string; email: string; store: StoreData } | null> {
  if (!supabaseServer) return null;
  const owner = await getOwnerBySlug(slug);
  if (!owner) return null;
  const store = await loadStoreFromSupabaseStorage(owner.userId);
  if (!store) return null;
  return { userId: owner.userId, email: owner.email, store };
}

let ownerScopedCache: boolean | null = null;
let ownerScopedCacheAt = 0;
async function hasOwnerScopedContent(): Promise<boolean> {
  if (!supabaseServer) return false;
  if (ownerScopedCache === true) return true;
  if (ownerScopedCache !== null && Date.now() - ownerScopedCacheAt < 60_000) return ownerScopedCache;
  try {
    const { error } = await supabaseServer.from('projects').select('owner_id').limit(1);
    ownerScopedCache = !error;
    ownerScopedCacheAt = Date.now();
    return ownerScopedCache;
  } catch (err) {
    logger.warn('Owner-scoped content probe failed', { error: err instanceof Error ? err.message : String(err) });
    ownerScopedCache = false;
    ownerScopedCacheAt = Date.now();
    return false;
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
  } catch (err) {
    logger.warn('Supabase schema probe failed; falling back', { error: err instanceof Error ? err.message : String(err) });
  }
  const storageData = await loadStoreFromSupabaseStorage();
  if (storageData) return 'supabase-storage';
  return 'local-preview';
}

async function getOwnerBySlug(slug: string): Promise<{ userId: string; email: string; slug: string; name: string; headline: string } | null> {
  if (!supabaseServer) return null;
  const clean = slug.toLowerCase().trim();
  try {
    const { data, error } = await supabaseServer.from('public_portfolio_directory').select('*').eq('slug', clean).maybeSingle();
    if (!error && data) return { userId: String(data.user_id), email: String(data.email||''), slug: String(data.slug||clean), name: String(data.name||'User'), headline: String(data.headline||'') };
  } catch (err) {
    logger.warn('Directory owner lookup failed', { slug: clean, error: err instanceof Error ? err.message : String(err) });
  }
  try {
    const { data: prof } = await supabaseServer.from('profiles').select('id,email,portfolio_slug,display_name,headline').eq('portfolio_slug', clean).maybeSingle();
    if (prof) return { userId: String(prof.id), email: String(prof.email||''), slug: clean, name: String(prof.display_name||prof.email||'User'), headline: String(prof.headline||'') };
  } catch (err) {
    logger.warn('Profile owner lookup failed', { slug: clean, error: err instanceof Error ? err.message : String(err) });
  }
  return null;
}

async function ensureUserProfileSlug(user: AuthUser): Promise<string> {
  if (!supabaseServer) return userSlugFromEmail(user.email || user.id);
  const slug = userSlugFromEmail(user.email || user.id);
  try {
    await supabaseServer.from('profiles').upsert({ id: user.id, email: user.email, portfolio_slug: slug, display_name: user.email.split('@')[0] || 'User' }, { onConflict: 'id' });
  } catch (err) {
    logger.warn('Profile slug upsert failed', { userId: user.id, error: err instanceof Error ? err.message : String(err) });
  }
  return slug;
}

async function listPublicUsersSupabase(): Promise<Array<{ slug: string; name: string; headline: string }>> {
  if (!supabaseServer) return [];
  try {
    const { data, error } = await supabaseServer.from('public_portfolio_directory').select('user_id,slug,name,headline').order('name', { ascending: true });
    if (!error && Array.isArray(data)) return data.map((r: any) => ({ slug: String(r.slug||''), name: String(r.name||'User'), headline: String(r.headline||'') })).filter((u:any)=>u.slug);
  } catch (err) {
    logger.warn('Public directory lookup failed', { error: err instanceof Error ? err.message : String(err) });
  }
  return [];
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

async function loadAllFromSupabase(ownerId?: string): Promise<StoreData | null> {
  if (!supabaseServer) return null;
  if (!ownerId && (await hasOwnerScopedContent())) return null;
  const ownerFilter = ownerId || null;
  const projectsQ = supabaseServer.from('projects').select('*').order('created_at', { ascending: false });
  const blogsQ = supabaseServer.from('blogs').select('*').order('created_at', { ascending: false });
  const messagesQ = supabaseServer.from('messages').select('*').order('created_at', { ascending: false });
  const profileQ = supabaseServer.from('site_profile').select('*');
  const techQ = supabaseServer.from('tech_stacks').select('*').order('display_order', { ascending: true });
  if (ownerFilter) {
    projectsQ.eq('owner_id', ownerFilter);
    blogsQ.eq('owner_id', ownerFilter);
    messagesQ.eq('owner_id', ownerFilter);
    profileQ.eq('owner_id', ownerFilter);
    techQ.eq('owner_id', ownerFilter);
  } else {
    profileQ.eq('id', 'primary');
  }
  const [projectsRes, blogsRes, messagesRes, profileRes, techRes] = await Promise.all([
    projectsQ, blogsQ, messagesQ, ownerFilter ? profileQ.maybeSingle() : profileQ.maybeSingle(), techQ,
  ]);

  if (isSupabaseSchemaMissing(projectsRes.error) || isSupabaseSchemaMissing(blogsRes.error) || isSupabaseSchemaMissing(messagesRes.error)) return null;
  if (projectsRes.error) throw new Error(projectsRes.error.message);
  if (blogsRes.error) throw new Error(blogsRes.error.message);
  if (messagesRes.error) throw new Error(messagesRes.error.message);

  const profile = !profileRes.error && profileRes.data ? mapProfileRow(profileRes.data as SupabaseSiteProfileRow) : structuredClone(DEFAULT_SITE_PROFILE);
  const techStacks = !techRes.error && Array.isArray(techRes.data) && techRes.data.length > 0 ? (techRes.data as SupabaseTechStackRow[]).map(mapTechStackRow) : (ownerFilter ? [] : structuredClone(DEFAULT_TECH_STACKS));
  return {
    profile, techStacks,
    projects: ((projectsRes.data || []) as SupabaseProjectRow[]).map(mapProjectRow),
    blogs: ((blogsRes.data || []) as SupabaseBlogRow[]).map(mapBlogRow),
    messages: ((messagesRes.data || []) as SupabaseMessageRow[]).map(mapMessageRow),
  };
}

async function uploadStoreBundleToSupabaseStorage(store: StoreData, ownerId?: string): Promise<string[]> {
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
    const objectPath = dataObjectPath(file.name, ownerId);
    const body = Buffer.from(JSON.stringify(file.content, null, 2), 'utf8');
    const { error } = await supabaseServer.storage
      .from(PORTFOLIO_DATA_BUCKET)
      .upload(objectPath, body, {
        contentType: 'application/json; charset=utf-8',
        upsert: true,
      });
    if (error) {
      throw new Error(
        error.message || `Failed uploading ${objectPath} to Supabase Storage bucket ${PORTFOLIO_DATA_BUCKET}.`,
      );
    }
    uploaded.push(`${PORTFOLIO_DATA_BUCKET}/${objectPath}`);
  }
  return uploaded;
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

async function syncOwnerSchemaDataToStorage(owner: AuthUser): Promise<StorageSyncResult> {
  if (!supabaseServer || !SUPABASE_URL) {
    throw new Error('Supabase URL and key are required to sync to Supabase Storage.');
  }

  const buckets = await ensureStorageBucketsIfPrivileged();

  let currentStore: StoreData | null = null;
  try {
    currentStore = await loadAllFromSupabase(owner.id);
  } catch (err) {
    logger.warn('Owner SQL sync source unavailable; trying Storage', {
      ownerId: owner.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }
  const sqlWasActive = Boolean(currentStore);
  if (!currentStore) {
    currentStore =
      (await loadStoreFromSupabaseStorage(owner.id)) ||
      defaultUserStore(owner.email, owner.email.split('@')[0]);
  }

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

  const bundle = transformSchemaDataForStorage(currentStore, SUPABASE_URL);
  const transformedStore: StoreData = {
    profile: bundle.profile,
    techStacks: bundle.techStacks,
    projects: bundle.projects,
    blogs: bundle.blogs,
    messages: bundle.messages,
  };

  if (sqlWasActive) {
    for (const proj of transformedStore.projects) {
      if (!proj.imageUrl) continue;
      const { error } = await supabaseServer
        .from('projects')
        .update({ image_url: proj.imageUrl })
        .eq('id', proj.id)
        .eq('owner_id', owner.id);
      if (error) {
        logger.warn('Project image URL sync failed', {
          ownerId: owner.id,
          projectId: proj.id,
          error: error.message,
        });
      }
    }
  }

  const uploadedDataFiles = await uploadStoreBundleToSupabaseStorage(transformedStore, owner.id);

  return {
    buckets,
    uploadedAssets,
    uploadedDataFiles,
    syncedAt: bundle.transformedAt,
    overview: await getUserOverview(owner),
  };
}

function formatShortDate(date = new Date()): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

function getTokenExpiry(token: string): number {
  try {
    const payload = token.split('.')[1];
    if (!payload) return 0;
    const json = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      exp?: number;
    };
    return typeof json.exp === 'number' ? json.exp : 0;
  } catch {
    return 0;
  }
}

async function fetchUserRole(userId: string): Promise<AppRole | null> {
  if (!supabaseServer) return null;
  const { data, error } = await supabaseServer
    .from('user_roles')
    .select('role')
    .eq('user_id', userId);
  if (error || !data) return null;
  return resolveRoleFromRows(data.map((row) => ({ role: row.role as AppRole })));
}

async function isSuspended(userId: string): Promise<boolean> {
  if (!supabaseServer) return false;
  const { data } = await supabaseServer
    .from('profiles')
    .select('status')
    .eq('id', userId)
    .maybeSingle();
  return data?.status === 'suspended';
}

async function resolveAuthUser(token: string): Promise<AuthUser | null> {
  if (!supabaseServer || !token) return null;
  const { data, error } = await supabaseServer.auth.getUser(token);
  if (error || !data.user) return null;
  if (await isSuspended(data.user.id)) return null;
  const role = await fetchUserRole(data.user.id);
  if (!role) return null;
  return {
    id: data.user.id,
    email: data.user.email || '',
    role,
    exp: getTokenExpiry(token),
  };
}

async function countAdmins(): Promise<number | null> {
  if (!supabaseServer) return null;
  const { count, error } = await supabaseServer
    .from('user_roles')
    .select('user_id', { count: 'exact', head: true })
    .eq('role', 'admin');
  if (error) return null;
  return count ?? 0;
}

function safeIp(req: Request): string | null {
  const ip = getClientIp(req);
  return /^[0-9a-fA-F:.]+$/.test(ip) ? ip : null;
}

async function writeAudit(entry: {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  entity?: string;
  entityId?: string | null;
  req?: Request;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  if (!supabaseServer) return;
  try {
    await supabaseServer.from('audit_log').insert({
      actor_id: entry.actorId ?? null,
      actor_email: entry.actorEmail ?? null,
      action: entry.action,
      entity: entry.entity ?? null,
      entity_id: entry.entityId ?? null,
      ip: entry.req ? safeIp(entry.req) : null,
      user_agent: entry.req ? String(entry.req.headers['user-agent'] || '').slice(0, 300) : null,
      metadata: entry.metadata ?? {},
    });
  } catch (err) {
    logger.warn('Audit write failed', { action: entry.action, error: err instanceof Error ? err.message : String(err) });
  }
}

const loginAttempts = new Map<string, RateLimitBucket>();
const contactAttempts = new Map<string, RateLimitBucket>();
const WINDOW_MS = 15 * 60 * 1000;

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(
  buckets: Map<string, RateLimitBucket>,
  key: string,
  maxCount: number,
  now = Date.now(),
): { allowed: boolean; remaining: number; retryAfterSec: number } {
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

function recordAttempt(
  buckets: Map<string, RateLimitBucket>,
  key: string,
  now = Date.now(),
): void {
  const current = buckets.get(key);
  if (!current || now > current.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    current.count += 1;
  }
}

function readBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  return readCookie(req, SESSION_COOKIE_NAME);
}

let authResolver: (token: string) => Promise<AuthUser | null> = resolveAuthUser;

export function setAuthResolver(resolver?: (token: string) => Promise<AuthUser | null>): void {
  authResolver = resolver ?? resolveAuthUser;
}

async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = readBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    const user = await authResolver(token);
    if (!user) {
      res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
      return;
    }
    req.authUser = user;
    next();
  } catch (err) {
    next(err);
  }
}

async function requireAdmin(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = readBearerToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    const user = await authResolver(token);
    if (!user) {
      res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
      return;
    }
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    req.authUser = user;
    next();
  } catch (err) {
    next(err);
  }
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

const SESSION_COOKIE_NAME = 'portfolio_session';

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

function sessionCookie(token: string, expiresAt: number, secure: boolean): string {
  const maxAge = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

function clearSessionCookie(secure: boolean): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
}

function cookieIsSecure(req: Request): boolean {
  return process.env.NODE_ENV === 'production' || req.secure;
}

function requestBody(body: unknown): Record<string, unknown> {
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}

function trimmedText(body: Record<string, unknown>, key: string): string | undefined {
  const value = body[key];
  return typeof value === 'string' ? value.trim() : undefined;
}

function invalidLength(value: string | undefined, min: number, max: number): boolean {
  return value !== undefined && (value.length < min || value.length > max);
}

function parsePatchSkills(value: unknown): string[] {
  if (Array.isArray(value)) return parseSkillTags(value.map((item) => String(item || '')));
  return parseSkillTags(String(value ?? ''));
}

function validateProjectPatch(body: unknown): string | null {
  const parsed = requestBody(body);
  if (invalidLength(trimmedText(parsed, 'title'), 2, 120)) return 'Project title must be 2–120 characters.';
  if (invalidLength(trimmedText(parsed, 'stack'), 2, 120)) return 'Tech stack must be 2–120 characters.';
  if (invalidLength(trimmedText(parsed, 'description'), 10, 500)) return 'Description must be 10–500 characters.';
  return null;
}

function validateBlogPatch(body: unknown): string | null {
  const parsed = requestBody(body);
  if (invalidLength(trimmedText(parsed, 'title'), 4, 160)) return 'Blog title must be 4–160 characters.';
  if (invalidLength(trimmedText(parsed, 'summary'), 10, 350)) return 'Summary must be 10–350 characters.';
  if (invalidLength(trimmedText(parsed, 'content'), 20, 15000)) return 'Content must be 20–15,000 characters.';
  return null;
}

function validateTechStackPatch(body: unknown): string | null {
  const parsed = requestBody(body);
  if (invalidLength(trimmedText(parsed, 'title'), 2, 80)) return 'Category title must be 2–80 characters.';
  if (invalidLength(trimmedText(parsed, 'description'), 5, 300)) return 'Category description must be 5–300 characters.';
  if (parsed.skills !== undefined && parsePatchSkills(parsed.skills).length === 0) return 'Please include at least one skill tag.';
  return null;
}

async function getCurrentOverview(): Promise<AdminOverviewResponse> {
  if (supabaseServer) {
    try {
      const sbData = await loadAllFromSupabase();
      if (sbData) return computeOverview(sbData, 'supabase');
    } catch (err) {
      logger.warn('Supabase overview load failed; trying Storage', { error: err instanceof Error ? err.message : String(err) });
    }
    const storageData = await loadStoreFromSupabaseStorage();
    if (storageData) return computeOverview(storageData, 'supabase-storage');
  }
  return computeOverview(normalizeStoreData({}), 'local-preview');
}

async function getAdminOverview(): Promise<AdminOverviewResponse> {
  if (supabaseServer && (await hasOwnerScopedContent())) {
    try {
      const [projectsRes, blogsRes, messagesRes, techRes] = await Promise.all([
        supabaseServer.from('projects').select('*').order('created_at', { ascending: false }),
        supabaseServer.from('blogs').select('*').order('created_at', { ascending: false }),
        supabaseServer.from('messages').select('*').order('created_at', { ascending: false }),
        supabaseServer.from('tech_stacks').select('*').order('display_order', { ascending: true }),
      ]);
      const error =
        projectsRes.error || blogsRes.error || messagesRes.error || techRes.error;
      if (error) throw new Error(error.message);

      const store: StoreData = {
        profile: structuredClone(DEFAULT_SITE_PROFILE),
        projects: ((projectsRes.data || []) as SupabaseProjectRow[]).map(mapProjectRow),
        blogs: ((blogsRes.data || []) as SupabaseBlogRow[]).map(mapBlogRow),
        messages: ((messagesRes.data || []) as SupabaseMessageRow[]).map(mapMessageRow),
        techStacks: ((techRes.data || []) as SupabaseTechStackRow[]).map(mapTechStackRow),
      };
      return computeOverview(store, 'supabase');
    } catch (err) {
      logger.warn('Owner-scoped admin overview failed; returning empty overview', {
        error: err instanceof Error ? err.message : String(err),
      });
      const emptyStore: StoreData = {
        profile: structuredClone(DEFAULT_SITE_PROFILE),
        projects: [],
        blogs: [],
        messages: [],
        techStacks: [],
      };
      return computeOverview(emptyStore, 'supabase');
    }
  }
  return getCurrentOverview();
}

async function getUserOverview(user: AuthUser): Promise<AdminOverviewResponse> {
  if (supabaseServer) {
    try {
      const sbData = await loadAllFromSupabase(user.id);
      if (sbData) {
        if (!sbData.profile.contactEmail) sbData.profile.contactEmail = user.email;
        if (!sbData.profile.brandName || sbData.profile.brandName === DEFAULT_SITE_PROFILE.brandName) {
          sbData.profile.brandName = user.email.split('@')[0] || 'User';
        }
        return computeOverview(sbData, 'supabase');
      }
    } catch (err) {
      logger.warn('Supabase user overview load failed; trying local store', { userId: user.id, error: err instanceof Error ? err.message : String(err) });
    }
  }
  const store = await ensureUserStore(user.id, user.email, user.email.split('@')[0]);
  return computeOverview(store, supabaseServer ? 'supabase-storage' : 'local-preview');
}

export function resolveRoleFromRows(
  rows: Array<{ role: AppRole }> | null | undefined,
): AppRole | null {
  const roles = (rows || []).map((row) => row.role);
  if (roles.includes('admin')) return 'admin';
  if (roles.includes('reviewer')) return 'reviewer';
  if (roles.includes('member')) return 'member';
  return null;
}

export function hashInviteToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function isInviteTokenFormatValid(token: string): boolean {
  return /^[a-f0-9]{64}$/.test(token);
}

export function isPasswordValid(password: string): boolean {
  return password.length >= 8 && password.length <= 128;
}

export function validateInviteInput(token: string, password: string): string | null {
  if (!isInviteTokenFormatValid(token)) return 'Invitation token is invalid.';
  if (!isPasswordValid(password)) return 'Password must be between 8 and 128 characters.';
  return null;
}

export function invitationIsRedeemable(
  invitation: { expires_at?: string | null; accepted_at?: string | null; user_id?: string | null } | null | undefined,
  now = Date.now(),
): boolean {
  if (!invitation) return false;
  if (invitation.accepted_at || !invitation.user_id || !invitation.expires_at) return false;
  return new Date(invitation.expires_at).getTime() >= now;
}

export function signupRequiresConfirmation(session: unknown): boolean {
  return Boolean(session);
}

export async function claimAdminBootstrap(): Promise<boolean> {
  if (!supabaseServer) return false;
  try {
    const { data, error } = await supabaseServer.rpc('claim_admin_bootstrap');
    if (error) {
      logger.warn('Admin bootstrap claim failed', { reason: error.message });
      return false;
    }
    return data === true;
  } catch (err) {
    logger.fromError('Admin bootstrap claim threw', err);
    return false;
  }
}

export async function releaseAdminBootstrapClaim(): Promise<void> {
  if (!supabaseServer) return;
  try {
    const { error } = await supabaseServer.rpc('release_admin_bootstrap_claim');
    if (error) logger.warn('Unable to release admin bootstrap claim', { reason: error.message });
  } catch (err) {
    logger.fromError('Unable to release admin bootstrap claim', err);
  }
}

export { logger };

export type {
  StoreData,
  RateLimitBucket,
  AppRole,
  AuthUser,
  AuthedRequest,
  SupabaseProjectRow,
  SupabaseBlogRow,
  SupabaseMessageRow,
  SupabaseSiteProfileRow,
  SupabaseTechStackRow,
};

export {
  PORT,
  ENV_ADMIN_EMAIL,
  readTrustProxy,
  SUPABASE_URL,
  HAS_PRIVILEGED_SUPABASE_KEY,
  SUPABASE_KEY,
  supabaseServer,
  SUPABASE_AUTH_KEY,
  supabaseAuth,
  SCHEMA_SQL_PATH,
  LOCAL_IMAGES_DIR,
  normalizeStoreData,
  ensureStore,
  saveStore,
  defaultUserStore,
  ensureUserStore,
  saveUserStore,
  userSlugFromEmail,
  getPublicUserStoreBySlug,
  isSupabaseSchemaMissing,
  loadStoreFromSupabaseStorage,
  hasOwnerScopedContent,
  detectDatabaseMode,
  getOwnerBySlug,
  ensureUserProfileSlug,
  listPublicUsersSupabase,
  mapProjectRow,
  mapBlogRow,
  mapMessageRow,
  mapProfileRow,
  mapTechStackRow,
  loadAllFromSupabase,
  uploadStoreBundleToSupabaseStorage,
  dataObjectPath,
  ensureStorageBucketsIfPrivileged,
  syncOwnerSchemaDataToStorage,
  formatShortDate,
  getAdminOverview,
  getTokenExpiry,
  fetchUserRole,
  isSuspended,
  resolveAuthUser,
  countAdmins,
  safeIp,
  writeAudit,
  loginAttempts,
  contactAttempts,
  WINDOW_MS,
  getClientIp,
  checkRateLimit,
  recordAttempt,
  readBearerToken,
  requireAuth,
  requireAdmin,
  computeOverview,
  sanitizeStatus,
  sanitizeTechIcon,
  sanitizeUrl,
  SESSION_COOKIE_NAME,
  readCookie,
  sessionCookie,
  clearSessionCookie,
  cookieIsSecure,
  requestBody,
  trimmedText,
  invalidLength,
  parsePatchSkills,
  validateProjectPatch,
  validateBlogPatch,
  validateTechStackPatch,
  getCurrentOverview,
  getUserOverview,
};

