-- Resolve Supabase database linter warnings:
--   0003_auth_rls_initplan        -> wrap auth/helper calls in (select ...)
--   0006_multiple_permissive_policies -> one policy per role/action
-- Legacy duplicate policies are dropped before the consolidated policies are
-- recreated so this migration is safe to re-run.

-- ---------------------------------------------------------------------------
-- Content tables: one SELECT policy (owner or published) plus owner-scoped
-- INSERT/UPDATE/DELETE policies. The old `for all` owner policies overlapped
-- with the public read policies on SELECT.
-- ---------------------------------------------------------------------------
drop policy if exists "Authenticated admins manage projects" on public.projects;
drop policy if exists "Public can read published projects" on public.projects;
drop policy if exists projects_owner_all on public.projects;
drop policy if exists projects_public_read_published on public.projects;
drop policy if exists projects_select on public.projects;
drop policy if exists projects_insert on public.projects;
drop policy if exists projects_update on public.projects;
drop policy if exists projects_delete on public.projects;

create policy projects_select on public.projects
  for select to anon, authenticated
  using (owner_id = (select auth.uid()) or status = 'Published');

create policy projects_insert on public.projects
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy projects_update on public.projects
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy projects_delete on public.projects
  for delete to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "Authenticated admins manage blogs" on public.blogs;
drop policy if exists "Public can read published blogs" on public.blogs;
drop policy if exists blogs_owner_all on public.blogs;
drop policy if exists blogs_public_read_published on public.blogs;
drop policy if exists blogs_select on public.blogs;
drop policy if exists blogs_insert on public.blogs;
drop policy if exists blogs_update on public.blogs;
drop policy if exists blogs_delete on public.blogs;

create policy blogs_select on public.blogs
  for select to anon, authenticated
  using (owner_id = (select auth.uid()) or status = 'Published');

create policy blogs_insert on public.blogs
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy blogs_update on public.blogs
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy blogs_delete on public.blogs
  for delete to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "Authenticated admins manage tech_stacks" on public.tech_stacks;
drop policy if exists "Public can read published tech stacks" on public.tech_stacks;
drop policy if exists tech_stacks_owner_all on public.tech_stacks;
drop policy if exists tech_stacks_public_read_published on public.tech_stacks;
drop policy if exists tech_stacks_select on public.tech_stacks;
drop policy if exists tech_stacks_insert on public.tech_stacks;
drop policy if exists tech_stacks_update on public.tech_stacks;
drop policy if exists tech_stacks_delete on public.tech_stacks;

create policy tech_stacks_select on public.tech_stacks
  for select to anon, authenticated
  using (owner_id = (select auth.uid()) or status = 'Published');

create policy tech_stacks_insert on public.tech_stacks
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy tech_stacks_update on public.tech_stacks
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy tech_stacks_delete on public.tech_stacks
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Messages: authenticated owners only; inserts are server-side.
-- ---------------------------------------------------------------------------
drop policy if exists "Authenticated admins manage messages" on public.messages;
drop policy if exists "Public can submit contact message" on public.messages;
drop policy if exists "Public can submit contact messages" on public.messages;
drop policy if exists messages_public_insert on public.messages;
drop policy if exists messages_owner_all on public.messages;

create policy messages_owner_all on public.messages
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Site profile: public read for every row; owners write their own row.
-- ---------------------------------------------------------------------------
drop policy if exists "Authenticated admins manage site profile" on public.site_profile;
drop policy if exists "Public can read site profile" on public.site_profile;
drop policy if exists site_profile_owner_all on public.site_profile;
drop policy if exists site_profile_public_read on public.site_profile;
drop policy if exists site_profile_select on public.site_profile;
drop policy if exists site_profile_insert on public.site_profile;
drop policy if exists site_profile_update on public.site_profile;
drop policy if exists site_profile_delete on public.site_profile;

create policy site_profile_select on public.site_profile
  for select to anon, authenticated
  using (true);

create policy site_profile_insert on public.site_profile
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

