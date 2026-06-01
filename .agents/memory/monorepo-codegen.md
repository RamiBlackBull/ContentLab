---
name: API codegen and lib rebuild order
description: Steps required after changing the API shape or a lib/db schema
---

# After changing the OpenAPI spec

Run `pnpm --filter @workspace/api-spec run codegen` to regenerate `@workspace/api-zod` and `@workspace/api-client-react` (orval). It also runs `typecheck:libs`. New endpoints surface as `use<OperationId>` hooks; new response fields appear on the generated types only after this runs.

# After editing a lib/db schema (lib/db/src/schema/*.ts)

The `@workspace/db` package exposes **compiled** types via TS project references. Editing a schema file is not enough — `pnpm --filter @workspace/api-server exec tsc --noEmit` will still see the OLD inferred row/insert types (e.g. a new column "does not exist") until you rebuild the libs:

`pnpm -w run typecheck:libs`  (runs `tsc --build`)

**Why:** consumers import built declaration files, not the raw schema source. Skipping the rebuild produces confusing "property does not exist" errors that look like a code bug but are stale types.

Apply DB changes with `cd lib/db && pnpm run push` (drizzle-kit push).
