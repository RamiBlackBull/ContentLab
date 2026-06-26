---
name: HeroUI overlay (Modal/Drawer) open-glitch vs exit-backdrop trap
description: Two competing HeroUI v3 overlay failure modes (open flash-close vs stuck close backdrop) and the pattern that fixes both.
---

# HeroUI Modal/Drawer: two failure modes, one safe pattern

There are TWO distinct overlay bugs that pull in opposite directions. The wrong
fix for one re-introduces the other. The combination below resolves both.

## Failure mode A: open flashes then immediately closes ("can't get into the screen")
If you **conditionally mount** the overlay already-open in the SAME tick as the
triggering click (`{open && <Modal isOpen={open} .../>}` flipped on row click),
the triggering click's pointerup can leak into the freshly-mounted overlay's
outside-press dismiss handler, so the overlay opens then instantly closes. Real,
slightly-slower clicks (and the Replit preview iframe/proxy latency) hit this
race; tight synthetic Playwright/runTest clicks usually do NOT, so automation
passes while the real user cannot open the detail.

## Failure mode B: stuck backdrop blocks all clicks after close
If the overlay is **always mounted** and toggled via `isOpen`, closing plays an
exit animation during which the backdrop (`[data-slot="modal-backdrop"]` /
`[data-slot="drawer-backdrop"]`) stays in the DOM with `data-exiting="true"` and
default `pointer-events: auto`, intercepting clicks. Worst case: with "reduce
motion" the opacity transition becomes `transition: none`, no `transitionend`
fires, react-aria never unmounts, and the backdrop sits on top permanently
("the app froze").

## Adopted rule (fixes both)
Keep the overlay **always mounted** and drive it with `isOpen` (the canonical
react-aria control model — this avoids mode A), guard the dynamic content with a
null check inside (`{selectedItem && <Body .../>}`), AND add an unlayered global
CSS rule so a closing/stuck backdrop never blocks the page (handles mode B):

```css
[data-slot="modal-backdrop"][data-exiting="true"],
[data-slot="drawer-backdrop"][data-exiting="true"] { pointer-events: none; }
```

**Why:** conditional-unmount trades away the open race for a real, user-visible
open failure; always-mounted + the exiting-backdrop pointer-events guard keeps
opening reliable while neutralizing the stuck backdrop without depending on an
animation-end event that may never fire.

**How to apply:** for any detail/preview/confirm overlay opened from a click,
always-mount it and toggle `isOpen`; never gate the whole overlay on the same
state the triggering click sets. Ship the CSS rule once, globally. Verify in a
REAL browser the cycle: open row -> close -> immediately open another row, on
both desktop (Modal) and mobile (Drawer) viewports.
