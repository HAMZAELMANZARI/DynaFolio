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
  with check (true);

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

drop policy if exists "Public read portfolio-assets" on storage.objects;
create policy "Public read portfolio-assets"
  on storage.objects for select
  using (bucket_id = 'portfolio-assets');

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

grant execute on function public.increment_blog_read(text) to anon, authenticated;

