import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, generationsTable } from "@workspace/db";
import {
  CreateGenerationBody,
  UpdateGenerationVariationsBody,
  GetGenerationParams,
  DeleteGenerationParams,
  UpdateGenerationVariationsParams,
} from "@workspace/api-zod";
import { requireUser, type AuthedUserRequest } from "../lib/auth";
import { computeQuota } from "../lib/quota";
import { generate } from "../lib/generate";
import { getSettings } from "../lib/settings";

const router: IRouter = Router();

router.use("/generations", requireUser);
router.use("/generations/:id", requireUser);

router.get("/generations/quota", async (req, res): Promise<void> => {
  const r = req as AuthedUserRequest;
  const quota = await computeQuota(r.user);
  res.json(quota);
});

router.get("/generations", async (req, res): Promise<void> => {
  const r = req as AuthedUserRequest;
  const rows = await db
    .select()
    .from(generationsTable)
    .where(eq(generationsTable.userId, r.user.id))
    .orderBy(desc(generationsTable.createdAt));
  res.json(rows);
});

router.post("/generations", async (req, res): Promise<void> => {
  const r = req as AuthedUserRequest;
  const parsed = CreateGenerationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const quota = await computeQuota(r.user);
  if (!quota.canGenerate) {
    const settings = await getSettings();
    res.status(402).json({
      error:
        quota.blockReason === "trial_expired"
          ? "Trial expired"
          : "Daily generation limit reached",
      reason: quota.blockReason ?? "no_subscription",
      upgradeUrl: settings.marketplaceUrl,
    });
    return;
  }
  const variations = Math.min(Math.max(1, parsed.data.variations), 5);
  let output;
  try {
    output = await generate(parsed.data.mode, parsed.data.inputs, variations);
  } catch (err) {
    req.log.error({ err }, "generation failed");
    res.status(500).json({ error: "Generation failed. Please try again." });
    return;
  }
  const [row] = await db
    .insert(generationsTable)
    .values({
      userId: r.user.id,
      mode: parsed.data.mode,
      variations,
      inputs: parsed.data.inputs,
      output,
    })
    .returning();
  res.status(201).json(row);
});

router.get("/generations/:id", async (req, res): Promise<void> => {
  const r = req as AuthedUserRequest;
  const params = GetGenerationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const [row] = await db
    .select()
    .from(generationsTable)
    .where(
      and(
        eq(generationsTable.id, params.data.id),
        eq(generationsTable.userId, r.user.id),
      ),
    );
  if (!row) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json(row);
});

router.delete("/generations/:id", async (req, res): Promise<void> => {
  const r = req as AuthedUserRequest;
  const params = DeleteGenerationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const result = await db
    .delete(generationsTable)
    .where(
      and(
        eq(generationsTable.id, params.data.id),
        eq(generationsTable.userId, r.user.id),
      ),
    )
    .returning();
  if (result.length === 0) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.sendStatus(204);
});

router.patch("/generations/:id/variations", async (req, res): Promise<void> => {
  const r = req as AuthedUserRequest;
  const params = UpdateGenerationVariationsParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = UpdateGenerationVariationsBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const [row] = await db
    .update(generationsTable)
    .set({ output: body.data.output })
    .where(
      and(
        eq(generationsTable.id, params.data.id),
        eq(generationsTable.userId, r.user.id),
      ),
    )
    .returning();
  if (!row) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json(row);
});

export default router;
