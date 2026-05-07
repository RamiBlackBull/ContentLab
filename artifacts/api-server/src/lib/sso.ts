import { eq } from "drizzle-orm";
import { db, usersTable, adminsTable, type User, type Admin } from "@workspace/db";
import { verifyPassword } from "./auth";

export interface UserAuthAdapter {
  verifyUserCredentials(
    email: string,
    password: string,
  ): Promise<User | null>;
}

export interface AdminAuthAdapter {
  verifyAdminCredentials(
    email: string,
    password: string,
  ): Promise<Admin | null>;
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
}

export const userAuth: UserAuthAdapter = new LocalUserAuthAdapter();
export const adminAuth: AdminAuthAdapter = new LocalAdminAuthAdapter();
