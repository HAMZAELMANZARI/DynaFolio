-- Ehtshamul Portfolio & CMS — Supabase PostgreSQL Schema & Storage Buckets
-- Run this script in your Supabase Dashboard -> SQL Editor.

create table if not exists public.projects (
  id text primary key,
  title text not null check (char_length(title) between 2 and 120),
  stack text not null check (char_length(stack) between 2 and 120),
  description text not null check (char_length(description) between 10 and 500),
  image_url text not null default '',
  live_url text not null default '',
  github_url text not null default '',
  status text not null default 'Published' check (status in ('Published', 'Draft')),
  featured boolean not null default true,
  updated_at text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.blogs (
  id text primary key,
  title text not null check (char_length(title) between 4 and 160),
  summary text not null check (char_length(summary) between 10 and 350),
  content text not null check (char_length(content) between 20 and 15000),
  read_time text not null default '5 min read',
  reads integer not null default 0 check (reads >= 0),
  status text not null default 'Published' check (status in ('Published', 'Draft')),
  featured boolean not null default true,
  published_at text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id text primary key,
  name text not null check (char_length(name) between 2 and 100),
  email text not null check (char_length(email) between 3 and 160),
  message text not null check (char_length(message) between 5 and 2000),
  read boolean not null default false,
  created_at_label text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.site_profile (
  id text primary key,
  brand_initial text not null default 'E',
  brand_name text not null default 'Ehtshamul',
  availability_text text not null,
  hero_headline text not null,
  hero_bio text not null,
  portrait_url text not null default '',
  portrait_title text not null,
  portrait_subtitle text not null,
  experience_label text not null default '3+ yrs',
  projects_heading text not null default 'Selected projects',
  projects_subtitle text not null default '',
  skills_heading text not null default 'Technical stack',
  skills_subtitle text not null default '',
  blog_heading text not null default 'Recent writing',
  blog_subtitle text not null default '',
  contact_heading text not null default 'Start a conversation',
  contact_subtitle text not null default '',
  contact_email text not null,
  github_handle text not null,
  github_url text not null,
  footer_text text not null,
  updated_at text not null
);

create table if not exists public.tech_stacks (
  id text primary key,
  title text not null check (char_length(title) between 2 and 80),
  icon text not null default 'web',
  description text not null check (char_length(description) between 5 and 300),
  skills jsonb not null default '[]'::jsonb,
  status text not null default 'Published' check (status in ('Published', 'Draft')),
  display_order integer not null default 1,
  updated_at text not null,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security
alter table public.projects enable row level security;
alter table public.blogs enable row level security;
alter table public.messages enable row level security;
alter table public.site_profile enable row level security;
alter table public.tech_stacks enable row level security;

-- Explicit schema & table grants required for Supabase PostgREST roles
grant usage on schema public to anon, authenticated, service_role;
grant select on public.projects, public.blogs, public.site_profile, public.tech_stacks to anon;
grant insert on public.messages to anon;
grant select, insert, update, delete on public.projects, public.blogs, public.messages, public.site_profile, public.tech_stacks to authenticated;
grant all on public.projects, public.blogs, public.messages, public.site_profile, public.tech_stacks to service_role;

-- Public read access to Published items only
drop policy if exists "Public can read published projects" on public.projects;
create policy "Public can read published projects"
  on public.projects for select
  using (status = 'Published');

drop policy if exists "Authenticated admins manage projects" on public.projects;
create policy "Authenticated admins manage projects"
  on public.projects for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

drop policy if exists "Public can read published blogs" on public.blogs;
create policy "Public can read published blogs"
  on public.blogs for select
  using (status = 'Published');

drop policy if exists "Authenticated admins manage blogs" on public.blogs;
create policy "Authenticated admins manage blogs"
  on public.blogs for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

drop policy if exists "Public can read site profile" on public.site_profile;
create policy "Public can read site profile"
  on public.site_profile for select
  using (true);

drop policy if exists "Authenticated admins manage site profile" on public.site_profile;
create policy "Authenticated admins manage site profile"
  on public.site_profile for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

drop policy if exists "Public can read published tech stacks" on public.tech_stacks;
create policy "Public can read published tech stacks"
  on public.tech_stacks for select
  using (status = 'Published');

drop policy if exists "Authenticated admins manage tech stacks" on public.tech_stacks;
create policy "Authenticated admins manage tech stacks"
  on public.tech_stacks for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

-- Public contact form can insert inquiries; only authenticated admins can read/update/delete
drop policy if exists "Public can submit contact messages" on public.messages;
create policy "Public can submit contact messages"
  on public.messages for insert
  with check (
    char_length(btrim(name)) between 2 and 100
    and char_length(btrim(email)) between 3 and 160
    and email like '%_@_%._%'
    and char_length(btrim(message)) between 5 and 2000
  );

drop policy if exists "Authenticated admins manage messages" on public.messages;
create policy "Authenticated admins manage messages"
  on public.messages for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

-- ============================================================================
-- Supabase Storage Buckets & Policies (portfolio-assets & portfolio-data)
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'portfolio-assets',
  'portfolio-assets',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'portfolio-data',
  'portfolio-data',
  false,
  5242880,
  array['application/json']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Public buckets serve objects via the public object URL; an explicit
-- SELECT policy would additionally allow clients to list every file.
-- Intentionally no broad SELECT policy on storage.objects for portfolio-assets.

drop policy if exists "Authenticated manage portfolio-assets" on storage.objects;
create policy "Authenticated manage portfolio-assets"
  on storage.objects for all
  using (bucket_id = 'portfolio-assets' and auth.role() = 'authenticated')
  with check (bucket_id = 'portfolio-assets' and auth.role() = 'authenticated');

drop policy if exists "Authenticated manage portfolio-data" on storage.objects;
create policy "Authenticated manage portfolio-data"
  on storage.objects for all
  using (bucket_id = 'portfolio-data' and auth.role() = 'authenticated')
  with check (bucket_id = 'portfolio-data' and auth.role() = 'authenticated');

-- Atomic read counter RPC for published blog articles
create or replace function public.increment_blog_read(blog_id text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  new_reads integer;
begin
  update public.blogs
  set reads = reads + 1
  where id = blog_id and status = 'Published'
  returning reads into new_reads;

  return coalesce(new_reads, 0);
end;
$$;

-- Only the server (service_role) calls this RPC; do not expose to anon/authenticated.
revoke all on function public.increment_blog_read(text) from public;
revoke all on function public.increment_blog_read(text) from anon;
revoke all on function public.increment_blog_read(text) from authenticated;
grant execute on function public.increment_blog_read(text) to service_role;

-- Seed initial portfolio projects (pointing to Supabase Storage portfolio-assets)
insert into public.projects (id, title, stack, description, image_url, live_url, github_url, status, featured, updated_at)
values
  ('proj-taskflow', 'TaskFlow MERN Workspace', 'MongoDB · Express · React · JWT', 'Collaborative sprint board with role-based access control, optimistic updates, and rate-limited REST endpoints.', 'https://dannqznvymfblccpvsls.supabase.co/storage/v1/object/public/portfolio-assets/images/project_taskflow_1796043858850.jpg', 'https://taskflow-demo.ehtshamul.dev', 'https://github.com/ehtshamul/taskflow-mern-workspace', 'Published', true, 'Nov 24, 2026'),
  ('proj-shoppulse', 'ShopPulse Inventory API', 'Node.js · MongoDB · Helmet · CORS', 'Multi-warehouse order and stock tracking service with aggregation pipelines, webhook alerts, and CSV exports.', 'https://dannqznvymfblccpvsls.supabase.co/storage/v1/object/public/portfolio-assets/images/project_shoppulse_1796043859087.jpg', 'https://shoppulse-api.ehtshamul.dev', 'https://github.com/ehtshamul/shoppulse-inventory-api', 'Published', true, 'Nov 19, 2026'),
  ('proj-devnotes', 'DevNotes Markdown CMS', 'Express · Mongoose · Bootstrap', 'Lightweight publishing engine with draft/published workflows, image fallback handling, and instant search.', 'https://dannqznvymfblccpvsls.supabase.co/storage/v1/object/public/portfolio-assets/images/project_devnotes_1796043859153.jpg', 'https://devnotes.ehtshamul.dev', 'https://github.com/ehtshamul/devnotes-markdown-cms', 'Published', true, 'Nov 11, 2026'),
  ('proj-authguard', 'AuthGuard JWT Starter', 'Node.js · JWT · Rate Limit', 'Hardened authentication microservice featuring HS256 token rotation, sliding-window rate limits, and Helmet headers.', '', 'https://authguard.ehtshamul.dev', 'https://github.com/ehtshamul/authguard-jwt-starter', 'Draft', false, 'Nov 28, 2026'),
  ('proj-pulsestream', 'PulseStream Webhook Relay', 'Express · Redis · MongoDB', 'Idempotent webhook delivery queue with exponential backoff retries, signature verification, and dead-letter inspection.', '', 'https://pulsestream.ehtshamul.dev', 'https://github.com/ehtshamul/pulsestream-webhook-relay', 'Published', false, 'Nov 02, 2026'),
  ('proj-ledgersync', 'LedgerSync Aggregation Engine', 'MongoDB · Node.js · React', 'Real-time expense reconciliation dashboard built on MongoDB time-series collections and streaming CSV imports.', '', 'https://ledgersync.ehtshamul.dev', 'https://github.com/ehtshamul/ledgersync-engine', 'Published', false, 'Oct 21, 2026')
on conflict (id) do nothing;

-- Migrate any previously seeded local asset URLs to Supabase Storage URLs
update public.projects
set image_url = replace(
  image_url,
  '/src/assets/images/',
  'https://dannqznvymfblccpvsls.supabase.co/storage/v1/object/public/portfolio-assets/images/'
)
where image_url like '/src/assets/images/%';

-- Seed initial blog posts
insert into public.blogs (id, title, summary, content, read_time, reads, status, featured, published_at)
values
  ('blog-helmet-cors', 'Hardening Express APIs with Helmet, CORS, and Rate Limiting', 'A practical checklist for securing public portfolio endpoints and admin mutations against abuse.', E'Securing a production Express API requires layered defenses before a request ever reaches your Mongoose controllers.\n\n1. HTTP Security Headers\nConfiguring strict security headers blocks MIME-type sniffing, clickjacking frames, and unsafe referrer leakage.\n\n2. Origin-Scoped CORS\nAvoid wildcard Access-Control-Allow-Origin headers on credentialed routes.\n\n3. Sliding-Window Rate Limiting\nProtect authentication and contact endpoints with tight per-IP budgets.', '6 min read', 640, 'Published', true, 'Nov 18, 2026'),
  ('blog-image-fallbacks', 'Designing Resilient Image Fallbacks for Dynamic CMS Cards', 'How to keep project and blog grids crisp when uploaded media fails or awaits optimization.', E'Dynamic CMS portfolios frequently mix high-resolution screenshots with draft entries that do not yet have final artwork.\n\n1. Reserve Fixed Aspect Containers\nAlways lock media slots with aspect-video or aspect-square containers.\n\n2. Graceful Error Replacement\nAttach an onError handler that swaps the broken image frame for a structured typographic surface.', '5 min read', 412, 'Published', true, 'Nov 04, 2026'),
  ('blog-mongo-indexes', 'Compound Indexing Strategies for Multi-Tenant MongoDB Queries', 'Follow the Equality-Sort-Range rule to eliminate collection scans under growing document workloads.', 'Applying the Equality-Sort-Range (ESR) pattern lets MongoDB satisfy both the filter predicate and sort order directly from memory.', '7 min read', 148, 'Published', false, 'Oct 28, 2026'),
  ('blog-jwt-rotation', 'Stateless HS256 JWT Validation Without External Dependencies', 'Understanding header, payload, and constant-time HMAC signature verification in Node.js crypto.', 'Using crypto.timingSafeEqual prevents timing side-channel leaks when comparing base64url HMAC-SHA256 signatures.', '4 min read', 95, 'Published', false, 'Oct 15, 2026'),
  ('blog-react-optimistic', 'Optimistic State Rollbacks in React CRUD Dashboards', 'Keeping admin table edits instantaneous while safely recovering from validation or network errors.', 'Snapshot the prior list state before issuing a PATCH or DELETE mutation and restore on error.', '5 min read', 62, 'Published', false, 'Oct 03, 2026'),
  ('blog-mongoose-lean', 'Speeding Up Read-Heavy Express Routes with Mongoose Lean Queries', 'Skip full document hydration on public portfolio feeds to cut response serialization overhead.', 'Appending .lean() returns plain JavaScript objects directly from the driver, lowering memory allocation.', '4 min read', 38, 'Published', false, 'Sep 22, 2026'),
  ('blog-contact-validation', 'Sanitizing Public Contact Forms Against Payload Bloating', 'Enforcing strict field length caps, email normalization, and JSON body size limits in Express.', 'Set express.json({ limit: ''64kb'' }) globally and validate every incoming contact field before persisting.', '3 min read', 25, 'Published', false, 'Sep 09, 2026'),
  ('blog-draft-workflows', 'Structuring Draft vs Published Content Pipelines in a Portfolio CMS', 'Designing clean public projections so unpublished case studies stay isolated behind JWT auth.', 'Keep separate public projections returning only Published records while reserving draft visibility for authenticated admin routes.', '5 min read', 0, 'Draft', false, 'Nov 26, 2026')
on conflict (id) do nothing;

-- Seed initial contact inquiries
insert into public.messages (id, name, email, message, read, created_at_label)
values
  ('msg-1', 'Sara Ahmed', 'sara@company.io', 'Interested in discussing a senior MERN full-stack contract for our Q1 analytics portal.', false, '2h ago'),
  ('msg-2', 'Tariq Mahmood', 'tariq@northstar.dev', 'Loved your write-up on Express rate limiting—would love to connect on GitHub.', false, 'Nov 27'),
  ('msg-3', 'Nadia Khan', 'nadia@finledger.co', 'We are migrating our inventory API to Node.js and MongoDB and would like to schedule an architecture review.', false, 'Nov 25'),
  ('msg-4', 'Daniel Brooks', 'dbrooks@cloudscale.io', 'Reaching out regarding a full-stack engineer opening on our developer platform team.', false, 'Nov 22'),
  ('msg-5', 'Amina Farooq', 'amina@studio9.pk', 'Thanks for sharing the DevNotes CMS repo—clean schema validation setup.', true, 'Nov 14'),
  ('msg-6', 'Omar Siddiqui', 'omar@metriclabs.dev', 'Would you be available for a technical consultation on JWT session rotation next month?', true, 'Nov 08')
on conflict (id) do nothing;

-- Seed initial site profile
insert into public.site_profile (
  id, brand_initial, brand_name, availability_text, hero_headline, hero_bio,
  portrait_url, portrait_title, portrait_subtitle, experience_label,
  projects_heading, projects_subtitle, skills_heading, skills_subtitle,
  blog_heading, blog_subtitle, contact_heading, contact_subtitle,
  contact_email, github_handle, github_url, footer_text, updated_at
)
values (
  'primary',
  'E',
  'Ehtshamul',
  'Available for full-stack roles',
  'Building resilient MERN applications from database schema to UI.',
  'I am Ehtshamul, a full-stack web developer specializing in MongoDB, Express.js, React, and Node.js. I ship fast, JWT-secured web products with clean APIs and thoughtful interfaces.',
  'https://dannqznvymfblccpvsls.supabase.co/storage/v1/object/public/portfolio-assets/images/developer_portrait_1796043857192.jpg',
  'Ehtshamul',
  'MERN Stack · REST APIs · JWT Auth',
  '3+ yrs',
  'Selected projects',
  'Production-ready applications managed dynamically through the portfolio CMS.',
  'Technical stack',
  'Tools and security practices used across client interfaces, APIs, and data layers.',
  'Recent writing',
  'Engineering notes on Express security, MongoDB modeling, and frontend architecture.',
  'Start a conversation',
  'Looking for a full-stack MERN developer for your team or product? Send a message directly to my admin inbox—I typically reply within one business day.',
  'hello@ehtshamul.dev',
  'github.com/ehtshamul',
  'https://github.com/ehtshamul',
  '© 2026 Ehtshamul. Built with MongoDB, Express, React & Node.js.',
  'Nov 30, 2026'
)
on conflict (id) do nothing;

-- Seed initial technical stack categories
insert into public.tech_stacks (id, title, icon, description, skills, status, display_order, updated_at)
values
  ('tech-frontend', 'Frontend', 'web', 'Responsive mobile-first layouts, accessible forms, and dynamic client-side state updates without page reloads.', '["React", "JavaScript ES6+", "Bootstrap 5", "CSS3"]'::jsonb, 'Published', 1, 'Nov 30, 2026'),
  ('tech-backend', 'Backend & Data', 'dns', 'Modular REST APIs, schema validation, CRUD controllers, and MongoDB aggregation queries.', '["Node.js", "Express.js", "MongoDB", "Mongoose"]'::jsonb, 'Published', 2, 'Nov 30, 2026'),
  ('tech-security', 'Auth & Security', 'shield', 'Hardened Express middleware stacks protecting admin routes and public contact endpoints.', '["JWT", "Helmet", "Rate Limiting", "CORS"]'::jsonb, 'Published', 3, 'Nov 30, 2026')
on conflict (id) do nothing;

