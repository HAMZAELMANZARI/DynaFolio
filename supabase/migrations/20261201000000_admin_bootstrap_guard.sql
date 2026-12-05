-- Atomic first-admin bootstrap guard.
-- Only the service role may claim or release the singleton lock, so concurrent
-- setup requests cannot both create an admin account.

create table if not exists public.admin_bootstrap_guard (
  singleton boolean primary key default true check (singleton),
  claimed boolean not null default false,
  claimed_at timestamptz,
  claim_id uuid
);

insert into public.admin_bootstrap_guard (singleton, claimed)
values (true, false)
on conflict (singleton) do nothing;

create or replace function public.claim_admin_bootstrap()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  did_claim boolean := false;
begin
  if exists (select 1 from public.user_roles where role = 'admin') then
    return false;
  end if;

  update public.admin_bootstrap_guard as g
  set claimed = true,
      claimed_at = now(),
      claim_id = gen_random_uuid()
  where g.singleton
    and (not g.claimed or g.claimed_at < now() - interval '10 minutes')
  returning true into did_claim;

  return coalesce(did_claim, false);
end;
$$;

create or replace function public.release_admin_bootstrap_claim()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.admin_bootstrap_guard
  set claimed = false,
      claimed_at = null,
      claim_id = null
  where singleton and claimed;
end;
$$;

revoke all on public.admin_bootstrap_guard from public, anon, authenticated;
revoke all on function public.claim_admin_bootstrap() from public, anon, authenticated;
revoke all on function public.release_admin_bootstrap_claim() from public, anon, authenticated;

grant select, update on public.admin_bootstrap_guard to service_role;
grant execute on function public.claim_admin_bootstrap() to service_role;
grant execute on function public.release_admin_bootstrap_claim() to service_role;
