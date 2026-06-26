---
name: HeroUI overlay (Modal/Drawer) exit backdrop
description: Why an always-mounted HeroUI Modal/Drawer can leave a backdrop that blocks all clicks after close, and how to avoid it.
---

# HeroUI Modal/Drawer exit-animation backdrop trap

When a HeroUI v3 `Modal`/`Drawer` is kept **always mounted** and toggled via the
`isOpen` prop, closing it plays an exit animation during which the backdrop
(`[data-slot="modal-backdrop"]` / `[data-slot="drawer-backdrop"]`) stays in the
DOM with `data-exiting="true"` and default `pointer-events: auto`. That backdrop
keeps intercepting pointer events until the animation completes.

**Worst case:** the Drawer backdrop dims via a CSS `opacity` *transition*. With
"reduce motion" enabled the rule becomes `transition: none`, so no `transitionend`
ever fires and react-aria **never unmounts** the overlay. The backdrop then sits
on top of the page **permanently**, swallowing every click. This reads to users as
"the whole app froze / I can't tap anything" and shows up most on phones, where
reduce-motion / battery-saver is commonly on.

**Rule:** prefer **conditionally mounting** the overlay (`{isOpen && selectedItem && <Modal .../>}`)
so closing unmounts it immediately and removes the backdrop. This trades the slide/fade-out
animation for guaranteed interactivity.

**Why:** controlled `isOpen` + always-mounted relies on an animation end event that
may never fire (reduced motion). Conditional mount removes that dependency entirely.

**How to apply:** for any detail/preview overlay that the user opens and closes
repeatedly, conditionally mount it. As defense-in-depth for overlays that must stay
mounted (e.g. confirm dialogs), add a global CSS rule:
`[data-slot="modal-backdrop"][data-exiting="true"],[data-slot="drawer-backdrop"][data-exiting="true"]{pointer-events:none}`
(unlayered so it wins the cascade). Note this CSS alone did NOT fix the stuck-backdrop
case in testing; the reliable fix was conditional unmount.
