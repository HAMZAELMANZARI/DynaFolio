-- Phase 1: multi-user identity, RBAC, invitations, and audit foundation.
-- Design goals: shared schema + per-row ownership, RLS default-deny,
-- least-privilege grants, no trust in client-supplied roles.

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('admin', 'reviewer', 'member');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  display_name text not null default '',
  avatar_url text not null default '',
  status text not null default 'active' check (status in ('active', 'suspended')),
  onboarding jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index profiles_email_idx on public.profiles (lower(email));

create table public.user_roles (
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.app_role not null,
  granted_by uuid references auth.users (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

create index user_roles_user_id_idx on public.user_roles (user_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  role public.app_role not null default 'member',
  token_hash text not null unique,
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index invitations_email_idx on public.invitations (lower(email));
create index invitations_pending_idx on public.invitations (expires_at) where accepted_at is null;

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  actor_email text,
  action text not null,
  entity text,
  entity_id text,
  ip inet,
  user_agent text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_log_created_at_idx on public.audit_log (created_at desc);
create index audit_log_actor_idx on public.audit_log (actor_id);

-- ---------------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER to avoid recursive RLS on user_roles).
-- EXECUTE is granted only to the API roles that need it, never PUBLIC.
-- ---------------------------------------------------------------------------
create or replace function public.has_role(target_user uuid, target_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = target_user and role = target_role
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(auth.uid(), 'admin');
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(auth.uid(), 'admin') or public.has_role(auth.uid(), 'reviewer');
$$;

revoke all on function public.has_role(uuid, public.app_role) from public, anon;
revoke all on function public.is_admin() from public, anon;
revoke all on function public.is_staff() from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.is_staff() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

revoke all on function public.set_updated_at() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Auto-provision a profile + default member role for every new auth user.
-- Roles from client signup metadata are intentionally NOT trusted.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'display_name', '')
  )
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'member')
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Trigger function must never be callable via the API.
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.invitations enable row level security;
alter table public.audit_log enable row level security;

-- profiles: read self or admin; update only self, only non-sensitive columns.
create policy profiles_select on public.profiles
  for select
  using (id = auth.uid() or public.is_admin());

create policy profiles_update_self on public.profiles
  for update
  using (id = auth.uid() and status = 'active')
  with check (id = auth.uid() and status = 'active');

-- user_roles: read own roles or admin; only admin may write.
create policy user_roles_select on public.user_roles
  for select
  using (user_id = auth.uid() or public.is_admin());

create policy user_roles_admin_write on public.user_roles
  for all
  using (public.is_admin())
  with check (public.is_admin());

-- invitations: staff/admin only. Acceptance is handled server-side with service_role.
create policy invitations_staff_select on public.invitations
  for select
  using (public.is_staff());

create policy invitations_admin_write on public.invitations
  for all
  using (public.is_admin())
  with check (public.is_admin());

-- audit_log: admins can read; only service_role writes (append-only via grants).
create policy audit_log_admin_select on public.audit_log
  for select
  using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Least-privilege grants (explicitly revoke the auto-exposed defaults).
-- ---------------------------------------------------------------------------
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, avatar_url, onboarding) on public.profiles to authenticated;
grant all on public.profiles to service_role;

revoke all on public.user_roles from anon, authenticated;
grant select, insert, update, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;

revoke all on public.invitations from anon, authenticated;
grant select, insert, update, delete on public.invitations to authenticated;
grant all on public.invitations to service_role;

revoke all on public.audit_log from anon, authenticated;
grant select on public.audit_log to authenticated;
grant all on public.audit_log to service_role;

-- ---------------------------------------------------------------------------
-- Audit log is append-only even for callers with broad table privileges:
-- block UPDATE/DELETE at the database level.
-- ---------------------------------------------------------------------------
create or replace function public.audit_log_immutable()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_log is append-only';
end;
$$;

create trigger audit_log_no_update
  before update or delete on public.audit_log
  for each row execute function public.audit_log_immutable();

revoke all on function public.audit_log_immutable() from public, anon, authenticated;
