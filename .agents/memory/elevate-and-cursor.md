---
name: shadcn elevate utilities and button cursor
description: Hover/active feedback and pointer cursor for buttons in the contentlab artifact
---

# Hover feedback relies on the "elevate" utility classes

The shadcn `button.tsx` and `badge.tsx` (in `artifacts/contentlab/src/components/ui`) reference utility classes `hover-elevate`, `active-elevate`, `hover-elevate-2`, `active-elevate-2` to render their hover/active overlay. Those classes are NOT built into Tailwind — they must be defined as an `@layer utilities` block in `index.css` (a `::after` overlay tinted with `var(--elevate-1)` / `var(--elevate-2)`).

**Why this matters:** this project's `index.css` was missing that block, so every shadcn button/badge had dead classes and NO hover feedback. The canonical definition lives in the artifacts template at `.local/skills/artifacts/artifacts/react-vite/files/src/index.css` (search "elevate"). Copy it verbatim rather than reconstructing it.

**How to apply:** to give any custom/native button the same subtle hover, add `className="hover-elevate"` (the element must not have `overflow:hidden`; it works fine over inline-styled backgrounds since the overlay is a separate `::after`).

# Native buttons need an explicit cursor:pointer

Tailwind v4 no longer defaults `<button>` (or `role="tab"/"button"`) to `cursor: pointer`. Hero UI buttons set their own pointer, but plain native buttons and shadcn buttons show the default arrow. A single base-layer rule in `index.css` (`button:not(:disabled), [role="button"|"tab"|...]:not([aria-disabled="true"]) { cursor: pointer }`) fixes it site-wide without touching markup.
