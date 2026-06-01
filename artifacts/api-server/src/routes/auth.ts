import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable, adminsTable } from "@workspace/db";
import {
  SignupTrialBody,
  LoginBody,
  UpdateContentProfileBody,
} from "@workspace/api-zod";
import { readContentProfile, writeContentProfile } from "../lib/contentProfile";
import {
  createAdminSession,
  createUserSession,
  destroySession,
  generateToken,
  hashPassword,
  publicUser,
  requireUser,
  verifyPassword,
} from "../lib/auth";
import { computeQuota } from "../lib/quota";
import { getFormSchemas, getLanding } from "../lib/settings";
import { userAuth } from "../lib/sso";

const router: IRouter = Router();

router.get("/landing", async (_req, res): Promise<void> => {
  const landing = await getLanding();
  res.json(landing);
});

router.get("/forms", async (_req, res): Promise<void> => {
  const forms = await getFormSchemas();
  res.json(forms);
});

router.post("/auth/signup-trial", async (req, res): Promise<void> => {
  const parsed = SignupTrialBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const data = parsed.data;
  if (typeof data.password !== "string" || data.password.length < 8) {
    res.status(400).json({ error: "Password must be at least 8 characters" });
    return;
  }
  const [existing] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, data.email.toLowerCase()));
  if (existing) {
    res.status(409).json({ error: "Email already in use" });
    return;
  }
  const passwordHash = await hashPassword(data.password);
  const [created] = await db
    .insert(usersTable)
    .values({
      email: data.email.toLowerCase(),
      passwordHash,
      firstName: data.firstName,
      lastName: data.lastName,
      phone: data.phone,
      state: data.state,
      businessName: data.businessName ?? null,
      about: data.about ?? null,
      formData: data.formData ?? {},
    })
    .returning();
  const token = await createUserSession(created!.id);
  res.status(201).json({ token, user: publicUser(created!) });
});

router.post("/auth/sso/marketplace", async (req, res): Promise<void> => {
  const user = await userAuth.resolveMarketplaceSession(req);
  if (!user) {
    res.status(401).json({ error: "No active marketplace session" });
    return;
  }
  const token = await createUserSession(user.id);
  res.json({ token, user: publicUser(user) });
});

router.post("/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const user = await userAuth.verifyUserCredentials(
    parsed.data.email,
    parsed.data.password,
  );
  if (!user) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }
  const token = await createUserSession(user.id);
  res.json({ token, user: publicUser(user) });
});

router.post("/auth/logout", requireUser, async (req, res): Promise<void> => {
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) {
    await destroySession(auth.slice(7));
  }
  res.sendStatus(204);
});

router.post("/auth/admin-bridge", requireUser, async (req, res): Promise<void> => {
  const user = req.user!;
  if (!user.isSuperAdmin) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  const email = user.email.toLowerCase();
  let [admin] = await db
    .select()
    .from(adminsTable)
    .where(eq(adminsTable.email, email));
  if (!admin) {
    const passwordHash = await hashPassword(generateToken() + generateToken());
    // onConflictDoNothing keeps concurrent first-time bridges race-safe: one
    // insert wins, the rest no-op, then everyone re-selects the same row.
    await db
      .insert(adminsTable)
      .values({
        email,
        name: `${user.firstName} ${user.lastName}`.trim() || user.email,
        passwordHash,
      })
      .onConflictDoNothing();
    [admin] = await db
      .select()
      .from(adminsTable)
      .where(eq(adminsTable.email, email));
  }
  const token = await createAdminSession(admin!.id, user.id);
  res.json({ token });
});

router.get("/auth/me", requireUser, async (req, res): Promise<void> => {
  const user = req.user!;
  const quota = await computeQuota(user);
  res.json({ user: publicUser(user), quota });
});

router.get("/me/content-profile", requireUser, async (req, res): Promise<void> => {
  res.json(readContentProfile(req.user!));
});

router.put("/me/content-profile", requireUser, async (req, res): Promise<void> => {
  const parsed = UpdateContentProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const updated = await writeContentProfile(req.user!, parsed.data);
  res.json(updated);
});

export default router;
