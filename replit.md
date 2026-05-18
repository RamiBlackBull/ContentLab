# ContentLab by BlackBull

A hook / script / ad-copy generator built as a lead magnet for BlackBull Marketing. Visitors get a 7-day trial with a 2-generations-per-day quota; upgrades route to the BlackBull Marketplace.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — start the API server (Express, port from `PORT`)
- `pnpm --filter @workspace/contentlab run dev` — start the React web app
- `pnpm --filter @workspace/api-spec run codegen` — regenerate React Query hooks (`@workspace/api-client-react`) and Zod schemas (`@workspace/api-zod`) from `lib/api-spec/openapi.yaml`
- `pnpm --filter @workspace/db run push` — push Drizzle schema changes (dev only)
- `pnpm run typecheck` — full workspace typecheck
- Required env: `DATABASE_URL`, plus the Replit-managed Anthropic integration (`@workspace/integrations-anthropic-ai`) for generation.

## Surfaces

- **Public landing + opt-in** (`artifacts/contentlab/src/pages/landing.tsx`) — CMS-driven copy, signup form with admin-defined extra fields.
- **Authenticated app** (`artifacts/contentlab/src/pages/app/*`) — generate hooks/scripts/ad copy, history, edit/delete.
- **Admin console** (`artifacts/contentlab/src/pages/admin/*`) — Settings, Prompts (versioned), KB, Forms (form-builder), Landing CMS, Users, Admins, Usage.

## Where things live

- API routes: `artifacts/api-server/src/routes/{auth,admin,generations}.ts` (mounted by `routes/index.ts`)
- Generation pipeline: `artifacts/api-server/src/lib/generate.ts`
- Knowledge base + retrieval: `artifacts/api-server/src/lib/kb.ts`
- Settings + CMS persistence: `artifacts/api-server/src/lib/settings.ts`
- Prompt versioning: `artifacts/api-server/src/lib/prompts.ts`
- DB schema (single source of truth): `lib/db/src/schema/*.ts`
- API contract (single source of truth): `lib/api-spec/openapi.yaml`

## First-admin bootstrap

On startup, `lib/bootstrap.ts` checks the `admins` table and seeds the first admin if it is empty.

- **Production (`NODE_ENV=production`)**: requires `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` (≥ 12 chars). If either is missing or the password is too short, bootstrap is **skipped with a loud error log** — no default credentials are ever created. Seed the table manually or set both env vars and restart.
- **Development**: if `BOOTSTRAP_ADMIN_PASSWORD` is unset, a random URL-safe password is generated and printed once to the dev logs. `BOOTSTRAP_ADMIN_EMAIL` defaults to `admin@blackbull.local`.
- `BOOTSTRAP_ADMIN_NAME` (optional, defaults to `BlackBull Admin`).

Once one admin exists, the bootstrap is a no-op. Use the admin console to add/remove additional admins.

## Auth adapters (SSO swap point)

`lib/sso.ts` wraps user and admin credential verification behind `UserAuthAdapter` / `AdminAuthAdapter` interfaces. The current implementation is local bcrypt; swapping to BlackBull Marketplace SSO is a one-file change — implement the interface, export `userAuth`/`adminAuth`, and login routes pick it up unchanged.

## Architecture decisions

- **Hybrid KB retrieval, no embedding API**: `lib/kb.ts` chunks every entry into `kb_chunks` (cascade-deleted with the parent), computes a TF-IDF "embedding" per chunk, and at query time scores cosine similarity for semantic retrieval *plus* a tag-diverse sample matched on **upload taxonomy** (platform / format / niche / audience derived from the request). Reindex is automatic on entry create/upload/body/title change and exposed manually via `POST /admin/kb/reindex`.
- **Hot context layer**: every generation prepends an admin-editable master style guide, voice rules, and a per-mode framework (hook / script / ad-copy) ahead of any KB context. Lives in `Settings` and is rendered by `hotContext()` in `generate.ts`.
- **Per-mode model + temperature**: `Settings` carries `modelHook/modelScript/modelAdcopy` and matching temperatures; `generate.ts` picks per component. A global `model` is kept as fallback for missing per-mode values.
- **Quota / trial**: enforced in the user generation route (2/day, 7-day trial window) before calling the model. Upgrade CTA links to `settings.marketplaceUrl`.
- **Form-builder** (`/admin/forms` + public `/forms`): admins define extra opt-in and generation fields (text/textarea/email/tel/select with options); landing and generate pages render them dynamically and post values as `formData` / `inputs.extras`. Required dynamic fields are validated client-side.
- **Admin password model**: `POST /admin/admins/me/password` requires the current password; `POST /admin/admins/:id/password` is for resetting *another* admin (self-target is blocked with 403). Last-admin guard prevents deleting/demoting the only super-admin.
- **KB upload** uses `multer.memoryStorage` (20 MB cap), parses `.txt/.md/.pdf/.docx` (`pdf-parse`, `mammoth`), creates the entry, then auto-reindexes.

## User preferences

- **No em dashes**: never use em dashes (—) in any code, copy, comments, commit messages, or UI text anywhere in the app. Use commas, parentheses, regular hyphens (-), or rewrite the sentence instead.
- **Vocabulary**: "frontend" refers to the customer-facing surfaces (landing + `/app`); "backend" refers to the admin console (`/admin`).
