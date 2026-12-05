# API Reference

Base URL: same origin as the app (default `http://localhost:3000`).

- Authenticated requests use the `portfolio_session` HttpOnly cookie or
  `Authorization: Bearer <token>`.
- JSON request bodies; max 64 KB (uploads use a 6 MB parser).
- Errors use `{ "error": "message" }` with a standard HTTP status.
- `requireAuth` accepts any active role; `requireAdmin` requires the `admin` role.

## Public

### `GET /api/public/users`
Returns the public portfolio directory.

```json
{ "users": [{ "slug": "jane-doe", "name": "Jane Doe", "headline": "..." }] }
```

### `GET /api/public/portfolio?user=<slug>`
Returns one published portfolio. Without a slug, returns the first public portfolio.

```json
{
  "profile": { "...SiteProfile fields..." },
  "projects": [],
  "techStacks": [],
  "blogs": [],
  "portraitUrl": "...",
  "databaseMode": "supabase | supabase-storage | local-preview",
  "user": { "slug": "jane-doe", "name": "Jane Doe", "headline": "..." }
}
```

Only `Published` projects, tech stacks and blogs are included. `404` if the slug is
unknown.

### `POST /api/public/blogs/:id/read?user=<slug>`
Increments the read counter for a published article.

```json
{ "reads": 42 }
```

### `POST /api/messages?user=<slug>`
Delivers a contact message to the owner's inbox.

```json
{ "name": "Jane", "email": "jane@example.com", "message": "Hello..." }
```

Validation: name 2–100, valid email ≤ 160, message 5–2000. Rate limit: 10 per 15 min
per IP. Returns `201 { "message": { ...ContactMessage } }`.

## Authentication

### `GET /api/auth/status`
```json
{ "needsSetup": false, "adminEmail": "admin@example.com", "databaseMode": "supabase", "supabaseUrl": "..." }
```
`needsSetup` is true when zero admins exist (or the database is unreachable).

### `POST /api/auth/setup`
First-run admin bootstrap. Only works while zero admins exist. Rate limit: 5 per 15 min.

```json
{ "email": "admin@example.com", "password": "min-8-chars" }
```
Returns `201` with an `AuthSession`. Guarded by `claim_admin_bootstrap()` to prevent
concurrent bootstraps.

### `POST /api/auth/login`
Admin-only login. Rate limit: 5 per 15 min. Rejects non-admin and suspended accounts.

```json
{ "email": "admin@example.com", "password": "..." }
```

### `POST /api/auth/user-login`
Portal login for any active role. Rate limit: 5 per 15 min.

```json
{ "email": "member@example.com", "password": "..." }
```

### `POST /api/auth/signup`
Creates a member account. Rate limit: 8 per 15 min.

```json
{ "email": "jane@example.com", "password": "min-8-chars", "displayName": "Jane" }
```
Returns `201 { "requiresConfirmation": true, "email": "...", "userId": "..." }`. When
Supabase requires email confirmation, a confirmation email is sent.

### `POST /api/auth/accept-invite`
Redeems a one-time invitation and sets the account password. Rate limit: 10 per 15 min.

```json
{ "token": "<raw-token>", "password": "min-8-chars" }
```
Returns an `AuthSession`.

### `GET /api/auth/me` — auth required
```json
{ "id": "...", "email": "...", "role": "admin | reviewer | member", "expiresAt": 0 }
```

### `POST /api/auth/logout`
Clears the session cookie. Returns `204`.

## Account (authenticated member or admin)

### `GET /api/account/overview`
Returns `{ profile, issues, counts: { open, inProgress, resolved } }` for the caller.

### `GET /api/account/dashboard`
Returns the caller's content `AdminOverviewResponse` (profile, projects, techStacks,
blogs, messages, metrics, databaseMode).

### `PATCH /api/account/profile`
```json
{ "displayName": "Jane Doe" }
```

### `DELETE /api/account`
Requires privileged Supabase key. Body `{ "confirm": "DELETE" }`. The last admin cannot
delete themselves.

### Support tickets
- `GET /api/account/issues` → `{ issues: [...] }`
- `POST /api/account/issues` → `{ "subject": "...", "body": "..." }` → `201 { issue }`
- `GET /api/account/issues/:id` → `{ issue, messages, authors }`
- `POST /api/account/issues/:id/messages` → `{ "body": "..." }` → `201 { message }`
  (resolved tickets return `409`)