create policy site_profile_update on public.site_profile
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy site_profile_delete on public.site_profile
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Identity: keep one SELECT policy per table and split admin `for all`
-- policies into write-only policies so they no longer overlap on SELECT.
-- ---------------------------------------------------------------------------
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select
  using (id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update
  using (id = (select auth.uid()) and status = 'active')
  with check (id = (select auth.uid()) and status = 'active');

drop policy if exists user_roles_select on public.user_roles;
create policy user_roles_select on public.user_roles
  for select
  using (user_id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists user_roles_admin_write on public.user_roles;
drop policy if exists user_roles_admin_insert on public.user_roles;
drop policy if exists user_roles_admin_update on public.user_roles;
drop policy if exists user_roles_admin_delete on public.user_roles;

create policy user_roles_admin_insert on public.user_roles
  for insert
  with check ((select private.is_admin()));

create policy user_roles_admin_update on public.user_roles
  for update
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy user_roles_admin_delete on public.user_roles
  for delete
  using ((select private.is_admin()));

drop policy if exists invitations_staff_select on public.invitations;
create policy invitations_staff_select on public.invitations
  for select
  using ((select private.is_staff()));

drop policy if exists invitations_admin_write on public.invitations;
drop policy if exists invitations_admin_insert on public.invitations;
drop policy if exists invitations_admin_update on public.invitations;
drop policy if exists invitations_admin_delete on public.invitations;

create policy invitations_admin_insert on public.invitations
  for insert
  with check ((select private.is_admin()));

create policy invitations_admin_update on public.invitations
  for update
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

create policy invitations_admin_delete on public.invitations
  for delete
  using ((select private.is_admin()));

drop policy if exists audit_log_admin_select on public.audit_log;
create policy audit_log_admin_select on public.audit_log
  for select
  using ((select private.is_admin()));

-- ---------------------------------------------------------------------------
-- Support: single policy per action; wrap auth and helper calls.
-- ---------------------------------------------------------------------------
drop policy if exists support_issues_select on public.support_issues;
create policy support_issues_select on public.support_issues
  for select
  using (user_id = (select auth.uid()) or (select private.is_staff()));

drop policy if exists support_issues_insert on public.support_issues;
create policy support_issues_insert on public.support_issues
  for insert
  with check (user_id = (select auth.uid()) and status = 'open' and resolved_at is null);

drop policy if exists support_issues_staff_update on public.support_issues;
create policy support_issues_staff_update on public.support_issues
  for update
  using ((select private.is_staff()))
  with check ((select private.is_staff()));

drop policy if exists support_issues_admin_delete on public.support_issues;
create policy support_issues_admin_delete on public.support_issues
  for delete
  using ((select private.is_admin()));

drop policy if exists support_messages_select on public.support_messages;
create policy support_messages_select on public.support_messages
  for select
  using (
    (select private.is_staff())
    or exists (
      select 1 from public.support_issues i
      where i.id = support_messages.issue_id and i.user_id = (select auth.uid())
    )
  );

drop policy if exists support_messages_insert on public.support_messages;
create policy support_messages_insert on public.support_messages
  for insert
  with check (
    author_id = (select auth.uid())
    and (
      (select private.is_staff())
      or exists (
        select 1 from public.support_issues i
        where i.id = support_messages.issue_id and i.user_id = (select auth.uid())
      )
    )
    and (is_solution = false or (select private.is_staff()))
  );

-- ---------------------------------------------------------------------------
-- Storage: keep the owner-folder policy but evaluate auth.uid() once. Drop the
-- legacy broad policies in case an earlier migration was skipped.
-- ---------------------------------------------------------------------------
drop policy if exists "Authenticated manage portfolio-assets" on storage.objects;
drop policy if exists "Authenticated manage portfolio-data" on storage.objects;
drop policy if exists "Public read portfolio-assets" on storage.objects;
drop policy if exists portfolio_assets_owner_rw on storage.objects;
create policy portfolio_assets_owner_rw on storage.objects
  for all to authenticated
  using (
    bucket_id = 'portfolio-assets'
    and (storage.foldername(name))[1] = 'uploads'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'portfolio-assets'
    and (storage.foldername(name))[1] = 'uploads'
    and (storage.foldername(name))[2] = (select auth.uid())::text
  );
