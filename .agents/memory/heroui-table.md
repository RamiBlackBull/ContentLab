---
name: HeroUI v3 Table requires Table.Content
description: Why HeroUI Table throws "cannot be rendered outside a collection" and the correct compound structure
---

# HeroUI v3 (@heroui/react) Table compound structure

`<Table>` (TableRoot) is ONLY a styling `<div>` wrapper. It does NOT create the
react-aria-components collection. The actual collection root is `<Table.Content>`
(TableContent, which renders the real react-aria `Table`).

Header/Column/Body/Row/Cell MUST be nested inside `Table.Content`, otherwise you
get the runtime error: `" cannot be rendered outside a collection."` (note the
leading space / empty component name) plus a misleading "Invalid hook call".

Correct:
```tsx
<Table className="w-full">
  <Table.Content aria-label="...">
    <Table.Header>...Table.Column...</Table.Header>
    <Table.Body>{items.map(it => <Table.Row>...Table.Cell...</Table.Row>)}</Table.Body>
  </Table.Content>
</Table>
```
`aria-label` goes on `Table.Content` (it is forwarded to the react-aria Table).

**Why:** The error message names no component and points into minified heroui
deps, so it is easy to misdiagnose as a colSpan / row-shape problem. The real
cause is the missing `Table.Content` collection layer.

**How to apply:** Any HeroUI Table usage in `artifacts/contentlab`. Also: react-aria
static Table rows should have uniform cell counts (avoid `colSpan` section-header
rows); for date/section grouping render one Table per group with a heading above it.
Guard against regressions with a jsdom render smoke test (see
`src/pages/app/history.smoke.test.tsx`) — `expect(() => render(...)).not.toThrow()`.

## Nested interactive controls inside a row that has `onAction`
When a `Table.Row` uses `onAction` (whole-row click), an in-row control (e.g. a
delete button) can also trigger the row action. Wrap such controls in a plain
element with `onPointerDown`/`onClick` `stopPropagation` so the row press never
starts. **Why:** react-aria starts the row press on the row element's pointerdown,
which still fires when a child button is clicked. Stopping propagation at a wrapper
(child of the row, parent of the button) lets the button's own `onPress` run first,
then halts bubbling before it reaches the row.
