import { Router, type IRouter, type RequestHandler } from "express";
import multer from "multer";
import { and, desc, eq, gte, lt, ne, sql, type SQL } from "drizzle-orm";
import { type AnyPgColumn } from "drizzle-orm/pg-core";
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
import { resolveToneLabel } from "../lib/contentProfile";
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

type Granularity = "hour" | "day" | "week" | "month";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

function parseQueryDate(v: unknown): Date | null {
  if (typeof v !== "string" || !v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function pickGranularity(spanMs: number): Granularity {
  if (spanMs <= 2 * DAY_MS) return "hour";
  if (spanMs <= 31 * DAY_MS) return "day";
  if (spanMs <= 180 * DAY_MS) return "week";
  return "month";
}

// All bucketing happens in the admin's local wall-clock space. The client sends
// the UTC instants for the selected range plus its timezone offset (minutes, per
// Date.getTimezoneOffset(), where UTC = local + offset). We shift instants by the
// offset so that day/hour/month boundaries align to the local calendar the admin
// actually sees, then shift back to real UTC instants for querying.
function truncateBucket(realMs: number, g: Granularity, offMs: number): number {
  const loc = new Date(realMs - offMs);
  const y = loc.getUTCFullYear();
  const mo = loc.getUTCMonth();
  const day = loc.getUTCDate();
  if (g === "hour") return Date.UTC(y, mo, day, loc.getUTCHours()) + offMs;
  if (g === "month") return Date.UTC(y, mo, 1) + offMs;
  // day and week both align to local midnight (weeks step in 7-day increments).
  return Date.UTC(y, mo, day) + offMs;
}

function nextBucket(startMs: number, g: Granularity, offMs: number): number {
  if (g === "hour") return startMs + HOUR_MS;
  if (g === "day") return startMs + DAY_MS;
  if (g === "week") return startMs + 7 * DAY_MS;
  const loc = new Date(startMs - offMs);
  return Date.UTC(loc.getUTCFullYear(), loc.getUTCMonth() + 1, 1) + offMs;
}

function bucketLabel(startMs: number, g: Granularity, offMs: number): string {
  const loc = new Date(startMs - offMs);
  if (g === "hour") return `${String(loc.getUTCHours()).padStart(2, "0")}:00`;
  if (g === "month") return `${MONTHS[loc.getUTCMonth()]} ${loc.getUTCFullYear()}`;
  return `${MONTHS[loc.getUTCMonth()]} ${loc.getUTCDate()}`;
}

router.get("/admin/usage", async (req, res): Promise<void> => {
  const countUsers = async (where?: SQL): Promise<number> => {
    const base = db.select({ c: sql<number>`count(*)::int` }).from(usersTable);
    const [row] = where ? await base.where(where) : await base;
    return row?.c ?? 0;
  };
  const countGens = async (where?: SQL): Promise<number> => {
    const base = db.select({ c: sql<number>`count(*)::int` }).from(generationsTable);
    const [row] = where ? await base.where(where) : await base;
    return row?.c ?? 0;
  };

  // All-time cumulative figures, independent of the selected period.
  const totalU = await countUsers();
  const subbed = await countUsers(eq(usersTable.hasSubscription, true));
  const conversionRate = totalU > 0 ? Math.round((subbed / totalU) * 1000) / 10 : 0;

  // Resolve the selected period. Both start and end must be present and valid;
  // otherwise we serve the all-time ("Maximum") view with no comparison.
  let start = parseQueryDate(req.query.start);
  let end = parseQueryDate(req.query.end);
  if (!start || !end || end <= start) {
    start = null;
    end = null;
  }

  // Client timezone offset (minutes, per Date.getTimezoneOffset()) so buckets and
  // labels align to the admin's local calendar. Defaults to UTC when absent.
  const tzRaw = Number(req.query.tzOffset);
  const offMs = Number.isFinite(tzRaw) ? tzRaw * 60_000 : 0;

  const now = new Date();
  let winStart: Date;
  let winEnd: Date;
  let hasComparison = false;
  let prevStart: Date | null = null;
  let prevEnd: Date | null = null;

  if (start && end) {
    winStart = start;
    winEnd = end;
    const durationMs = end.getTime() - start.getTime();
    prevEnd = new Date(start.getTime());
    prevStart = new Date(start.getTime() - durationMs);
    hasComparison = true;
  } else {
    const [{ minAt }] = await db
      .select({ minAt: sql<Date | null>`min(${generationsTable.createdAt})` })
      .from(generationsTable);
    winStart = minAt ? new Date(minAt) : now;
    winEnd = new Date(now.getTime() + 1000);
  }

  // In-range generations drive the period count, time-series, and breakdowns.
  const inRangeGens = await db
    .select({
      createdAt: generationsTable.createdAt,
      mode: generationsTable.mode,
      inputs: generationsTable.inputs,
    })
    .from(generationsTable)
    .where(and(gte(generationsTable.createdAt, winStart), lt(generationsTable.createdAt, winEnd)));

  // Build a continuous time-series (including empty buckets).
  const granularity = pickGranularity(winEnd.getTime() - winStart.getTime());
  const bucketStarts: number[] = [];
  let cursor = truncateBucket(winStart.getTime(), granularity, offMs);
  const winEndMs = winEnd.getTime();
  while (cursor < winEndMs && bucketStarts.length < 5000) {
    bucketStarts.push(cursor);
    cursor = nextBucket(cursor, granularity, offMs);
  }
  if (bucketStarts.length === 0) bucketStarts.push(truncateBucket(winStart.getTime(), granularity, offMs));
  const bucketCounts = new Array<number>(bucketStarts.length).fill(0);
  const firstBucket = bucketStarts[0]!;
  const stepMs = granularity === "hour" ? HOUR_MS : granularity === "day" ? DAY_MS : 7 * DAY_MS;

  const platformCounts = new Map<string, number>();
  const modeCounts = new Map<string, number>();
  const topicCounts = new Map<string, number>();
  for (const g of inRangeGens) {
    const t = new Date(g.createdAt).getTime();
    let idx: number;
    if (granularity === "month") {
      idx = 0;
      for (let i = bucketStarts.length - 1; i >= 0; i--) {
        if (bucketStarts[i]! <= t) {
          idx = i;
          break;
        }
      }
    } else {
      idx = Math.floor((t - firstBucket) / stepMs);
    }
    if (idx >= 0 && idx < bucketCounts.length) bucketCounts[idx]!++;

    const platform =
      ((g.inputs as Record<string, unknown>)?.["platform"] as string | undefined) ?? "unspecified";
    platformCounts.set(platform, (platformCounts.get(platform) ?? 0) + 1);
    modeCounts.set(g.mode, (modeCounts.get(g.mode) ?? 0) + 1);
    const topicRaw = ((g.inputs as Record<string, unknown>)?.["topic"] as string | undefined) ?? "";
    const topic = topicRaw.trim().toLowerCase().slice(0, 80);
    if (topic) topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
  }

  const series = bucketStarts.map((b, i) => ({
    label: bucketLabel(b, granularity, offMs),
    count: bucketCounts[i]!,
  }));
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

  // Period metrics paired with the immediately preceding equal-length window.
  let metrics;
  if (start && end && prevStart && prevEnd) {
    const s = start;
    const e = end;
    const ps = prevStart;
    const pe = prevEnd;
    const inCur = (col: AnyPgColumn) => and(gte(col, s), lt(col, e));
    const inPrev = (col: AnyPgColumn) => and(gte(col, ps), lt(col, pe));
    metrics = {
      newUsers: {
        current: await countUsers(inCur(usersTable.createdAt)),
        previous: await countUsers(inPrev(usersTable.createdAt)),
      },
      generations: {
        current: inRangeGens.length,
        previous: await countGens(inPrev(generationsTable.createdAt)),
      },
      trialsStarted: {
        current: await countUsers(inCur(usersTable.trialStartedAt)),
        previous: await countUsers(inPrev(usersTable.trialStartedAt)),
      },
      newSubscriptions: {
        current: await countUsers(
          and(eq(usersTable.hasSubscription, true), inCur(usersTable.createdAt)),
        ),
        previous: await countUsers(
          and(eq(usersTable.hasSubscription, true), inPrev(usersTable.createdAt)),
        ),
      },
    };
  } else {
    metrics = {
      newUsers: { current: totalU, previous: 0 },
      generations: { current: inRangeGens.length, previous: 0 },
      trialsStarted: { current: totalU, previous: 0 },
      newSubscriptions: { current: subbed, previous: 0 },
    };
  }

  res.json({
    totalUsers: totalU,
    subscribedUsers: subbed,
    conversionRate,
    hasComparison,
    seriesGranularity: granularity,
    metrics,
    series,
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
    const result = await generate(
      params.data.mode,
      body.data.inputs,
      body.data.variations,
      "",
      resolveToneLabel(null, body.data.inputs.toneOverride),
    );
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
