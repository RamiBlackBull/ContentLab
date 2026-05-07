import { Router, type IRouter } from "express";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import {
  db,
  adminsTable,
  usersTable,
  generationsTable,
  promptsTable,
  knowledgeBaseTable,
} from "@workspace/db";
import {
  LoginBody,
  CreateAdminBody,
  UpdatePromptBody,
  UpdatePromptParams,
  TestPromptBody,
  TestPromptParams,
  UpdateSettingsBody,
  UpdateLandingBody,
  CreateKbBody,
  UpdateKbBody,
  UpdateKbParams,
  DeleteKbParams,
  DeleteAdminParams,
} from "@workspace/api-zod";
import {
  createAdminSession,
  hashPassword,
  requireAdmin,
  verifyPassword,
  type AuthedAdminRequest,
} from "../lib/auth";
import {
  getLanding,
  getSettings,
  saveLanding,
  saveSettings,
  DEFAULT_SETTINGS,
} from "../lib/settings";
import {
  DEFAULT_PROMPTS,
  saveNewPromptVersion,
} from "../lib/prompts";
import { generate } from "../lib/generate";

const router: IRouter = Router();

router.post("/admin/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const [admin] = await db
    .select()
    .from(adminsTable)
    .where(eq(adminsTable.email, parsed.data.email.toLowerCase()));
  if (!admin) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }
  const ok = await verifyPassword(parsed.data.password, admin.passwordHash);
  if (!ok) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }
  const token = await createAdminSession(admin.id);
  res.json({
    token,
    user: {
      id: admin.id,
      firstName: admin.name.split(" ")[0] ?? admin.name,
      lastName: admin.name.split(" ").slice(1).join(" "),
      email: admin.email,
      businessName: null,
    },
  });
});

router.use("/admin", (req, res, next) => {
  if (req.path === "/auth/login") {
    next();
    return;
  }
  void requireAdmin(req, res, next);
});

router.get("/admin/me", async (req, res): Promise<void> => {
  const r = req as AuthedAdminRequest;
  res.json({
    admin: {
      id: r.admin.id,
      email: r.admin.email,
      name: r.admin.name,
      createdAt: r.admin.createdAt.toISOString(),
    },
  });
});

router.get("/admin/admins", async (_req, res): Promise<void> => {
  const rows = await db.select().from(adminsTable).orderBy(desc(adminsTable.createdAt));
  res.json(
    rows.map((a) => ({
      id: a.id,
      email: a.email,
      name: a.name,
      createdAt: a.createdAt.toISOString(),
    })),
  );
});

router.post("/admin/admins", async (req, res): Promise<void> => {
  const parsed = CreateAdminBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const passwordHash = await hashPassword(parsed.data.password);
  const [created] = await db
    .insert(adminsTable)
    .values({
      email: parsed.data.email.toLowerCase(),
      name: parsed.data.name,
      passwordHash,
    })
    .returning();
  res.status(201).json({
    id: created!.id,
    email: created!.email,
    name: created!.name,
    createdAt: created!.createdAt.toISOString(),
  });
});

router.delete("/admin/admins/:id", async (req, res): Promise<void> => {
  const params = DeleteAdminParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  await db.delete(adminsTable).where(eq(adminsTable.id, params.data.id));
  res.sendStatus(204);
});

router.get("/admin/users", async (_req, res): Promise<void> => {
  const users = await db.select().from(usersTable).orderBy(desc(usersTable.createdAt));
  const stats = await db
    .select({
      userId: generationsTable.userId,
      count: sql<number>`count(*)::int`,
      last: sql<Date>`max(${generationsTable.createdAt})`,
    })
    .from(generationsTable)
    .groupBy(generationsTable.userId);
  const byUser = new Map<number, { count: number; last: Date | null }>();
  for (const s of stats) byUser.set(s.userId, { count: s.count, last: s.last });
  res.json(
    users.map((u) => {
      const s = byUser.get(u.id);
      return {
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        phone: u.phone,
        businessName: u.businessName,
        about: u.about,
        createdAt: u.createdAt.toISOString(),
        trialStartedAt: u.trialStartedAt.toISOString(),
        hasSubscription: u.hasSubscription,
        generationCount: s?.count ?? 0,
        lastGenerationAt: s?.last ? new Date(s.last).toISOString() : null,
      };
    }),
  );
});

