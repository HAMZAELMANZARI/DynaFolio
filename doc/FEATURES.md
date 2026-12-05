# Functionality Reference

This document lists every capability in the platform, grouped by the surface where it
is used. Implementation references point to the relevant source files.

## 1. Public site (no account)

### Landing page (`/`)
- Marketing hero explaining the platform, with calls to create a portfolio or browse
  the directory.
- Live preview of member portfolios pulled from `GET /api/public/users` (up to a few
  cards); links into `/portfolios` and individual portfolios.
- Feature/value-proposition sections and a how-it-works flow.
- Session-aware header (shows "My account" when signed in).
- Source: `src/pages/HomePage.tsx`.

### Portfolio directory (`/portfolios`)
- Lists every non-suspended member portfolio with name, headline and slug.
- Instant client-side search across name, headline and slug.
- Empty states for "no results" and "no portfolios yet".
- Source: `src/pages/PortfolioDirectory.tsx`.

### Public portfolio (`/u/:slug`)
- Fully themed personal portfolio driven by the owner's CMS content.
- Hero with portrait (with resilient image fallback), availability badge, headline,
  bio and calls to explore projects or contact.
- **Projects** section: shows featured projects by default; toggle to view all;
  project detail modal; live demo and GitHub links.
- **Technical stack** section: ordered categories with icon, description and skill tags.
- **Blog** section: featured/recent articles by default; "view all" toggle; reading
  a full article increments a read counter.
- **Contact** form delivering a message to the owner's inbox, with validation and
  success/error feedback.
- Only `Published` projects, tech stacks and blogs are returned publicly.
- Source: `src/pages/PublicPortfolio.tsx`, `server/routes/publicPortfolio.ts`,
  `server/routes/contact.ts`.

### Public/platform APIs
- Member directory feed.
- Portfolio content feed by slug.
- Blog read counter (`POST /api/public/blogs/:id/read`).
- Contact message submission (`POST /api/messages?user=slug`).

## 2. Member accounts (`/signup`, `/login`, `/account`)

### Registration and sign-in
- Email/password sign-up with display name; password must be 8–128 characters.
- Email confirmation is honored when the Supabase project requires it (a confirmation
  email is sent; the account is otherwise reverted on failure).
- Member sign-in for any active role (`member`, `reviewer`, `admin`).
- Suspended accounts are refused at login.
- Session indicator and sign-out in the workspace.
- Source: `src/pages/UserAccount.tsx`, `server/routes/auth.ts`.

### Workspace — Content tab
- **Projects CRUD**: create, edit, delete, feature/unfeature, set Published/Draft,
  preview image, live URL and GitHub URL. Search/filter list.
- **Technical stack CRUD**: category title, icon, description, skill tags, display
  order, Published/Draft, reorder via order field. Search/filter.
- **Blog CRUD**: title, summary, content, read time, Published/Draft, featured flag.
  Search/filter. Read counts are displayed.
- **Contact inbox**: read/unread toggle, mark-all-read, delete, unread count.
- **Site profile editor**: monogram, brand name, availability badge, hero headline and
  bio, portrait image/title/tagline, experience badge, section headings and subtitles
  (projects, skills, blog, contact), contact email, GitHub handle/URL, footer text.
- All mutations validate lengths, sanitize URLs, and return the refreshed overview.
- Source: `src/components/UserContentPanel.tsx`, `server/routes/accountContent.ts`,
  `src/lib/api.ts`.

### Workspace — Issues tab (support)
- Create a support ticket (subject + description).
- List own tickets with status and priority.
- Open a ticket thread with the full message history.
- Reply to an open/in-progress ticket; resolved tickets are read-only.
- Counts of open / in-progress / resolved tickets.
- Source: `server/routes/accountSupport.ts`.

### Account management
- Update display name.
- Permanently delete the account (requires typing `DELETE`); guarded so the last admin
  cannot self-delete, and requires a privileged Supabase key on the server.
- Source: `server/routes/accountSupport.ts`.

### Image upload
- Upload JPEG, PNG or WebP (max 4 MB) to Supabase Storage; returns a public URL and
  storage path. Files are namespaced per user: `portfolio-assets/uploads/<uid>/...`.
- Source: `server/routes/adminInfra.ts`, `POST /api/account/storage/upload`.

## 3. Admin console (`/admin`, `/admin/login`)

### Authentication surfaces
- **Admin login** for users whose highest role is `admin`.
- **First-run setup**: shown automatically when zero admins exist; creates the first
  admin and then locks setup.
- **Invite acceptance**: `#invite=<token>` links let invited users set a password.
- Source: `src/pages/AdminLogin.tsx`, `server/routes/auth.ts`,
  `server/routes/invitations.ts`.

### Overview metrics
- Total team members and new members in the last 7 days.
- Open/in-progress issues and resolved issues.
- Navigation between Team and Issues sections.
- Source: `src/pages/AdminDashboard.tsx`, `server/routes/adminSupport.ts`.

### Team panel
- List all users with email, display name, status, join date and role badges.
- Change a user's role (`admin`, `reviewer`, `member`) with server-side guardrails:
  - cannot remove your own admin role;
  - the last admin cannot be demoted.
- Invite a teammate by email with a role; returns a one-time accept link.
- List pending invitations with expiry and status; revoke pending invitations.
- Source: `src/components/TeamPanel.tsx`, `server/routes/adminUsers.ts`,
  `server/routes/invitations.ts`.

### Issues panel
- Support summary cards (total users, new users, open/in-progress, resolved).
- Filter tickets by status.
- Open a ticket thread, reply, and mark a reply as the **solution** (resolves the
  ticket and clears any previous solution).
- Change ticket status (`open`, `in_progress`, `resolved`) and priority
  (`low`, `normal`, `high`).
- All admin actions are written to the audit log.
- Source: `src/components/AdminIssuesPanel.tsx`, `server/routes/adminSupport.ts`.

### Admin infrastructure tools
- Download the live `supabase/schema.sql` from the running server
  (`GET /api/admin/supabase-schema`).
- Sync a user's relational content into the JSON bundle stored in Supabase Storage
  (`POST /api/admin/storage/sync`).

## 4. Cross-cutting platform behaviour

- **Multi-tenancy:** each account owns its content; relational rows are scoped by
  `owner_id` and RLS. Public reads are limited to Published rows.
- **Three data modes:** `supabase` (relational tables), `supabase-storage` (JSON bundle
  in a private bucket), and `local-preview` (in-memory defaults, no persistence).
  The server detects the mode at runtime.
- **Resilient media:** project images and portraits fall back to local assets when a
  remote image fails (`ResilientImage`, `resolveLocalFallbackImage`).
- **Audit trail:** signup, bootstrap, invitations, role changes, issue replies and
  account deletion are recorded in `audit_log` (append-only).
- **Rate limiting:** login, setup, signup, invite acceptance and contact submissions are
  throttled per IP in fixed windows.
- **Security headers & CORS:** same-origin CORS, nosniff, frame, referrer and permissions
  policies are applied to every response.
