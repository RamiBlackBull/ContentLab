---
name: ContentLab auth architecture
description: Two separate auth systems (users vs admins) and the super-admin bridge between them
---

# Two separate auth systems

ContentLab has two fully independent token-based auth systems sharing one `sessions` table:
- **Users**: `usersTable`, client token `contentlab_token`, `requireUser`, sessions keyed by `sessions.userId`. Endpoints under `/api/auth/*`, `/api/me/*`, `/api/generations/*`.
- **Admins**: `adminsTable`, client token `contentlab_admin_token`, `requireAdmin`, sessions keyed by `sessions.adminId`. Endpoints under `/api/admin/*`. Admin route layer relies on `req.admin` (a real Admin row) for identity (self-delete guard, change-own-password).

`getAuthToken()` (contentlab/src/lib/auth.ts) picks which token to send based on whether the path starts with `/admin`.

# Super-admin bridge (customer app -> admin dashboard)

`users.is_super_admin` is the explicit privilege tag (only an admin/DB can set it). A super-admin user logged into the main app sees a discreet "Admin dashboard" sidebar entry (gated on `me.user.isSuperAdmin`); regular customers see nothing.

Clicking calls `POST /api/auth/admin-bridge` (requireUser): 403 unless `is_super_admin`, else find-or-create an admin row keyed by lowercased email (race-safe via `onConflictDoNothing` + reselect, unusable random password) and mint a **real** admin session.

**Why mint a real admin session instead of teaching requireAdmin to accept super-admin user tokens:** the entire admin route layer depends on `req.admin` being a real Admin row; minting a real admin session keeps all admin endpoints working unchanged.

**Critical:** bridged sessions store `sessions.bridgedFromUserId`. `requireAdmin` re-checks that user's `is_super_admin` live on every request, so demoting the user instantly revokes the lingering admin token. Non-bridged admin sessions (direct `/admin/login`) skip this check. App logout clears both tokens.

**How to apply:** any new privilege bridge must stay revocable — never mint a standalone long-lived elevated session without binding it back to a live-checked authority. Don't authorize by email match alone (open trial signup means a user could register an admin's email); authorize by the explicit flag.
