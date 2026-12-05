# Portfolio Platform — Documentation

A multi-tenant portfolio and CMS platform. Every member gets an isolated, publicly
shareable portfolio (`/u/:slug`) plus a private dashboard to manage projects, tech
stacks, blog posts, profile copy and the contact inbox. Administrators get a separate
console for team management, invitations, support tickets and platform metrics.

**Stack:** React 19 + Vite 8 + Tailwind CSS 4 (client) · Express 4 + TypeScript (server)
· Supabase (PostgreSQL, Auth, Storage) in production.

## Documentation index

| Document | What it covers |
| --- | --- |
| [FEATURES.md](./FEATURES.md) | Every user-facing and admin feature, grouped by surface |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Runtime model, request flow, data modes, module map |
| [API.md](./API.md) | Complete HTTP API reference (public, auth, account, admin) |
| [DATABASE.md](./DATABASE.md) | Tables, relationships, migrations, RLS, storage, seed |
| [AUTH_AND_SECURITY.md](./AUTH_AND_SECURITY.md) | Auth flows, roles, sessions, rate limits, hardening |
| [CONFIGURATION.md](./CONFIGURATION.md) | Environment variables, Supabase setup, database modes |
| [DEVELOPMENT.md](./DEVELOPMENT.md) | Scripts, testing, project layout, conventions, troubleshooting |

## Quick start

```bash
npm install
cp .env.example .env        # fill in Supabase keys (optional for read-only preview)
npm run dev                 # Express + Vite on http://localhost:3000
```

First run with a configured Supabase project:

1. Apply the SQL in `supabase/schema.sql` (or run the migration files) in the
   Supabase SQL editor.
2. Optionally load demo content with `supabase/seed.sql`.
3. Visit `/admin/login`. With zero admins the page switches to **first-run setup**;
   create the first admin account. Setup then locks itself.

Without Supabase credentials the app still renders public pages in
`local-preview` mode from built-in defaults, but authentication and persistence are
disabled. See [CONFIGURATION.md](./CONFIGURATION.md) for details.

## Routes

| Path | Screen | Access |
| --- | --- | --- |
| `/` | Marketing home + member directory | Public |
| `/portfolios` | Searchable portfolio directory | Public |
| `/u/:slug` | A member's public portfolio | Public |
| `/login`, `/signup` | Member sign-in / registration | Public |
| `/account` | Member workspace (content + support) | Signed in |
| `/admin/login` | Admin login, first-run setup, invite acceptance | Public |
| `/admin` | Admin console (team + issues) | Admin |

## Related files

- `README.md` (repository root) — short project overview and setup.
- `design/` — static HTML design references and the original brief.
- `supabase/` — schema, migrations, seed data and Supabase CLI config.
