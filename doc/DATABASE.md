# Database

Supabase provides PostgreSQL, Auth and Storage. The canonical schema lives in
`supabase/schema.sql`; incremental changes live in `supabase/migrations/`. Demo content
lives in `supabase/seed.sql`.

## Tables

### Content (owner-scoped)

Added in `20261130180000_init.sql` and scoped to owners in
`20261130220000_user_content_isolation.sql`.

| Table | Key columns | Notes |
| --- | --- | --- |
| `projects` | `id`, `owner_id`, `title`, `stack`, `description`, `image_url`, `live_url`, `github_url`, `status`, `featured`, `updated_at` | `status` must be `Published` or `Draft`; public reads only Published |
| `blogs` | `id`, `owner_id`, `title`, `summary`, `content`, `read_time`, `reads`, `status`, `featured`, `published_at` | Read counter via RPC |
| `tech_stacks` | `id`, `owner_id`, `title`, `icon`, `description`, `skills` (jsonb), `status`, `display_order` | Sorted by `display_order` |
| `messages` | `id`, `owner_id`, `name`, `email`, `message`, `read`, `created_at_label` | Contact inbox; inserts go through the server |
| `site_profile` | `owner_id` (unique), brand/hero/section copy, portrait, contact, GitHub, footer | One row per owner |

Content tables have `owner_id uuid references auth.users(id) on delete cascade`. The
legacy bundle mode stores the same shape as JSON in `portfolio-data`.

### Identity & access

Added in `20261130200000_phase1_identity.sql`.

| Table | Purpose |
| --- | --- |
| `profiles` | One row per auth user: email, display_name, avatar_url, status (`active`/`suspended`), onboarding, `portfolio_slug`, `headline`. Auto-created by trigger |
| `user_roles` | `(user_id, role)` rows; role enum `app_role` = `admin`, `reviewer`, `member` |
| `invitations` | Email, role, `token_hash` (unique), `invited_by`, `expires_at`, `accepted_at`, `user_id` |
| `audit_log` | Append-only: actor, action, entity, ip, user_agent, metadata, created_at. UPDATE/DELETE blocked by trigger |

### Support

Added in `20261130210000_support_tickets.sql`.

| Table | Purpose |
| --- | --- |
| `support_issues` | `user_id`, `subject`, `body`, `status` (`open`/`in_progress`/`resolved`), `priority` (`low`/`normal`/`high`), `resolved_at` |
| `support_messages` | `issue_id`, `author_id`, `body`, `is_solution` |

### Bootstrap guard

Added in `20261201000000_admin_bootstrap_guard.sql`.

`admin_bootstrap_guard` + `claim_admin_bootstrap()` / `release_admin_bootstrap_claim()`
provide an atomic, service-role-only lock so the first admin can only be created once
(claims expire after 10 minutes if stale).

## Views and functions

| Object | Purpose |
| --- | --- |
| `public_portfolio_directory` | Public, non-suspended directory: `user_id`, `slug`, `name`, `headline`. `security_invoker` view granted to anon |
| `increment_blog_read(blog_id)` | Atomic read counter, `security definer`, execute granted only to `service_role` |
| `private.has_role`, `private.is_admin`, `private.is_staff` | RLS helpers moved to a private schema and hidden from the API schema (`20261201010000`) |
| `handle_new_user()` | Auth trigger: creates a `profiles` row and a default `member` role; never trusts client-supplied roles |
| `set_updated_at()` | Maintains `updated_at` columns |
| `assign_seed_content_owner()` | Assigns seeded content to the first admin (`20261201020000`) |

## Row Level Security

RLS is enabled on all content, identity and support tables. Summary of policy intent:

- **Content:** one SELECT policy per table (owner or `Published`) plus owner-scoped
  INSERT/UPDATE/DELETE policies (`owner_id = (select auth.uid())`); public read of
  `Published` projects, blogs, tech stacks and the site profile.
- **Messages:** public inserts are revoked; delivery happens server-side. Owners read/
  manage their own.
- **Profiles:** read self or admin; update self only, restricted to safe columns.
- **user_roles:** read own or admin; only admins write.
- **invitations:** staff read; admins write. Acceptance is server-side with the service
  key.
- **audit_log:** admins read; only service role writes; append-only enforced by trigger.
- **support:** owners read their tickets and messages, staff read all; members may open
  their own tickets; only staff change status/priority and mark solutions.

`20261201010000_secure_function_privileges.sql` moves helper functions into a `private`
schema so they are not exposed through PostgREST while RLS can still call them.

## Storage

Defined in `supabase/schema.sql` and hardened in migrations.

| Bucket | Public | Limit | Purpose |
| --- | --- | --- | --- |
| `portfolio-assets` | yes | 5 MB; JPEG/PNG/WebP | Public images. User uploads are written to `uploads/<uid>/...` with owner-scoped policies |
| `portfolio-data` | no | 5 MB; application/json | Private JSON content bundles at `owners/<uid>/portfolio-store.json`; service-managed |

There is intentionally no broad SELECT policy on `portfolio-assets`; public buckets
serve objects by public URL without allowing listing. `portfolio-data` has no
authenticated-user policy and is server-managed only.

## Migrations

Apply in order (Supabase CLI applies them automatically):

| Migration | Change |
| --- | --- |
| `20261130180000_init.sql` | Content tables, base RLS, storage buckets |
| `20261130190000_harden_security.sql` | Tighten public message insert and asset listing |
| `20261130200000_phase1_identity.sql` | Profiles, roles, invitations, audit log, auth trigger |
| `20261130201000_invitation_user.sql` | Link invitation to created user id |
| `20261130210000_support_tickets.sql` | Support issues and messages + RLS |
| `20261130220000_user_content_isolation.sql` | `owner_id` on content, owner RLS, directory view, owner-scoped storage |
| `20261201000000_admin_bootstrap_guard.sql` | Atomic first-admin claim |
| `20261201010000_secure_function_privileges.sql` | Move helpers to `private` schema, re-point policies |
| `20261201020000_seed_content_owner.sql` | Assign seeded content to the seed admin |
| `20261206000000_optimize_rls_policies.sql` | Merge duplicate permissive policies and cache `auth.uid()`/role checks per query |

## Seed data

`supabase/seed.sql` inserts a sample site profile, tech stacks, projects, blogs and a
contact message, then assigns them to the first admin (`select user_id from
user_roles where role = 'admin'`). It contains no credentials. Seeding is optional and
safe to skip.

## Entity relationships

```
auth.users 1─1 profiles
auth.users 1─N user_roles
auth.users 1─N projects / blogs / tech_stacks / messages / site_profile
auth.users 1─N support_issues 1─N support_messages
auth.users 1─N invitations (invited_by, user_id)
auth.users 1─N audit_log (actor_id)
```
