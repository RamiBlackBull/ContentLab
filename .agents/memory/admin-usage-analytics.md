---
name: Admin usage analytics (Overview date range)
description: How the admin Overview date-range filtering, period comparison, and time-series bucketing work, plus the newSubscriptions data limitation.
---

# Admin Overview usage analytics

The admin Overview tab filters date-sensitive widgets by a selected period and shows "vs previous period" deltas. Endpoint: `GET /admin/usage` (api-server `routes/admin.ts`), consumed via generated `useGetUsageStats`.

## Timezone bucketing contract
The frontend computes preset/custom ranges as **local-timezone instants**, serializes them to UTC ISO (`start`/`end`), and ALSO sends `tzOffset` = `Date.getTimezoneOffset()` (minutes, UTC = local + offset).

**Rule:** the backend must bucket and label the time-series in the admin's local wall-clock space using `tzOffset`, not in UTC.

**Why:** earlier the backend truncated buckets to UTC midnight/hour. For any non-UTC admin a local-midnight start (e.g. 07:00Z) truncated down to 00:00Z, producing extra leading buckets and date labels outside the selected window. Shifting instants by `offMs = tzOffset * 60000` before truncating/labeling aligns buckets to the local calendar.

**How to apply:** if you add new time-bucketed admin charts, thread `tzOffset` through the same way; never anchor buckets to UTC boundaries when the client sends local-tz instants.

## Range semantics
`[start, end)` — start inclusive, end exclusive. Custom ranges send `end = startOfDay(addDays(lastDay, 1))` (next-day local midnight) so the full last day is included. Previous period = immediately preceding equal-length window. "Maximum" sends no start/end (all-time, `hasComparison=false`). Total Users / Subscribed headlines stay all-time; only their deltas and the generations/trials widgets are period-scoped.

## newSubscriptions limitation
There is no subscription-timestamp column in the schema. `newSubscriptions` is a **proxy**: users where `hasSubscription = true` AND `createdAt` falls in the period. It is NOT true subscription-start counting. A real metric needs a `subscribedAt` (or events) column.
