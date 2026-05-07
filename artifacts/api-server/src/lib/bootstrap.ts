import { randomBytes } from "node:crypto";
import { db, adminsTable } from "@workspace/db";
import { hashPassword } from "./auth";
import { logger } from "./logger";

export async function bootstrapFirstAdmin(): Promise<void> {
  const existing = await db.select({ id: adminsTable.id }).from(adminsTable).limit(1);
  if (existing.length > 0) return;

  const isProd = process.env["NODE_ENV"] === "production";
  const email = (process.env["BOOTSTRAP_ADMIN_EMAIL"] || "").trim().toLowerCase();
  const providedPassword = process.env["BOOTSTRAP_ADMIN_PASSWORD"] || "";
  const name = process.env["BOOTSTRAP_ADMIN_NAME"] || "BlackBull Admin";

  if (isProd) {
    if (!email || !providedPassword) {
      logger.error(
        "Refusing to bootstrap first admin in production without BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD set. " +
          "Set both env vars and restart, or seed the admins table manually.",
      );
      return;
    }
    if (providedPassword.length < 12) {
      logger.error(
        "Refusing to bootstrap first admin in production: BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters.",
      );
      return;
    }
    const passwordHash = await hashPassword(providedPassword);
    await db.insert(adminsTable).values({ email, passwordHash, name });
    logger.warn({ email }, "Bootstrapped first admin from BOOTSTRAP_ADMIN_* env. Change the password after first login.");
    return;
  }

  const devEmail = email || "admin@blackbull.local";
  const devPassword = providedPassword || randomBytes(18).toString("base64url");
  const passwordHash = await hashPassword(devPassword);
  await db.insert(adminsTable).values({ email: devEmail, passwordHash, name });
  logger.warn(
    { email: devEmail, password: devPassword, generated: !providedPassword },
    "Bootstrapped first admin (development only). This password is shown ONLY in dev logs — change it after first login.",
  );
}
