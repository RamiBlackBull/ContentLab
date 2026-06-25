---
name: contentlab generate.test mock
description: gotcha when adding api-client-react hooks to the Create page
---

`artifacts/contentlab/src/pages/app/generate.test.tsx` replaces the entire
`@workspace/api-client-react` module with a `vi.mock` factory that returns a
hand-listed set of hooks/exports.

**Rule:** When `generate.tsx` starts using a new hook or export from
`@workspace/api-client-react` (e.g. `useGetContentProfile`), add it to that mock
factory, or the test render throws because the symbol is `undefined`.

**Why:** The mock is wholesale, not partial — it does not fall through to the
real module. Controllable state lives in the `vi.hoisted()` `h` object; expose
new query data through it (e.g. `h.contentProfile`) so individual tests can vary
it.
