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
import { requireUser } from "../lib/auth";
import { computeQuota } from "../lib/quota";
import { generate } from "../lib/generate";
import { getSettings } from "../lib/settings";

const router: IRouter = Router();

router.use("/generations", requireUser);
router.use("/generations/:id", requireUser);

router.get("/generations/quota", async (req, res): Promise<void> => {
  const quota = await computeQuota(req.user!);
  res.json(quota);
});

router.get("/generations", async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(generationsTable)
    .where(eq(generationsTable.userId, req.user!.id))
    .orderBy(desc(generationsTable.createdAt));
  res.json(rows);
});

router.post("/generations", async (req, res): Promise<void> => {
  const parsed = CreateGenerationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }
  const quota = await computeQuota(req.user!);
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
    const result = await generate(parsed.data.mode, parsed.data.inputs, variations);
    output = result.output;
  } catch (err) {
    req.log.error({ err }, "generation failed");
    res.status(500).json({ error: "Generation failed. Please try again." });
    return;
  }
  const [row] = await db
    .insert(generationsTable)
    .values({
      userId: req.user!.id,
      mode: parsed.data.mode,
      variations,
      inputs: parsed.data.inputs,
      output,
    })
    .returning();
  res.status(201).json(row);
});

router.get("/generations/:id", async (req, res): Promise<void> => {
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
        eq(generationsTable.userId, req.user!.id),
      ),
    );
  if (!row) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json(row);
});

router.delete("/generations/:id", async (req, res): Promise<void> => {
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
        eq(generationsTable.userId, req.user!.id),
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
        eq(generationsTable.userId, req.user!.id),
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
