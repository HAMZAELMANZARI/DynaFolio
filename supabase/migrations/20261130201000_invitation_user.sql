-- Link invitations to the provisioned auth user and prevent duplicate pending
-- invitations for the same email.

alter table public.invitations
  add column if not exists user_id uuid references auth.users (id) on delete cascade;

create index if not exists invitations_user_id_idx on public.invitations (user_id);

create unique index if not exists invitations_pending_email_key
  on public.invitations (lower(email))
  where accepted_at is null;