### Content — projects
- `POST /api/account/projects` — `{ title, stack, description, imageUrl?, liveUrl?, githubUrl?, status?, featured? }`
- `PATCH /api/account/projects/:id` — partial fields above
- `DELETE /api/account/projects/:id`

Validation: title 2–120, stack 2–120, description 10–500.

### Content — blogs
- `POST /api/account/blogs` — `{ title, summary, content, readTime?, status?, featured? }`
- `PATCH /api/account/blogs/:id` — partial fields above
- `DELETE /api/account/blogs/:id`

Validation: title 4–160, summary 10–350, content 20–15000.

### Content — tech stacks
- `POST /api/account/tech-stacks` — `{ title, icon, description, skills, status?, order? }`
- `PATCH /api/account/tech-stacks/:id` — partial fields above
- `DELETE /api/account/tech-stacks/:id`

Validation: title 2–80, description 5–300, at least one skill tag, order 1–99. Icons:
`web`, `dns`, `shield`, `storage`, `terminal`, `cloud`, `code`, `layers`.

### Content — messages
- `PATCH /api/account/messages/:id` — `{ "read": true }`
- `POST /api/account/messages/mark-all-read`
- `DELETE /api/account/messages/:id`

### Content — site profile
`PATCH /api/account/site-profile` accepts any subset of the `SiteProfile` fields
(`brandInitial`, `brandName`, `availabilityText`, `heroHeadline`, `heroBio`,
`portraitUrl`, `portraitTitle`, `portraitSubtitle`, `experienceLabel`,
`projectsHeading`, `projectsSubtitle`, `skillsHeading`, `skillsSubtitle`,
`blogHeading`, `blogSubtitle`, `contactHeading`, `contactSubtitle`, `contactEmail`,
`githubHandle`, `githubUrl`, `footerText`).

### Image upload
`POST /api/account/storage/upload`

```json
{ "filename": "avatar.png", "mimeType": "image/png", "dataBase64": "..." }
```
JPEG/PNG/WebP only, max 4 MB. Returns `201 { "path": "portfolio-assets/uploads/<uid>/...", "publicUrl": "..." }`.

Content endpoints return the refreshed `AdminOverviewResponse` on success.

## Admin (requires `admin`)

### Overview and infrastructure
- `GET /api/admin/overview` → `{ profile, projects, techStacks, blogs, messages, metrics, databaseMode, supabaseUrl? }`
- `GET /api/admin/supabase-schema` → `{ "sql": "<schema.sql contents>" }`
- `POST /api/admin/storage/sync` → `{ buckets, uploadedAssets, uploadedDataFiles, syncedAt, overview }`

### Team
- `GET /api/admin/users` → `{ users: [{ id, email, display_name, status, created_at, roles }] }`
- `PATCH /api/admin/users/:id/role` → `{ "role": "admin | reviewer | member" }`
  - cannot remove your own admin role
  - cannot demote the last admin

### Invitations
- `POST /api/admin/invitations` → `{ "email": "...", "role": "admin | reviewer | member" }`
  → `201 { invitation: { email, role, expiresAt }, acceptToken, acceptUrl }`
- `GET /api/admin/invitations` → `{ invitations: [...] }`
- `DELETE /api/admin/invitations/:id` → `204` (accepted invitations cannot be revoked;
  pending user accounts are deleted)

### Support
- `GET /api/admin/support/summary` → `{ totalUsers, newUsers7d, openIssues, resolvedIssues }`
- `GET /api/admin/issues?status=open|in_progress|resolved` → `{ issues: [...] }`
- `GET /api/admin/issues/:id` → `{ issue, messages, authors }`
- `POST /api/admin/issues/:id/messages` → `{ "body": "...", "isSolution": false }`
  - `isSolution: true` resolves the ticket and clears any prior solution
  - an admin reply moves `open` → `in_progress`
- `PATCH /api/admin/issues/:id` → `{ "status"?, "priority"? }`
  - status: `open`, `in_progress`, `resolved`
  - priority: `low`, `normal`, `high`

## Status codes

| Code | Meaning |
| --- | --- |
| `200` / `201` / `204` | Success |
| `400` | Validation error |
| `401` | Missing or expired session |
| `403` | Authenticated but not permitted (e.g. non-admin) |
| `404` | Resource not found |
| `409` | Conflict (duplicate email/role guard/resolved ticket) |
| `429` | Rate limited (includes `Retry-After`) |
| `500` / `502` / `503` | Server, mail-provider, or backend-not-configured errors |
