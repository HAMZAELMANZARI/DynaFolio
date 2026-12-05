-- Support tickets: users raise issues; staff reply and mark solutions.
-- RLS keeps member data private: owners see their own tickets, staff see all.

create table public.support_issues (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  subject text not null check (char_length(subject) between 3 and 200),
  body text not null check (char_length(body) between 1 and 5000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index support_issues_user_idx on public.support_issues (user_id, created_at desc);
create index support_issues_status_idx on public.support_issues (status, updated_at desc);

create trigger support_issues_set_updated_at
  before update on public.support_issues
  for each row execute function public.set_updated_at();

create table public.support_messages (
  id uuid primary key default gen_random_uuid(),
  issue_id uuid not null references public.support_issues (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 5000),
  is_solution boolean not null default false,
  created_at timestamptz not null default now()
);

create index support_messages_issue_idx on public.support_messages (issue_id, created_at);
create index support_messages_author_idx on public.support_messages (author_id);

alter table public.support_issues enable row level security;
alter table public.support_messages enable row level security;

-- Issues: owners read their own; staff read all. Members open their own only.
create policy support_issues_select on public.support_issues
  for select
  using (user_id = auth.uid() or public.is_staff());

create policy support_issues_insert on public.support_issues
  for insert
  with check (user_id = auth.uid() and status = 'open' and resolved_at is null);

-- Only staff may change status/priority/resolution.
create policy support_issues_staff_update on public.support_issues
  for update
  using (public.is_staff())
  with check (public.is_staff());

create policy support_issues_admin_delete on public.support_issues
  for delete
  using (public.is_admin());

-- Messages: visible to the ticket owner and staff. Author must be the caller.
create policy support_messages_select on public.support_messages
  for select
  using (
    public.is_staff()
    or exists (
      select 1 from public.support_issues i
      where i.id = support_messages.issue_id and i.user_id = auth.uid()
    )
  );

create policy support_messages_insert on public.support_messages
  for insert
  with check (
    author_id = auth.uid()
    and (
      public.is_staff()
      or exists (
        select 1 from public.support_issues i
        where i.id = support_messages.issue_id and i.user_id = auth.uid()
      )
    )
    and (is_solution = false or public.is_staff())
  );

revoke all on public.support_issues from anon, authenticated;
revoke all on public.support_messages from anon, authenticated;
grant select, insert, update on public.support_issues to authenticated;
grant select, insert on public.support_messages to authenticated;
grant all on public.support_issues to service_role;
grant all on public.support_messages to service_role;
