create schema if not exists private;

create or replace function private.assign_seed_content_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.projects set owner_id = new.user_id where owner_id is null;
  update public.blogs set owner_id = new.user_id where owner_id is null;
  update public.messages set owner_id = new.user_id where owner_id is null;
  update public.site_profile set owner_id = new.user_id where owner_id is null;
  update public.tech_stacks set owner_id = new.user_id where owner_id is null;
  return null;
end;
$$;

revoke all on function private.assign_seed_content_owner() from public, anon, authenticated, service_role;

drop trigger if exists user_roles_assign_seed_owner on public.user_roles;
create trigger user_roles_assign_seed_owner
  after insert or update of role on public.user_roles
  for each row
  when (new.role = 'admin')
  execute function private.assign_seed_content_owner();
