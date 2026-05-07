import { db, adminsTable } from "@workspace/db";
import { hashPassword } from "./auth";
import { logger } from "./logger";

export async function bootstrapFirstAdmin(): Promise<void> {
  const existing = await db.select({ id: adminsTable.id }).from(adminsTable).limit(1);
  if (existing.length > 0) return;

  const email = process.env["BOOTSTRAP_ADMIN_EMAIL"] || "admin@blackbull.local";
  const rawPassword = process.env["BOOTSTRAP_ADMIN_PASSWORD"] || "changeme-on-first-login";
  const name = process.env["BOOTSTRAP_ADMIN_NAME"] || "BlackBull Admin";

  const passwordHash = await hashPassword(rawPassword);
  await db.insert(adminsTable).values({
    email: email.toLowerCase(),
    passwordHash,
    name,
  });

  logger.warn(
    { email, usingDefaultPassword: !process.env["BOOTSTRAP_ADMIN_PASSWORD"] },
    "Bootstrapped first admin account. Sign in and change the password immediately.",
  );
}
