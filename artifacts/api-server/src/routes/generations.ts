import { Router, type IRouter } from "express";
import { and, desc, eq } from "drizzle-orm";
import { db, generationsTable } from "@workspace/db";
import {
  CreateGenerationBody,
  UpdateGenerationVariationsBody,
  GetGenerationParams,
  DeleteGenerationParams,
  UpdateGenerationVariationsParams,
  RefineGenerationVariationParams,
  RefineGenerationVariationBody,
  ClarifyGenerationBody,
} from "@workspace/api-zod";
import { requireUser } from "../lib/auth";
import { computeQuota } from "../lib/quota";
import { generate, refineOne, clarifyBrief, type GenerationInputs, type GenerationOutput } from "../lib/generate";
import { getSettings } from "../lib/settings";
import { profileContextText, resolveToneLabel } from "../lib/contentProfile";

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

router.post("/generations/clarify", async (req, res): Promise<void> => {
  const parsed = ClarifyGenerationBody.safeParse(req.body);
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
  try {
    const clarifyInputs = parsed.data.inputs as GenerationInputs;
    const questions = await clarifyBrief(
      parsed.data.mode,
      clarifyInputs,
      profileContextText(req.user!),
      resolveToneLabel(req.user!, clarifyInputs.toneOverride),
    );
    res.json({ questions });
  } catch (err) {
    req.log.error({ err }, "clarify failed");
    res.status(500).json({ error: "Could not generate questions. Please try again." });
  }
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
    const result = await generate(
      parsed.data.mode,
      parsed.data.inputs,
      variations,
      profileContextText(req.user!),
      resolveToneLabel(req.user!, (parsed.data.inputs as GenerationInputs).toneOverride),
    );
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

router.post("/generations/:id/refine", async (req, res): Promise<void> => {
  const params = RefineGenerationVariationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const body = RefineGenerationVariationBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
    return;
  }
  const instruction = body.data.instruction.trim();
  if (!instruction) {
    res.status(400).json({ error: "Instruction is required" });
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
  const component = body.data.component;
  const key = component === "hook" ? "hooks" : component === "script" ? "scripts" : "adCopy";
  const currentOutput = (row.output as GenerationOutput) ?? {};
  const arr = Array.isArray(currentOutput[key]) ? [...(currentOutput[key] as string[])] : [];
  const idx = body.data.index;
  if (idx < 0 || idx >= arr.length) {
    res.status(400).json({ error: "Variation index out of range" });
    return;
  }
  const originalText = arr[idx] ?? "";
  let refined: string;
  try {
    const refineInputs = (row.inputs as GenerationInputs) ?? { topic: "" };
    refined = await refineOne(
      component,
      refineInputs,
      originalText,
      instruction,
      profileContextText(req.user!),
      resolveToneLabel(req.user!, refineInputs.toneOverride),
    );
  } catch (err) {
    req.log.error({ err }, "refinement failed");
    res.status(500).json({ error: "Refinement failed. Please try again." });
    return;
  }
  arr[idx] = refined;
  const newOutput: GenerationOutput = { ...currentOutput, [key]: arr };
  // Update the row and insert the quota stub atomically so they cannot diverge.
  const updated = await db.transaction(async (tx) => {
    const [u] = await tx
      .update(generationsTable)
      .set({ output: newOutput })
      .where(
        and(
          eq(generationsTable.id, params.data.id),
          eq(generationsTable.userId, req.user!.id),
        ),
      )
      .returning();
    await tx.insert(generationsTable).values({
      userId: req.user!.id,
      mode: `refine_${component}`,
      variations: 1,
      inputs: { topic: `refine #${row.id}` },
      output: { [key]: [refined] } as GenerationOutput,
    });
    return u;
  });
  res.json(updated);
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
