# Agent Guide

## Stack and layout

- Single root npm package, no workspaces: React 19 + Vite 8 + Tailwind 4 SPA in `frontend/`, Express 4 API in `backend/`, Supabase (Postgres/Auth/Storage).
- `backend/server.ts` owns app setup, middleware, route registration, and Vite dev middleware/prod static serving. `backend/server-kernel.ts` holds config, Supabase clients, auth/RBAC, rate limits, validation, data modes, and row mappers.
- Route modules live in `backend/server/routes/*.ts`; each exports a `register*Routes(app)` function called from `backend/server.ts`.
- Shared domain types and pure utilities live in `shared/` and are imported by both layers (`../shared/...` from backend, `../../../shared/...` from frontend). The `@/` alias points only at `frontend/src`.
- Client routing is hand-rolled in `frontend/src/App.tsx` (`normalizePath` + History API), not React Router. A new URL route needs an entry in both `normalizePath` and the SPA rewrites in `vercel.json`.
- Vercel deploys `dist/` plus the single `api/index.ts` serverless function; `vercel.json` rewrites `/api/(.*)` to `/api` so nested API paths reach Express. Keep API endpoints under `/api/*`, and do not use `[...catchAll]` filenames there (Vercel non-Next treats them literally).

## Commands

```bash
npm run dev    # tsx backend/server.ts; Express + Vite HMR on PORT (default 3000)
npm run lint   # tsc --noEmit only; there is no ESLint
npm test       # node:test via tsx; all suites
npx tsx --test backend/tests/http/authz.test.ts   # run one test file
npm run build  # Vite client build to dist/; backend is never compiled
```

- CI (Node 22) runs `npm ci` -> `npm run lint` -> `npm test` -> `npm run build`. Use npm; `bun.lock` exists but the scripts and CI are npm-based.
- `npm start` serves the built `dist/` only when `NODE_ENV=production`; otherwise it boots dev mode with Vite middleware.
- HTTP tests start the real Express app with an injected auth resolver, so the suite needs no Supabase or `.env`.

## Configuration and data modes

- `.env` is loaded from the repo root by `dotenv/config` in `backend/server-kernel.ts`. Never prefix a secret with `VITE_`; those values are bundled into the client.
- The server picks `supabase`, `supabase-storage`, or `local-preview` at request time. With no Supabase env, public pages render built-in defaults and authenticated writes return 503 by design, not as a bug.
- Canonical schema is `supabase/schema.sql`; ordered migrations are in `supabase/migrations/`. Demo seed data belongs only in `supabase/seed.sql` (a regression test enforces this).

## Security invariants

- Regression tests in `backend/tests/unit/*` read source and SQL files as text. Moving or reformatting code they assert on can fail `npm test` even when behavior is unchanged; update tests deliberately with security changes.
- Every authenticated write must be owner-scoped with `.eq('owner_id', user.id)` even though RLS also enforces it. Storage JSON data uses `owners/<uid>/...`.
- RLS policies, private-schema role helpers, the first-admin bootstrap guard, and seed ownership are all test-asserted. Do not relax them without updating the corresponding test.

## Gotchas

- Do not remove the custom `copy-unbundled-src-assets` plugin in `frontend/vite.config.ts`: code references root-relative `/src/assets/images/...`, which the plugin copies into `dist/`.
- Database rows and raw API payloads use snake_case; client-facing types are camelCase, converted by mappers in `backend/server-kernel.ts`.
- Docs are useful but partly stale: `doc/ARCHITECTURE.md` and `README.md` reference a `design/` directory that no longer exists and old `src/lib/portfolioUtils.ts` / `src/types.ts` paths. Shared code is in `shared/`; verify against code.
