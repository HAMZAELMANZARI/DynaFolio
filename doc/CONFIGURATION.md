# Configuration

Configuration is read from environment variables. Copy `.env.example` to `.env` and fill
in the values you need. The server loads `.env` at startup.

## Environment variables

### Server

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `NODE_ENV` | unset | Set to `production` to serve `dist/` and mark cookies `Secure` |
| `TRUST_PROXY` | `false` | Express `trust proxy` setting (`true`, a hop count, or a subnet). Set when behind a proxy/load balancer so client IPs are correct |
| `DISABLE_HMR` | unset | Set to `true` to disable Vite HMR/file watching in development |

### Supabase

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL (server). Falls back to `VITE_SUPABASE_URL` |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only.** Privileged key used for admin auth operations and trusted data access |
| `SUPABASE_SECRET_KEY` | Alternative privileged key (used if the service role key is absent) |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable/anon key used for password sign-in and token verification |
| `VITE_SUPABASE_URL` | Client-visible Supabase URL (also used server-side as a fallback) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Client-visible publishable key (also used as an auth fallback) |

The server builds two clients:

- `supabaseServer` — privileged client (`SUPABASE_SERVICE_ROLE_KEY` /
  `SUPABASE_SECRET_KEY` / publishable fallback).
- `supabaseAuth` — publishable client used only for password sign-in.

At minimum, authentication requires `SUPABASE_URL` plus a publishable key. Server-side
admin operations (bootstrap, invitations, account deletion, storage writes) require a
privileged key.

### Optional admin bootstrap

| Variable | Default | Purpose |
| --- | --- | --- |
| `ADMIN_EMAIL` | `admin@ehtshamul.dev` | Email shown/hinted on the first-run setup screen |
| `ADMIN_PASSWORD` | unset | Not required; first-run setup is the supported path |

### Legacy / AI Studio

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Present in `.env.example` from the original scaffold; not used by current code |
| `APP_URL` | Present in `.env.example`; not used by current code |

> Never prefix secrets with `VITE_` — those values are bundled into the client.

## Database modes

The server picks a mode automatically:

1. **`supabase`** — `SUPABASE_URL` and a key are set, and the relational tables are
   reachable. This is the intended production mode.
2. **`supabase-storage`** — the relational schema is missing, but a JSON bundle exists
   in the private `portfolio-data` bucket. Content is stored as
   `owners/<uid>/portfolio-store.json`.
3. **`local-preview`** — no Supabase configuration (or nothing persisted). Public pages
   render from built-in defaults; authenticated writes return `503`.

The current mode is returned as `databaseMode` by overview, auth-status and public
portfolio endpoints.

## Supabase setup

1. Create a Supabase project.
2. Open **SQL Editor** and run `supabase/schema.sql` (full schema + storage buckets), or
   apply migrations with the Supabase CLI:
   ```bash
   supabase link --project-ref <your-ref>
   supabase db push
   ```
3. (Optional) Load demo content:
   ```bash
   supabase db execute --file supabase/seed.sql
   ```
   Seeded content is assigned to the first admin account.
4. Copy the project URL and keys into `.env`:
   - URL → `SUPABASE_URL` / `VITE_SUPABASE_URL`
   - anon/publishable key → `SUPABASE_PUBLISHABLE_KEY` /
     `VITE_SUPABASE_PUBLISHABLE_KEY`
   - service role key → `SUPABASE_SERVICE_ROLE_KEY` (server only)
5. Ensure Auth email confirmation settings match your intent. Signup sends a
   confirmation email when Supabase requires confirmation.
6. Start the server and open `/admin/login` to create the first admin.

## Local preview without Supabase

```bash
npm install
npm run dev
```

With no Supabase variables the public site renders default content
(`databaseMode: "local-preview"`). Signup/login and persistence are unavailable. This is
useful for UI work only.