router.get("/admin/usage", async (_req, res): Promise<void> => {
  const [{ totalUsers }] = await db
    .select({ totalUsers: sql<number>`count(*)::int` })
    .from(usersTable);
  const [{ totalGenerations }] = await db
    .select({ totalGenerations: sql<number>`count(*)::int` })
    .from(generationsTable);
  const [{ subscribedUsers }] = await db
    .select({ subscribedUsers: sql<number>`count(*)::int` })
    .from(usersTable)
    .where(eq(usersTable.hasSubscription, true));
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const [{ activeTrialUsers }] = await db
    .select({ activeTrialUsers: sql<number>`count(*)::int` })
    .from(usersTable)
    .where(
      and(
        eq(usersTable.hasSubscription, false),
        gte(usersTable.trialStartedAt, sevenDaysAgo),
      ),
    );

  const last7 = await db
    .select({
      date: sql<string>`to_char(${generationsTable.createdAt}::date, 'YYYY-MM-DD')`,
      count: sql<number>`count(*)::int`,
    })
    .from(generationsTable)
    .where(gte(generationsTable.createdAt, sevenDaysAgo))
    .groupBy(sql`${generationsTable.createdAt}::date`)
    .orderBy(sql`${generationsTable.createdAt}::date`);

  const allGens = await db.select().from(generationsTable);
  const platformCounts = new Map<string, number>();
  const modeCounts = new Map<string, number>();
  for (const g of allGens) {
    const platform =
      ((g.inputs as Record<string, unknown>)?.["platform"] as string | undefined) ?? "unspecified";
    platformCounts.set(platform, (platformCounts.get(platform) ?? 0) + 1);
    modeCounts.set(g.mode, (modeCounts.get(g.mode) ?? 0) + 1);
  }
  const topPlatforms = Array.from(platformCounts.entries())
    .map(([platform, count]) => ({ platform, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
  const modeBreakdown = Array.from(modeCounts.entries()).map(([mode, count]) => ({
    mode,
    count,
  }));

  res.json({
    totalUsers: totalUsers ?? 0,
    totalGenerations: totalGenerations ?? 0,
    activeTrialUsers: activeTrialUsers ?? 0,
    subscribedUsers: subscribedUsers ?? 0,
    generationsLast7Days: last7,
    topPlatforms,
    modeBreakdown,
  });
});

router.get("/admin/prompts", async (_req, res): Promise<void> => {
  const all = await db.select().from(promptsTable).orderBy(desc(promptsTable.version));
  const seen = new Set<string>();
  const list: Array<{
    id: number;
    mode: string;
    version: number;
    systemPrompt: string;
    updatedAt: string;
  }> = [];
  for (const p of all) {
    if (!p.isActive) continue;
    if (seen.has(p.mode)) continue;
    seen.add(p.mode);
    list.push({
      id: p.id,
      mode: p.mode,
      version: p.version,
      systemPrompt: p.systemPrompt,
      updatedAt: p.createdAt.toISOString(),
    });
  }
  for (const mode of Object.keys(DEFAULT_PROMPTS)) {
    if (!seen.has(mode)) {
      list.push({
        id: -1,
        mode,
        version: 0,
        systemPrompt: DEFAULT_PROMPTS[mode]!,
        updatedAt: new Date(0).toISOString(),
      });
    }
  }
  res.json(list);
});

router.put("/admin/prompts/:mode", async (req, res): Promise<void> => {
  const params = UpdatePromptParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdatePromptBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const created = await saveNewPromptVersion(params.data.mode, body.data.systemPrompt);
  res.json({
    id: created.id,
    mode: created.mode,
    version: created.version,
    systemPrompt: created.systemPrompt,
    updatedAt: created.updatedAt.toISOString(),
  });
});

router.post("/admin/prompts/:mode/test", async (req, res): Promise<void> => {
  const params = TestPromptParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = TestPromptBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  try {
    const output = await generate(params.data.mode, body.data.inputs, body.data.variations);
    res.json({ output });
  } catch (err) {
    req.log.error({ err }, "test prompt failed");
    res.status(500).json({ error: "Test generation failed" });
  }
});

router.get("/admin/settings", async (_req, res): Promise<void> => {
  const s = await getSettings();
  res.json(s);
});

router.put("/admin/settings", async (req, res): Promise<void> => {
  const body = UpdateSettingsBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const merged = { ...DEFAULT_SETTINGS, ...body.data };
  const saved = await saveSettings(merged);
  res.json(saved);
});

router.get("/admin/landing", async (_req, res): Promise<void> => {
  const l = await getLanding();
  res.json(l);
});

router.put("/admin/landing", async (req, res): Promise<void> => {
  const body = UpdateLandingBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const saved = await saveLanding(body.data);
  res.json(saved);
});

router.get("/admin/kb", async (_req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(knowledgeBaseTable)
    .orderBy(desc(knowledgeBaseTable.createdAt));
  res.json(
    rows.map((k) => ({
      id: k.id,
      type: k.type,
      title: k.title,
      body: k.body,
      tags: (k.tags as string[]) ?? [],
      createdAt: k.createdAt.toISOString(),
    })),
  );
});

router.post("/admin/kb", async (req, res): Promise<void> => {
  const body = CreateKbBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const [created] = await db
    .insert(knowledgeBaseTable)
    .values({
      type: body.data.type,
      title: body.data.title,
      body: body.data.body,
      tags: body.data.tags,
    })
    .returning();
  res.status(201).json({
    id: created!.id,
    type: created!.type,
    title: created!.title,
    body: created!.body,
    tags: (created!.tags as string[]) ?? [],
    createdAt: created!.createdAt.toISOString(),
  });
});

router.patch("/admin/kb/:id", async (req, res): Promise<void> => {
  const params = UpdateKbParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateKbBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const update: Record<string, unknown> = {};
  if (body.data.type != null) update["type"] = body.data.type;
  if (body.data.title != null) update["title"] = body.data.title;
  if (body.data.body != null) update["body"] = body.data.body;
  if (body.data.tags != null) update["tags"] = body.data.tags;
  const [row] = await db
    .update(knowledgeBaseTable)
    .set(update)
    .where(eq(knowledgeBaseTable.id, params.data.id))
    .returning();
  if (!row) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json({
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    tags: (row.tags as string[]) ?? [],
    createdAt: row.createdAt.toISOString(),
  });
});

router.delete("/admin/kb/:id", async (req, res): Promise<void> => {
  const params = DeleteKbParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  await db.delete(knowledgeBaseTable).where(eq(knowledgeBaseTable.id, params.data.id));
  res.sendStatus(204);
});

export default router;
