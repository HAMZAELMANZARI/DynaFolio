# Authentication & Security

## Roles

| Role | Capabilities |
| --- | --- |
| `member` | Manage own portfolio content, own support tickets, own account |
| `reviewer` | Member capabilities plus staff-level database access in RLS (`is_staff()`); the UI has no reviewer-only surface |
| `admin` | Full admin console: team, roles, invitations, all support tickets, infrastructure tools |

Role resolution is server-side and never trusts client input. `resolveRoleFromRows`
picks the strongest role from the user's `user_roles` rows (admin > reviewer > member).
New signups always receive `member` via the database trigger.

## Session model

- Authentication is performed by Supabase Auth.
- On successful login the server sets an HttpOnly cookie:
  `portfolio_session=<jwt>; Path=/; HttpOnly; SameSite=Strict; Max-Age=...` and adds
  `Secure` in production or over HTTPS.
- Protected requests read the token from `Authorization: Bearer <jwt>` first, then the
  cookie.
- `requireAuth` verifies the user with Supabase, rejects suspended profiles, and
  requires at least one role.
- `requireAdmin` additionally requires exactly the `admin` role.
- The browser keeps only session metadata in `sessionStorage` (the token is stripped);
  the JWT never touches `localStorage`.

## Login flows

| Flow | Endpoint | Rules |
| --- | --- | --- |
| First-run admin bootstrap | `POST /api/auth/setup` | Only when zero admins; atomic guard; creates admin, assigns role, signs in |
| Admin login | `POST /api/auth/login` | Admin role required; suspended/non-admin rejected |
| Member login | `POST /api/auth/user-login` | Any active role |
| Signup | `POST /api/auth/signup` | Creates member; sends confirmation email when required |
| Invite acceptance | `POST /api/auth/accept-invite` | One-time hashed token, sets password |

### Admin bootstrap
`claim_admin_bootstrap()` is a service-role-only Postgres function that atomically marks
the bootstrap in progress. Concurrent setups are rejected with `409`; a stale claim is
released after 10 minutes. If role assignment fails, the newly created auth user is
deleted and the claim released.

### Invitations
- Admins create an invitation for an email with a role.
- The server creates the auth user with a random temporary password, assigns the role,
  and stores only `sha256(rawToken)` in `invitations`.
- The raw token is returned once as `acceptToken` / `acceptUrl`
  (`/admin/login#invite=<token>`), valid for 7 days.
- Acceptance atomically claims the invitation (`accepted_at` set once), sets the
  password, confirms the email, and signs the user in.
- Revoking a pending invitation deletes the placeholder account; accepted invitations
  cannot be revoked.

## Rate limiting

In-memory fixed-window buckets per IP (`WINDOW_MS = 15 minutes`). `Retry-After` is set
on `429` responses. Because buckets are in-memory, limits are per server instance; use a
shared store if scaling horizontally.

| Action | Limit |
| --- | --- |
| Admin setup | 5 / 15 min |
| Admin login | 5 / 15 min |
| Member login | 5 / 15 min |
| Signup | 8 / 15 min |
| Invite acceptance | 10 / 15 min |
| Contact submissions | 10 / 15 min |

Set `TRUST_PROXY` correctly when behind a reverse proxy so the client IP is not spoofed
or collapsed to the proxy address.

## Audit logging

`audit_log` records actor id/email, action, entity, entity id, IP (validated), user
agent and metadata. Actions include `admin.bootstrap`, `user.signup`,
`invitation.created`, `invitation.accepted`, `invitation.revoked`,
`user.role_changed`, `issue.reply`, `issue.solution`, `issue.updated` and
`account.delete`. The table is append-only: a database trigger rejects UPDATE/DELETE.

## Input validation and sanitisation

- Strings are trimmed and bounded (titles, descriptions, messages, profile copy).
- URLs are sanitised via `sanitizeUrl`; status is restricted to `Published`/`Draft`;
  tech icons are restricted to the allowed set.
- Skills are parsed from a comma/array input into a de-duplicated list.
- Uploads accept only JPEG/PNG/WebP, max 4 MB, with a sanitised filename and a
  random suffix; objects are namespaced under the caller's `uploads/<uid>/` folder.
- Contact and auth payloads are length-checked before any database call.

## Transport and headers

Applied to every response in `server.ts`:

| Header | Value |
| --- | --- |
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `SAMEORIGIN` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
| `Access-Control-Allow-Origin` | Echoed only for same-host origins, with `Vary: Origin` |

`x-powered-by` is disabled. JSON bodies are capped at 64 KB.

## Tenant isolation

- Content rows carry `owner_id` and are filtered by the authenticated user on every
  write (`.eq('owner_id', user.id)`), in addition to RLS.
- Storage bundles and uploads are namespaced by owner id.
- Public endpoints only ever return `Published` content for the requested slug.
- The server uses a privileged Supabase key for trusted operations; the browser never
  receives it.

## Secrets and configuration safety

- `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_SECRET_KEY` must stay server-side only. Do not
  expose them through `VITE_` variables.
- Only `VITE_`-prefixed values are bundled into the client.
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` are optional; first-run setup is the preferred path.
- Never commit `.env`; it is git-ignored. Use `.env.example` as the template.

## Known limitations

- Rate-limit state and the owner-scoped schema cache are per-process.
- `supabase-storage` mode stores the whole content bundle as one JSON object; it is a
  fallback, not the preferred relational mode.
- The member deletion endpoint requires a privileged Supabase key and is unavailable in
  limited configurations.
