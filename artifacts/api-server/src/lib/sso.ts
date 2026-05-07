import { eq } from "drizzle-orm";
import { db, usersTable, adminsTable, type User, type Admin } from "@workspace/db";
import { verifyPassword } from "./auth";

export interface UserAuthAdapter {
  verifyUserCredentials(
    email: string,
    password: string,
  ): Promise<User | null>;
  /**
   * Stub for marketplace SSO: returns a User if the caller already has a
   * valid BlackBull Marketplace session bound to a known email. The local
   * implementation always returns null; the real marketplace adapter would
   * verify the session token (cookie/header) against the marketplace API.
   */
  resolveMarketplaceSession(req: {
    headers: Record<string, string | string[] | undefined>;
  }): Promise<User | null>;
}

export interface AdminAuthAdapter {
  verifyAdminCredentials(
    email: string,
    password: string,
  ): Promise<Admin | null>;
  /** See UserAuthAdapter.resolveMarketplaceSession. */
  resolveMarketplaceSession(req: {
    headers: Record<string, string | string[] | undefined>;
  }): Promise<Admin | null>;
}

class LocalUserAuthAdapter implements UserAuthAdapter {
  async verifyUserCredentials(email: string, password: string): Promise<User | null> {
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, email.toLowerCase()));
    if (!user) return null;
    const ok = await verifyPassword(password, user.passwordHash);
    return ok ? user : null;
  }
  async resolveMarketplaceSession(): Promise<User | null> {
    return null;
  }
}

class LocalAdminAuthAdapter implements AdminAuthAdapter {
  async verifyAdminCredentials(email: string, password: string): Promise<Admin | null> {
    const [admin] = await db
      .select()
      .from(adminsTable)
      .where(eq(adminsTable.email, email.toLowerCase()));
    if (!admin) return null;
    const ok = await verifyPassword(password, admin.passwordHash);
    return ok ? admin : null;
  }
  async resolveMarketplaceSession(): Promise<Admin | null> {
    return null;
  }
}

export const userAuth: UserAuthAdapter = new LocalUserAuthAdapter();
export const adminAuth: AdminAuthAdapter = new LocalAdminAuthAdapter();
