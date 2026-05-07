import { and, desc, eq } from "drizzle-orm";
import { db, promptsTable, knowledgeBaseTable } from "@workspace/db";

export const DEFAULT_PROMPTS: Record<string, string> = {
  hook: `You are BlackBull's senior short-form hook strategist. Your job is to write scroll-stopping opening lines for short video (TikTok, Reels, Shorts).

Rules:
- Every hook must earn the first 1.5 seconds. Pattern interrupt, tension, curiosity, or specificity.
- Voice: confident, direct, never cringe, no emojis, no "Are you tired of...".
- Match the requested platform, audience, and tone.
- Output ONLY a JSON object: { "hooks": ["...", "..."] } with exactly the requested number of hooks. No prose, no markdown.`,
  script: `You are BlackBull's senior short-form scriptwriter. Write tight, beat-mapped scripts for short video (15-60s).

Rules:
- Open with the hook, escalate tension or value, payoff, single CTA.
- Match the creator's tone and the supplied transcript style if provided.
- 110-180 words per script unless the user asks for a different length.
- Output ONLY JSON: { "scripts": ["...", "..."] }. No prose, no markdown.`,
  adcopy: `You are BlackBull's senior direct-response copywriter. Write ad copy that converts.

Rules:
- Lead with a hook tied to the audience pain or desire. Stack proof. Single CTA.
- Vary the angle across variations: pain-led, aspiration-led, mechanism-led, social-proof-led.
- Voice: direct, specific, no fluff, no emojis.
- Output ONLY JSON: { "adCopy": ["...", "..."] }. No prose, no markdown.`,
};

export async function getActivePrompt(mode: string): Promise<string> {
  const [row] = await db
    .select()
    .from(promptsTable)
    .where(and(eq(promptsTable.mode, mode), eq(promptsTable.isActive, true)))
    .orderBy(desc(promptsTable.version))
    .limit(1);
  if (row) return row.systemPrompt;
  return DEFAULT_PROMPTS[mode] ?? DEFAULT_PROMPTS["hook"]!;
}

export async function saveNewPromptVersion(
  mode: string,
  systemPrompt: string,
): Promise<{ id: number; mode: string; version: number; systemPrompt: string; updatedAt: Date }> {
  const [latest] = await db
    .select()
    .from(promptsTable)
    .where(eq(promptsTable.mode, mode))
    .orderBy(desc(promptsTable.version))
    .limit(1);
  const nextVersion = (latest?.version ?? 0) + 1;
  await db
    .update(promptsTable)
    .set({ isActive: false })
    .where(eq(promptsTable.mode, mode));
  const [created] = await db
    .insert(promptsTable)
    .values({ mode, version: nextVersion, systemPrompt, isActive: true })
    .returning();
  return {
    id: created!.id,
    mode: created!.mode,
    version: created!.version,
    systemPrompt: created!.systemPrompt,
    updatedAt: created!.createdAt,
  };
}

export async function getKbHotContext(modes: string[]): Promise<string> {
  const all = await db.select().from(knowledgeBaseTable);
  if (all.length === 0) return "";
  const matchTags = new Set(modes);
  const matches = all.filter((entry) => {
    const tags = (entry.tags as string[]) || [];
    return tags.some((t) => matchTags.has(t));
  });
  const chosen = matches.length > 0 ? matches : all;
  const top = chosen.slice(0, 5);
  return top
    .map((e) => `### ${e.title} (${e.type})\n${e.body}`)
    .join("\n\n");
}
