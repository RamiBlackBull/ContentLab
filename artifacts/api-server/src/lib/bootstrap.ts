import { randomBytes } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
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
  const generated = !providedPassword;
  const devPassword = providedPassword || randomBytes(18).toString("base64url");
  const passwordHash = await hashPassword(devPassword);
  await db.insert(adminsTable).values({ email: devEmail, passwordHash, name });

  if (generated) {
    const credPath = resolve(process.cwd(), ".local/bootstrap-admin.txt");
    try {
      mkdirSync(dirname(credPath), { recursive: true });
      writeFileSync(
        credPath,
        `email: ${devEmail}\npassword: ${devPassword}\n\nThis file is dev-only. Change the password on first login and delete this file.\n`,
        { mode: 0o600 },
      );
      logger.warn(
        { email: devEmail, credentialsFile: credPath },
        "Bootstrapped first admin (development). Credentials written to a local file — password is NOT logged. Read the file, log in, and change the password.",
      );
    } catch (err) {
      logger.error({ err }, "Bootstrapped first admin but failed to persist dev credentials file. Set BOOTSTRAP_ADMIN_PASSWORD and restart.");
    }
  } else {
    logger.warn({ email: devEmail }, "Bootstrapped first admin from BOOTSTRAP_ADMIN_PASSWORD (development).");
  }
}
