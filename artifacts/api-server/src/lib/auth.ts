import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import type { Request, Response, NextFunction } from "express";
import { db, sessionsTable, usersTable, adminsTable } from "@workspace/db";
import type { User, Admin } from "@workspace/db";

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function generateToken(): string {
  return randomBytes(32).toString("hex");
}

export async function createUserSession(userId: number): Promise<string> {
  const token = generateToken();
  await db.insert(sessionsTable).values({ token, userId });
  return token;
}

export async function createAdminSession(
  adminId: number,
  bridgedFromUserId?: number,
): Promise<string> {
  const token = generateToken();
  await db.insert(sessionsTable).values({ token, adminId, bridgedFromUserId });
  return token;
}

export async function destroySession(token: string): Promise<void> {
  await db.delete(sessionsTable).where(eq(sessionsTable.token, token));
}

function readToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith("Bearer ")) return auth.slice(7);
  return null;
}

export interface AuthedUserRequest extends Request {
  user: User;
  sessionToken: string;
}

export interface AuthedAdminRequest extends Request {
  admin: Admin;
  sessionToken: string;
}


export async function requireUser(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = readToken(req);
  if (!token) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const [session] = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.token, token));
  if (!session || !session.userId) {
    res.status(401).json({ error: "Invalid session" });
    return;
  }
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, session.userId));
  if (!user) {
    res.status(401).json({ error: "User not found" });
    return;
  }
  (req as AuthedUserRequest).user = user;
  (req as AuthedUserRequest).sessionToken = token;
  next();
}

export async function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const token = readToken(req);
  if (!token) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const [session] = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.token, token));
  if (!session || !session.adminId) {
    res.status(401).json({ error: "Invalid admin session" });
    return;
  }
  const [admin] = await db
    .select()
    .from(adminsTable)
    .where(eq(adminsTable.id, session.adminId));
  if (!admin) {
    res.status(401).json({ error: "Admin not found" });
    return;
  }
  // Sessions minted via the super-admin bridge stay tied to the originating
  // user: revoke admin access immediately if that user loses super-admin status.
  if (session.bridgedFromUserId != null) {
    const [bridgedUser] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, session.bridgedFromUserId));
    if (!bridgedUser || !bridgedUser.isSuperAdmin) {
      res.status(401).json({ error: "Invalid admin session" });
      return;
    }
  }
  (req as AuthedAdminRequest).admin = admin;
  (req as AuthedAdminRequest).sessionToken = token;
  next();
}

export function publicUser(user: User) {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    businessName: user.businessName,
    isSuperAdmin: user.isSuperAdmin,
  };
}
