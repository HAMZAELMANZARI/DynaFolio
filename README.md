<div align="center">
  <img src="doc/assets/banner.svg" alt="Portfolio Platform — multi-tenant portfolio and CMS" width="100%" />
</div>

# Portfolio Platform

A multi-tenant portfolio and CMS platform. Each member gets an isolated public
portfolio at `/u/:slug` and a private dashboard to manage projects, technical stack,
blog posts, profile copy and their contact inbox. Admins get a separate console for
team management, invitations and support tickets.

**Stack:** React 19 · Vite 8 · Tailwind CSS 4 · Express 4 · TypeScript · Supabase
(PostgreSQL, Auth, Storage)

## Features

- Public portfolio pages with projects, skills, blog and a contact form
- Searchable member directory
- Member workspace: full CRUD for projects, tech stacks, blogs, messages and site
  profile with Published/Draft state
- Support tickets with threaded replies, status and priority
- Admin console: team roles, email invitations, support inbox and metrics
- Multi-tenant data isolation with row-level security
- Supabase Auth sessions via HttpOnly cookies, rate limiting and an audit log
- Three data modes: relational tables, private JSON storage bundle, or local preview

## Quick start

```bash
npm install
cp .env.example .env       # add Supabase URL + keys (optional for read-only preview)
npm run dev                # http://localhost:3000
```

1. Apply `supabase/schema.sql` in your Supabase project (or run the migrations).
2. Optionally load demo content with `supabase/seed.sql`.
3. Open `/admin/login` to create the first admin account (first-run setup).

Without Supabase credentials the public site renders in `local-preview` mode from
built-in defaults; authentication and persistence are disabled.

## Routes

| Path | Screen | Access |
| --- | --- | --- |
| `/` | Home + directory preview | Public |
| `/portfolios` | Portfolio directory | Public |
| `/u/:slug` | Public portfolio | Public |
| `/login`, `/signup`, `/account` | Member auth and workspace | Public / signed in |
| `/admin/login` | Admin login, setup, invite acceptance | Public |
| `/admin` | Admin console | Admin |

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Express + Vite dev server |
| `npm run build` | Build the client to `dist/` |
| `npm start` | Run the production server |
| `npm run lint` | Type-check (`tsc --noEmit`) |
| `npm test` | Run unit and HTTP tests |

## Documentation

Full documentation is in [`doc/`](./doc/README.md):

- [Feature reference](./doc/FEATURES.md)
- [Architecture](./doc/ARCHITECTURE.md)
- [API reference](./doc/API.md)
- [Database & RLS](./doc/DATABASE.md)
- [Auth & security](./doc/AUTH_AND_SECURITY.md)
- [Configuration](./doc/CONFIGURATION.md)
- [Development guide](./doc/DEVELOPMENT.md)

## Project structure

```
frontend/                      React SPA, Vite config, public assets
  index.html
  src/                         Pages, components, API client, browser Supabase client
  public/
  vite.config.ts
backend/                       Express app and server-side code
  server.ts                    App factory + dev/prod serving
  server-kernel.ts             Shared server core
  server/routes/               Public, auth, account, admin routes
  tests/                       Unit and HTTP regression tests
shared/                        Domain types and pure utilities used by both layers
supabase/                      Schema, migrations, seed data
doc/                           Documentation
design/                        HTML mockups and original brief
```

## Build
Designed and executed with the help of an assistant agent