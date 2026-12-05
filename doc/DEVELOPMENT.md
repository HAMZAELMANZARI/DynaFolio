# Development Guide

## Requirements

- Node.js 20+ (uses the built-in `node:test` runner and `fetch`)
- npm (a `bun.lock` is also present, but scripts are npm-oriented)
- Optional: Supabase project for full functionality, Supabase CLI for migrations

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start `tsx backend/server.ts` with Express + Vite middleware and HMR on `PORT` (default 3000) |
| `npm run build` | Build the client into `dist/` with Vite |
| `npm start` | Run `tsx backend/server.ts`. Set `NODE_ENV=production` to serve the built `dist/` |
| `npm run preview` | Preview the Vite build |
| `npm run lint` | Type-check with `tsc --noEmit` |
| `npm test` | Run all tests with the Node test runner via `tsx` |

`npm run clean` removes `dist/` and any stale `backend/server.js`.

## Testing

Tests use `node:test` + `node:assert/strict`, executed by `tsx`:

```bash
npm test
```

| File | Covers |
| --- | --- |
| `shared/portfolioUtils.test.ts` | Filters, validation, skill parsing, storage URLs, defaults |
| `backend/tests/unit/authRegression.test.ts` | Rate-limit window, role precedence, invite token hashing/validation |
| `backend/tests/unit/rlsRegression.test.ts` | Owner-scoped RLS, bootstrap guard, function privilege hardening |
| `backend/tests/unit/seedDataLocation.test.ts` | Seed data lives in Supabase files, not the server kernel |
| `backend/tests/unit/storageScope.test.ts` | Per-owner storage paths and sync scoping |
| `backend/tests/http/authz.test.ts` | Injected auth resolver + member denial on admin routes |

`backend/tests/http/authz.test.ts` boots the real Express app on an ephemeral port with an
injected `resolveAuthUser`, so no Supabase connection is needed. Regression tests read
SQL and source files directly to assert security invariants.

When adding a test, register any new path in the `test` script in `package.json` or keep
it under the existing globs (`backend/tests/unit/*.test.ts`, `backend/tests/http/*.test.ts`).

## Project layout

```
.
├── frontend/
│   ├── index.html            Vite entry HTML
│   ├── public/               Static public files
│   ├── src/
│   │   ├── main.tsx          React entry
│   │   ├── App.tsx           Router + admin gate
│   │   ├── pages/            Route screens
│   │   ├── components/       Feature panels and shared UI
│   │   └── lib/              API client and browser Supabase client
│   └── vite.config.ts
├── backend/
│   ├── server.ts             Express app factory + dev/prod serving
│   ├── server-kernel.ts      Config, Supabase, data access, auth, validation, audit
│   ├── server/
│   │   ├── logger.ts
│   │   └── routes/           Public, auth, account, admin route modules
│   └── tests/                Unit and HTTP tests
├── shared/
│   ├── types.ts              Domain types shared by frontend + backend
│   └── portfolioUtils.ts     Pure utilities, defaults, validation, storage helpers
├── supabase/
│   ├── schema.sql            Canonical schema + storage
│   ├── seed.sql              Optional demo content
│   ├── migrations/           Ordered SQL migrations
│   └── config.jsonc          Supabase CLI config
├── design/                   Static HTML mockups + original brief
├── doc/                      This documentation
└── tsconfig.json, package.json
```

## Conventions

- **TypeScript everywhere.** Type-only imports use `import type`.
- **Route modules export a `register*Routes(app)` function**; `backend/server.ts` calls each one.
- **Shared server helpers live in `backend/server-kernel.ts`** and are re-exported in its final block.
- **Domain types live in `shared/types.ts`** and are shared by client and server.
- **Server data uses snake_case; the API and UI use camelCase.** Mappers convert rows.
- **Every authenticated write is owner-scoped** with `.eq('owner_id', user.id)` even
  when RLS already enforces it.
- **No comments unless they add non-obvious context**; prefer clear names.
- **Security-sensitive changes should update the regression tests** under `backend/tests/unit`.

## Adding an endpoint

1. Add the handler to the appropriate `backend/server/routes/*.ts` module (or create a module and
   register it in `backend/server.ts`).
2. Validate input lengths and sanitise URLs/status the same way existing handlers do.
3. Scope data access to the owner and write an audit entry for privileged actions.
4. Add a typed client function in `frontend/src/lib/api.ts` and types in `shared/types.ts` if needed.
5. Add a regression test if the change affects auth, RLS, or storage scoping.

## Verification checklist

Before opening a PR:

```bash
npm run lint   # tsc --noEmit
npm test       # node test runner
npm run build  # production bundle
```

Also sanity-check `/`, `/portfolios`, `/u/<slug>`, `/login`, `/account`,
`/admin/login` and `/admin` in the browser.

## Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| `databaseMode: "local-preview"` | Supabase env vars missing or wrong; check `.env` and restart |
| Authenticated writes return `503` | No persistence configured (local-preview), or storage schema missing |
| Admin login returns `403` | Account is not an admin, is suspended, or has no role |
| First-run setup returns `409` | An admin already exists, or another bootstrap is in progress |
| Storage upload `403` | Privileged Supabase key missing; the server cannot write to the bucket |
| Everything renders default content | Relational schema not applied and no storage bundle; run `supabase/schema.sql` |
| Rate-limited unexpectedly during development | In-memory per-IP limits; wait for the 15-minute window or restart the dev server |
| Port already in use | Set `PORT` to a free port |
