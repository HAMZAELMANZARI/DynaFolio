# Architecture

## Overview

The project is a single TypeScript codebase that runs an Express server and serves a
React SPA. In development the server mounts Vite in middleware mode (with HMR). In
production it serves the built `dist/` bundle with an SPA fallback. Supabase provides
PostgreSQL, authentication and object storage; the server talks to Supabase with a
privileged key while clients are intentionally thin.

```
Browser (React 19 SPA)
   |  fetch(/api/...), HttpOnly session cookie
   v
Express 4 (server.ts)
   |  createApp() mounts route modules
   v
server-kernel.ts  ---->  Supabase Auth (token verification, password sign-in)
   |  data access        Supabase Postgres (tables + RLS)
   v                     Supabase Storage (portfolio-assets, portfolio-data)
Data layer:
   1. relational tables (mode = "supabase")
   2. JSON bundle in private storage (mode = "supabase-storage")
   3. built-in defaults, no persistence (mode = "local-preview")
```

## Runtime modes

The server selects a database mode at request time via `detectDatabaseMode()` and
`hasOwnerScopedContent()` (`server-kernel.ts`).

| Mode | When | Behaviour |
| --- | --- | --- |
| `supabase` | Supabase client configured and relational tables reachable | Content is read/written to owner-scoped tables (`projects`, `blogs`, `tech_stacks`, `messages`, `site_profile`) |
| `supabase-storage` | Relational schema missing, but a JSON bundle exists in `portfolio-data` | Content is read/written as `owners/<uid>/portfolio-store.json` in the private bucket |
| `local-preview` | Supabase not configured or nothing persisted | Public pages render from built-in defaults; authenticated writes return 503 because there is nowhere to persist |

Mode is surfaced to clients as `databaseMode` on overview/portfolio responses.

## Server structure

| File | Responsibility |
| --- | --- |
| `server.ts` | App factory (`createApp`), middleware, route registration, dev/prod serving, startup |
| `server-kernel.ts` | Shared config, Supabase clients, data access, auth, RBAC, rate limits, validation, audit, mappers |
| `server/logger.ts` | Structured logger (`info`, `warn`, `debug`, `fromError`) |
| `server/routes/publicPortfolio.ts` | Directory, public portfolio feed, blog read counter |
| `server/routes/contact.ts` | Public contact form delivery |
| `server/routes/auth.ts` | Status, first-run setup, admin login, member login, signup, me, logout |
| `server/routes/invitations.ts` | Invite creation/list/revoke, invite acceptance |
| `server/routes/accountContent.ts` | Member CRUD for projects, blogs, tech stacks, messages, site profile |
| `server/routes/accountSupport.ts` | Member profile, account deletion, own support tickets |
| `server/routes/adminUsers.ts` | Team listing and role changes |
| `server/routes/adminSupport.ts` | Support summary, ticket list/detail, replies, status/priority |
| `server/routes/adminInfra.ts` | Schema download, storage sync, image upload, admin overview, account dashboard |

## Request lifecycle

1. `server.ts` applies security headers, same-origin CORS, OPTIONS handling and a
   64 KB JSON body limit.
2. The route module validates the body and, for protected routes, runs `requireAuth`
   or `requireAdmin`.
3. `requireAuth` reads a bearer token or the `portfolio_session` cookie, verifies the
   Supabase user, rejects suspended users, and resolves the user's role.
4. The handler selects the data mode and reads/writes relational tables or the storage
   JSON bundle, always scoped to the owner.
5. Responses are mapped from snake_case rows to the camelCase domain types in
   `src/types.ts`.

## Client structure

| Path | Responsibility |
| --- | --- |
| `src/main.tsx` | React entry point |
| `src/App.tsx` | Path-based router (History API), admin auth gate, document titles |
| `src/pages/HomePage.tsx` | Landing page and directory preview |
| `src/pages/PortfolioDirectory.tsx` | Searchable public directory |
| `src/pages/PublicPortfolio.tsx` | Public portfolio with projects, skills, blog, contact |
| `src/pages/UserAccount.tsx` | Member auth + workspace (content and issues) |
| `src/pages/AdminLogin.tsx` | Admin login / first-run setup / invite acceptance |
| `src/pages/AdminDashboard.tsx` | Admin console shell and metrics |
| `src/components/UserContentPanel.tsx` | Member content CRUD UI |
| `src/components/TeamPanel.tsx` | Admin team + invitations UI |
| `src/components/AdminIssuesPanel.tsx` | Admin support inbox UI |
| `src/components/ResilientImage.tsx` | Image with graceful fallback |
| `src/components/RevealCard.tsx` | Scroll reveal animation wrapper |
| `src/lib/api.ts` | Typed API client and session storage |
| `src/lib/supabase.ts` | Optional browser Supabase client + row mappers |
| `src/lib/portfolioUtils.ts` | Defaults, filters, validation and storage URL helpers |
| `src/types.ts` | Shared domain types |

## Routing

Routing is client-side and path-based (`src/App.tsx`). `normalizePath` supports:

`/`, `/portfolios`, `/u/:slug`, `/login`, `/signup`, `/account`, `/admin`,
`/admin/login`.

Navigating uses `history.pushState`; back/forward is handled with `popstate`. The
`/admin` route verifies the stored session against `GET /api/auth/me` before rendering
the dashboard, otherwise it redirects to `/admin/login`.

## State and session

- The client stores session metadata in `sessionStorage` (`portfolio.auth.session`)
  with the token stripped; the actual JWT lives in the HttpOnly `portfolio_session`
  cookie.
- API calls use `credentials: 'include'`; a 401 on an authenticated request clears the
  stored session.
- Admin and member surfaces share one session; the server enforces role requirements.

## Design references

Static HTML mockups and the original brief live in `design/`:
`Public_Portfolio_Website.html`, `Admin_Login.html`, `Admin_Content_Dashboard.html`,
`prompt.txt`.
