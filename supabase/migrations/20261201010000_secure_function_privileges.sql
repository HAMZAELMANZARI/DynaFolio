create schema if not exists private;

revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

create or replace function private.has_role(target_user uuid, target_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = target_user and role = target_role
  );
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role(auth.uid(), 'admin');
$$;

create or replace function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.has_role(auth.uid(), 'admin') or private.has_role(auth.uid(), 'reviewer');
$$;

revoke all on function private.has_role(uuid, public.app_role) from public, anon, authenticated, service_role;
revoke all on function private.is_admin() from public, anon, authenticated, service_role;
revoke all on function private.is_staff() from public, anon, authenticated, service_role;
grant execute on function private.has_role(uuid, public.app_role) to anon, authenticated, service_role;
grant execute on function private.is_admin() to anon, authenticated, service_role;
grant execute on function private.is_staff() to anon, authenticated, service_role;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select
  using (id = auth.uid() or private.is_admin());

drop policy if exists user_roles_select on public.user_roles;
create policy user_roles_select on public.user_roles
  for select
  using (user_id = auth.uid() or private.is_admin());

drop policy if exists user_roles_admin_write on public.user_roles;
create policy user_roles_admin_write on public.user_roles
  for all
  using (private.is_admin())
  with check (private.is_admin());

drop policy if exists invitations_staff_select on public.invitations;
create policy invitations_staff_select on public.invitations
  for select
  using (private.is_staff());

drop policy if exists invitations_admin_write on public.invitations;
create policy invitations_admin_write on public.invitations
  for all
  using (private.is_admin())
  with check (private.is_admin());

drop policy if exists audit_log_admin_select on public.audit_log;
create policy audit_log_admin_select on public.audit_log
  for select
  using (private.is_admin());

drop policy if exists support_issues_select on public.support_issues;
create policy support_issues_select on public.support_issues
  for select
  using (user_id = auth.uid() or private.is_staff());

drop policy if exists support_issues_staff_update on public.support_issues;
create policy support_issues_staff_update on public.support_issues
  for update
  using (private.is_staff())
  with check (private.is_staff());

drop policy if exists support_issues_admin_delete on public.support_issues;
create policy support_issues_admin_delete on public.support_issues
  for delete
  using (private.is_admin());

drop policy if exists support_messages_select on public.support_messages;
create policy support_messages_select on public.support_messages
  for select
  using (
    private.is_staff()
    or exists (
      select 1 from public.support_issues i
      where i.id = support_messages.issue_id and i.user_id = auth.uid()
    )
  );

drop policy if exists support_messages_insert on public.support_messages;
create policy support_messages_insert on public.support_messages
  for insert
  with check (
    author_id = auth.uid()
    and (
      private.is_staff()
      or exists (
        select 1 from public.support_issues i
        where i.id = support_messages.issue_id and i.user_id = auth.uid()
      )
    )
    and (is_solution = false or private.is_staff())
  );

drop function if exists public.is_admin();
drop function if exists public.is_staff();
drop function if exists public.has_role(uuid, public.app_role);

alter function public.audit_log_immutable() set search_path = '';
alter function public.set_updated_at() set search_path = '';
