import { Router, type IRouter, type RequestHandler } from "express";
import multer from "multer";
import { and, desc, eq, gte, ne, sql } from "drizzle-orm";
import {
  db,
  adminsTable,
  usersTable,
  generationsTable,
  promptsTable,
  knowledgeBaseTable,
  kbChunksTable,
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
  ChangeAdminPasswordBody,
  ResetAdminPasswordBody,
  ResetAdminPasswordParams,
  UpdateFormSchemasBody,
} from "@workspace/api-zod";
import {
  createAdminSession,
  hashPassword,
  requireAdmin,
  verifyPassword,
} from "../lib/auth";
import {
  getLanding,
  getSettings,
  saveLanding,
  saveSettings,
  getFormSchemas,
  saveFormSchemas,
  DEFAULT_SETTINGS,
} from "../lib/settings";
import {
  DEFAULT_PROMPTS,
  saveNewPromptVersion,
} from "../lib/prompts";
import { generate } from "../lib/generate";
import { reindexEntry, reindexAll, parseFileBuffer } from "../lib/kb";
import { adminAuth } from "../lib/sso";

const router: IRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

router.post("/admin/auth/sso/marketplace", async (req, res): Promise<void> => {
  const admin = await adminAuth.resolveMarketplaceSession(req);
  if (!admin) {
    res.status(401).json({ error: "No active marketplace admin session" });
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

router.post("/admin/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const admin = await adminAuth.verifyAdminCredentials(
    parsed.data.email,
    parsed.data.password,
  );
  if (!admin) {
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

const PUBLIC_ADMIN_PATHS = new Set(["/auth/login", "/auth/sso/marketplace"]);
router.use("/admin", (req, res, next) => {
  if (PUBLIC_ADMIN_PATHS.has(req.path)) {
    next();
    return;
  }
  void requireAdmin(req, res, next);
});

router.get("/admin/me", async (req, res): Promise<void> => {
  const admin = req.admin!;
  res.json({
    admin: {
      id: admin.id,
      email: admin.email,
      name: admin.name,
      createdAt: admin.createdAt.toISOString(),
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
  if (parsed.data.password.length < 8) {
    res.status(400).json({ error: "Password must be at least 8 characters" });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const [existing] = await db.select({ id: adminsTable.id }).from(adminsTable).where(eq(adminsTable.email, email));
  if (existing) {
    res.status(409).json({ error: "An admin with that email already exists" });
    return;
  }
  const passwordHash = await hashPassword(parsed.data.password);
  const [created] = await db
    .insert(adminsTable)
    .values({
      email,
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
  if (params.data.id === req.admin!.id) {
    res.status(400).json({ error: "You cannot remove your own account" });
    return;
  }
  const [{ remaining }] = await db
    .select({ remaining: sql<number>`count(*)::int` })
    .from(adminsTable)
    .where(ne(adminsTable.id, params.data.id));
  if ((remaining ?? 0) === 0) {
    res.status(400).json({ error: "Cannot remove the last admin" });
    return;
  }
  await db.delete(adminsTable).where(eq(adminsTable.id, params.data.id));
  res.sendStatus(204);
});

router.post("/admin/admins/me/password", async (req, res): Promise<void> => {
  const parsed = ChangeAdminPasswordBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  if (parsed.data.newPassword.length < 8) {
    res.status(400).json({ error: "New password must be at least 8 characters" });
    return;
  }
  const ok = await verifyPassword(parsed.data.currentPassword, req.admin!.passwordHash);
  if (!ok) {
    res.status(401).json({ error: "Current password is incorrect" });
    return;
  }
  const passwordHash = await hashPassword(parsed.data.newPassword);
  await db
    .update(adminsTable)
    .set({ passwordHash })
    .where(eq(adminsTable.id, req.admin!.id));
  res.sendStatus(204);
});

router.post("/admin/admins/:id/password", async (req, res): Promise<void> => {
  const params = ResetAdminPasswordParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = ResetAdminPasswordBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  if (body.data.newPassword.length < 8) {
    res.status(400).json({ error: "New password must be at least 8 characters" });
    return;
  }
  if (params.data.id === req.admin!.id) {
    res
      .status(403)
      .json({ error: "Use the change-password endpoint to update your own password." });
    return;
  }
  const passwordHash = await hashPassword(body.data.newPassword);
  const [updated] = await db
    .update(adminsTable)
    .set({ passwordHash })
    .where(eq(adminsTable.id, params.data.id))
    .returning();
  if (!updated) {
    res.status(404).json({ error: "Admin not found" });
    return;
  }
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
  const topicCounts = new Map<string, number>();
  for (const g of allGens) {
    const platform =
      ((g.inputs as Record<string, unknown>)?.["platform"] as string | undefined) ?? "unspecified";
    platformCounts.set(platform, (platformCounts.get(platform) ?? 0) + 1);
    modeCounts.set(g.mode, (modeCounts.get(g.mode) ?? 0) + 1);
    const topicRaw = ((g.inputs as Record<string, unknown>)?.["topic"] as string | undefined) ?? "";
    const topic = topicRaw.trim().toLowerCase().slice(0, 80);
    if (topic) topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
  }
  const topPlatforms = Array.from(platformCounts.entries())
    .map(([platform, count]) => ({ platform, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
  const modeBreakdown = Array.from(modeCounts.entries()).map(([mode, count]) => ({
    mode,
    count,
  }));
  const topTopics = Array.from(topicCounts.entries())
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const totalU = totalUsers ?? 0;
  const subbed = subscribedUsers ?? 0;
  const conversionRate = totalU > 0 ? Math.round((subbed / totalU) * 1000) / 10 : 0;

  res.json({
    totalUsers: totalU,
    totalGenerations: totalGenerations ?? 0,
    activeTrialUsers: activeTrialUsers ?? 0,
    subscribedUsers: subbed,
    conversionRate,
    generationsLast7Days: last7,
    topPlatforms,
    modeBreakdown,
    topTopics,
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
    const result = await generate(params.data.mode, body.data.inputs, body.data.variations);
    res.json({ output: result.output, debug: result.debug });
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

router.get("/admin/forms", async (_req, res): Promise<void> => {
  const forms = await getFormSchemas();
  res.json(forms);
});

router.put("/admin/forms", async (req, res): Promise<void> => {
  const body = UpdateFormSchemasBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const saved = await saveFormSchemas(body.data);
  res.json(saved);
});

function normalizeTags(tags: readonly string[] | null | undefined): string[] {
  if (!tags) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const t = String(raw ?? "").trim().toLowerCase();
    if (!t) continue;
    if (seen.has(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

function serializeKb(k: typeof knowledgeBaseTable.$inferSelect): {
  id: number;
  type: string;
  title: string;
  body: string;
  tags: string[];
  source: string | null;
  sourceFilename: string | null;
  createdAt: string;
} {
  return {
    id: k.id,
    type: k.type,
    title: k.title,
    body: k.body,
    tags: ((k.tags as unknown) as string[]) ?? [],
    source: k.source ?? null,
    sourceFilename: k.sourceFilename ?? null,
    createdAt: k.createdAt.toISOString(),
  };
}

router.get("/admin/kb", async (_req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(knowledgeBaseTable)
    .orderBy(desc(knowledgeBaseTable.createdAt));
  res.json(rows.map(serializeKb));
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
      tags: normalizeTags(body.data.tags),
      source: "paste",
    })
    .returning();
  await reindexEntry(created!.id);
  res.status(201).json(serializeKb(created!));
});

router.post(
  "/admin/kb/upload",
  upload.array("files", 25) as RequestHandler,
  async (req, res): Promise<void> => {
    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    const single = req.file as Express.Multer.File | undefined;
    const all = files.length > 0 ? files : single ? [single] : [];
    if (all.length === 0) {
      res.status(400).json({ error: "Missing file(s)" });
      return;
    }
    const type = (req.body?.type as string | undefined) ?? "doc";
    const tagsRaw = (req.body?.tags as string | undefined) ?? "";
    const tags = normalizeTags(tagsRaw.split(","));

    const results: Array<ReturnType<typeof serializeKb>> = [];
    const failures: Array<{ filename: string; error: string }> = [];

    for (const file of all) {
      try {
        const extracted = await parseFileBuffer(file.originalname, file.buffer);
        if (!extracted.trim()) {
          failures.push({ filename: file.originalname, error: "File contained no extractable text" });
          continue;
        }
        const [created] = await db
          .insert(knowledgeBaseTable)
          .values({
            type,
            title: file.originalname,
            body: extracted,
            tags,
            source: "upload",
            sourceFilename: file.originalname,
          })
          .returning();
        await reindexEntry(created!.id);
        results.push(serializeKb(created!));
      } catch (err) {
        req.log.error({ err, filename: file.originalname }, "file parse failed");
        failures.push({ filename: file.originalname, error: (err as Error).message });
      }
    }

    if (results.length === 0) {
      res.status(400).json({ error: "All uploads failed", failures });
      return;
    }
    res.status(201).json({ uploaded: results, failures });
  },
);

router.post("/admin/kb/reindex", async (_req, res): Promise<void> => {
  const chunks = await reindexAll();
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(knowledgeBaseTable);
  res.json({ entries: count ?? 0, chunks });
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
  if (body.data.tags != null) update["tags"] = normalizeTags(body.data.tags);
  const [row] = await db
    .update(knowledgeBaseTable)
    .set(update)
    .where(eq(knowledgeBaseTable.id, params.data.id))
    .returning();
  if (!row) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  if (body.data.body != null || body.data.title != null) {
    await reindexEntry(row.id);
  }
  res.json(serializeKb(row));
});

router.delete("/admin/kb/:id", async (req, res): Promise<void> => {
  const params = DeleteKbParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  await db.delete(kbChunksTable).where(eq(kbChunksTable.entryId, params.data.id));
  await db.delete(knowledgeBaseTable).where(eq(knowledgeBaseTable.id, params.data.id));
  res.sendStatus(204);
});

export default router;
