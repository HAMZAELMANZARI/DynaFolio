-- Per-user portfolio content isolation
-- Adds owner_id to content tables and owner-scoped RLS policies.
-- Existing rows are assigned to the first admin user when available.

alter table public.projects add column if not exists owner_id uuid references auth.users(id) on delete cascade;
alter table public.blogs add column if not exists owner_id uuid references auth.users(id) on delete cascade;
alter table public.messages add column if not exists owner_id uuid references auth.users(id) on delete cascade;
alter table public.site_profile add column if not exists owner_id uuid references auth.users(id) on delete cascade;
alter table public.tech_stacks add column if not exists owner_id uuid references auth.users(id) on delete cascade;

-- Backfill owner_id for legacy single-portfolio rows
do $$
declare
  admin_id uuid;
begin
  select ur.user_id into admin_id
  from public.user_roles ur
  where ur.role = 'admin'
  order by ur.granted_at asc nulls last
  limit 1;

  if admin_id is not null then
    update public.projects set owner_id = admin_id where owner_id is null;
    update public.blogs set owner_id = admin_id where owner_id is null;
    update public.messages set owner_id = admin_id where owner_id is null;
    update public.site_profile set owner_id = admin_id where owner_id is null;
    update public.tech_stacks set owner_id = admin_id where owner_id is null;
  end if;
end $$;

create index if not exists projects_owner_id_idx on public.projects(owner_id);
create index if not exists blogs_owner_id_idx on public.blogs(owner_id);
create index if not exists messages_owner_id_idx on public.messages(owner_id);
create index if not exists site_profile_owner_id_idx on public.site_profile(owner_id);
create index if not exists tech_stacks_owner_id_idx on public.tech_stacks(owner_id);

-- Site profile: move from single primary row to one row per owner.
-- Keep id='primary' compatibility by allowing owner-specific rows; app should query by owner_id.
alter table public.site_profile drop constraint if exists site_profile_pkey;
alter table public.site_profile add column if not exists pk bigserial;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'site_profile_pk_pkey') then
    alter table public.site_profile add constraint site_profile_pk_pkey primary key (pk);
  end if;
end $$;
-- Use a full unique constraint (not partial) so PostgREST upsert(onConflict: owner_id) works.
drop index if exists site_profile_owner_unique;
alter table public.site_profile drop constraint if exists site_profile_owner_unique;
alter table public.site_profile add constraint site_profile_owner_unique unique (owner_id);

-- Public profile directory slug support
alter table public.profiles add column if not exists portfolio_slug text;
alter table public.profiles add column if not exists display_name text;
alter table public.profiles add column if not exists headline text;
create unique index if not exists profiles_portfolio_slug_unique on public.profiles(portfolio_slug) where portfolio_slug is not null;

-- Drop legacy permissive policies that allow any authenticated user cross-tenant access.
drop policy if exists "Authenticated admins manage projects" on public.projects;
drop policy if exists "Authenticated admins manage blogs" on public.blogs;
drop policy if exists "Authenticated admins manage messages" on public.messages;
drop policy if exists "Authenticated admins manage site_profile" on public.site_profile;
drop policy if exists "Authenticated admins manage tech_stacks" on public.tech_stacks;
-- Contact messages are written server-side with the service role.
drop policy if exists "Public can submit contact message" on public.messages;
drop policy if exists "Public can submit contact messages" on public.messages;
revoke insert on public.messages from anon, authenticated;

-- RLS: owners manage their own content; public can read published portfolio content by owner.
alter table public.projects enable row level security;
alter table public.blogs enable row level security;
alter table public.messages enable row level security;
alter table public.site_profile enable row level security;
alter table public.tech_stacks enable row level security;

drop policy if exists "projects_owner_all" on public.projects;
create policy "projects_owner_all" on public.projects
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "projects_public_read_published" on public.projects;
create policy "projects_public_read_published" on public.projects
  for select to anon, authenticated
  using (status = 'Published');

drop policy if exists "blogs_owner_all" on public.blogs;
create policy "blogs_owner_all" on public.blogs
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "blogs_public_read_published" on public.blogs;
create policy "blogs_public_read_published" on public.blogs
  for select to anon, authenticated
  using (status = 'Published');

drop policy if exists "messages_owner_all" on public.messages;
create policy "messages_owner_all" on public.messages
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "messages_public_insert" on public.messages;

drop policy if exists "site_profile_owner_all" on public.site_profile;
create policy "site_profile_owner_all" on public.site_profile
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "site_profile_public_read" on public.site_profile;
create policy "site_profile_public_read" on public.site_profile
  for select to anon, authenticated
  using (true);

drop policy if exists "tech_stacks_owner_all" on public.tech_stacks;
create policy "tech_stacks_owner_all" on public.tech_stacks
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists "tech_stacks_public_read_published" on public.tech_stacks;
create policy "tech_stacks_public_read_published" on public.tech_stacks
  for select to anon, authenticated
  using (status = 'Published');

-- Allow public read of limited profile directory fields through profiles table policy if needed.
-- If profiles RLS is strict, expose directory via a view.
create or replace view public.public_portfolio_directory
with (security_invoker = true) as
select
  p.id as user_id,
  coalesce(p.portfolio_slug, regexp_replace(lower(coalesce(p.email,'')), '[^a-z0-9]+', '-', 'g')) as slug,
  coalesce(p.display_name, split_part(coalesce(p.email,'user'), '@', 1), 'User') as name,
  coalesce(p.headline, '') as headline
from public.profiles p
where coalesce(p.status, 'active') <> 'suspended';

grant select on public.public_portfolio_directory to anon, authenticated;

-- Tighten storage policies: owner-folder scoped writes/reads in portfolio-assets/uploads/{uid}/...
drop policy if exists "Authenticated manage portfolio-assets" on storage.objects;
drop policy if exists "Authenticated manage portfolio-data" on storage.objects;

create policy "portfolio_assets_owner_rw" on storage.objects
  for all to authenticated
  using (
    bucket_id = 'portfolio-assets'
    and (storage.foldername(name))[1] = 'uploads'
    and (storage.foldername(name))[2] = auth.uid()::text
  )
  with check (
    bucket_id = 'portfolio-assets'
    and (storage.foldername(name))[1] = 'uploads'
    and (storage.foldername(name))[2] = auth.uid()::text
  );

-- portfolio-data is private service-managed; no authenticated user policy.
