import { anthropic } from "@workspace/integrations-anthropic-ai";
import { POSITIONING_OPTIONS, FORMAT_OPTIONS, TONE_OPTIONS, DEFAULT_TONE, labelFor } from "@workspace/content-options";
import { getSettings } from "./settings";
import { getActivePrompt } from "./prompts";
import { getKbContextForComponent, type KbContextResult } from "./kb";

export interface GenerationInputs {
  topic: string;
  audience?: string | null;
  platform?: string | null;
  tone?: string | null;
  length?: string | null;
  cta?: string | null;
  service?: string | null;
  format?: string | null;
  positioning?: string | null;
  toneOverride?: string | null;
  emojis?: boolean | null;
  transcript?: string | null;
  extras?: Record<string, string> | null;
  clarifyAnswers?: Array<{ question: string; answer: string }> | null;
}

// Angle instructions for each positioning direction. Every variation must stay
// honest: never invent an offer, discount, deadline, or guarantee that is not in
// the brief. Offer / Urgency only leans on a real offer when one is present.
const POSITIONING_GUIDANCE: Record<string, string> = {
  problem_aware:
    "Lead by naming the specific problem the audience already knows they have, then position the solution against it.",
  pain_agitation:
    "Agitate the pain and the cost of leaving the problem unsolved before pointing to relief.",
  aspiration_desire:
    "Paint the desired outcome or identity the audience wants, and tie it to the solution.",
  contrarian_myth_bust:
    "Open by challenging a common belief or busting a widely held myth in the niche.",
  curiosity_intrigue:
    "Use an open loop or an intriguing, specific detail that demands resolution to keep watching.",
  social_proof:
    "Anchor on proof: concrete results, numbers, testimonials, or popularity. Only use proof points that appear in the brief.",
  offer_urgency:
    "Center a concrete offer with a genuine reason to act now. Only do this if a real offer, deal, or deadline is present in the brief. Never invent an offer, discount, or deadline.",
  story_led:
    "Frame it as a short, specific story or moment that carries the message.",
};

const NEVER_INVENT_OFFER =
  "Never invent an offer, discount, deadline, guarantee, price, or statistic that is not present in the brief.";

// Resolve the tone label to express in the prompt. Prefer an already-resolved
// label (from the route cascade); otherwise normalize a raw tone key/string to
// its display label, falling back to the default tone. This guards any call
// site that does not pre-resolve the cascade.
function normalizeToneLabel(toneLabel: string, inputs: GenerationInputs): string {
  if (toneLabel) return toneLabel;
  const raw = inputs.toneOverride || inputs.tone || "";
  if (raw) return labelFor(TONE_OPTIONS, raw) ?? raw;
  return labelFor(TONE_OPTIONS, DEFAULT_TONE)!;
}

// Ad-copy-only writing-STYLE guidance per format. This shapes structure and
// rhythm, NOT length.
const FORMAT_GUIDANCE: Record<string, string> = {
  image:
    "This ad runs as a single static image, so the copy must stand alone and be punchy, scannable, and self-contained next to one visual.",
  video:
    "This ad runs as a video, so assume motion and a spoken or on-screen hook; the copy can reference what the viewer is seeing.",
  carousel:
    "This ad runs as a multi-card carousel, so structure the copy so it unfolds across sequential cards / swipes with a reason to keep swiping.",
};

// Build the semantic-retrieval query from the brief signals, including the
// resolved tone label so tone-relevant KB entries surface.
function retrievalQueryParts(inputs: GenerationInputs, toneLabel: string): string[] {
  return [
    inputs.topic,
    inputs.service,
    inputs.audience,
    inputs.platform,
    toneLabel,
    inputs.positioning ? (labelFor(POSITIONING_OPTIONS, inputs.positioning) ?? inputs.positioning) : null,
    inputs.cta,
  ].filter((s): s is string => typeof s === "string" && s.length > 0);
}

// Build the taxonomy tags used for tag-based KB sampling (platform / format / niche).
function retrievalTags(inputs: GenerationInputs): string[] {
  const tags: string[] = [];
  if (inputs.platform) tags.push(inputs.platform);
  if (inputs.format) tags.push(inputs.format);
  if (inputs.positioning) tags.push(inputs.positioning);
  if (inputs.length) tags.push(inputs.length);
  if (inputs.audience) tags.push(inputs.audience);
  if (inputs.extras) {
    for (const v of Object.values(inputs.extras)) {
      if (typeof v === "string" && v) tags.push(v);
    }
  }
  return tags;
}

export interface ClarifyQuestion {
  id: string;
  question: string;
  type: "choice" | "choice_other" | "text";
  options?: string[];
}

export interface GenerationOutput {
  hooks?: string[];
  scripts?: string[];
  adCopy?: string[];
}

export const MODE_COMPONENTS: Record<string, Array<"hook" | "script" | "adcopy">> = {
  hook: ["hook"],
  script: ["script"],
  adcopy: ["adcopy"],
  hook_script: ["hook", "script"],
  hook_script_adcopy: ["hook", "script", "adcopy"],
};

function tempForComponent(
  c: "hook" | "script" | "adcopy",
  s: Awaited<ReturnType<typeof getSettings>>,
): number {
  if (c === "hook") return s.temperatureHook;
  if (c === "script") return s.temperatureScript;
  return s.temperatureAdcopy;
}

function modelForComponent(
  c: "hook" | "script" | "adcopy",
  s: Awaited<ReturnType<typeof getSettings>>,
): string {
  if (c === "hook") return s.modelHook || s.model;
  if (c === "script") return s.modelScript || s.model;
  return s.modelAdcopy || s.model;
}

function frameworkForComponent(
  c: "hook" | "script" | "adcopy",
  s: Awaited<ReturnType<typeof getSettings>>,
): string {
  if (c === "hook") return s.frameworkHook;
  if (c === "script") return s.frameworkScript;
  return s.frameworkAdcopy;
}

function componentStyleGuide(
  c: "hook" | "script" | "adcopy",
  s: Awaited<ReturnType<typeof getSettings>>,
): string {
  if (c === "hook") return s.styleGuideHook ?? "";
  if (c === "script") return s.styleGuideScript ?? "";
  return s.styleGuideAdcopy ?? "";
}

function hotContext(
  c: "hook" | "script" | "adcopy",
  s: Awaited<ReturnType<typeof getSettings>>,
): string {
  const lines: string[] = [];
  if (s.styleGuide?.trim()) {
    lines.push("## BlackBull master style guide (always applies)");
    lines.push(s.styleGuide.trim());
    lines.push("");
  }
  const cg = componentStyleGuide(c, s);
  if (cg.trim()) {
    const label = c === "hook" ? "hooks" : c === "script" ? "scripts" : "ad copy";
    lines.push(`## Style guide for ${label} (only applies to this component)`);
    lines.push(cg.trim());
    lines.push("");
  }
  if (s.voiceRules?.trim()) {
    lines.push("## Voice rules (always applies)");
    lines.push(s.voiceRules.trim());
    lines.push("");
  }
  const fw = frameworkForComponent(c, s);
  if (fw?.trim()) {
    lines.push(`## Framework for ${c}`);
    lines.push(fw.trim());
    lines.push("");
  }
  return lines.join("\n");
}

function userPromptForComponent(
  c: "hook" | "script" | "adcopy",
  inputs: GenerationInputs,
  variations: number,
  kb: string,
  hot: string,
  profile: string,
  toneLabel: string,
): string {
  const lines: string[] = [];
  if (hot) {
    lines.push(hot);
  }
  if (profile) {
    lines.push(profile);
  }
  if (kb) {
    lines.push("## BlackBull Knowledge Base (use these as reference, do not quote verbatim)");
    lines.push(kb);
    lines.push("");
  }
  lines.push("## Brief");
  lines.push(`- Topic: ${inputs.topic}`);
  if (inputs.service) lines.push(`- Service / offer this content is about: ${inputs.service}`);
  if (inputs.audience) lines.push(`- Audience: ${inputs.audience}`);
  if (inputs.platform) lines.push(`- Platform: ${inputs.platform}`);
  lines.push(`- Tone of voice to write in: ${toneLabel}`);
  if (inputs.length) lines.push(`- Desired length: ${inputs.length}`);
  if (inputs.cta) lines.push(`- CTA: ${inputs.cta}`);
  if (inputs.extras) {
    for (const [k, v] of Object.entries(inputs.extras)) {
      if (v) lines.push(`- ${k}: ${v}`);
    }
  }

  const positioningKey = inputs.positioning?.trim();
  const positioningGuidance = positioningKey ? POSITIONING_GUIDANCE[positioningKey] : undefined;
  lines.push("");
  lines.push("## Angle / positioning");
  if (positioningGuidance) {
    const label = labelFor(POSITIONING_OPTIONS, positioningKey) ?? positioningKey;
    lines.push(`- Use the "${label}" angle: ${positioningGuidance}`);
  } else {
    lines.push("- No specific angle was chosen. Pick the angle that best fits this brief and audience.");
  }
  lines.push(`- ${NEVER_INVENT_OFFER}`);

  if (c === "adcopy") {
    const formatKey = inputs.format?.trim();
    const formatGuidance = formatKey ? FORMAT_GUIDANCE[formatKey] : undefined;
    if (formatGuidance) {
      const label = labelFor(FORMAT_OPTIONS, formatKey) ?? formatKey;
      lines.push("");
      lines.push("## Ad format (affects writing style only, not length)");
      lines.push(`- ${label}: ${formatGuidance}`);
    }
  }

  if (inputs.transcript) {
    lines.push("");
    lines.push("## Creator transcript / voice sample");
    lines.push(inputs.transcript);
  }
  if (inputs.clarifyAnswers && inputs.clarifyAnswers.length > 0) {
    lines.push("");
    lines.push("## Creator answers to clarifying questions (use these to tailor the output)");
    for (const qa of inputs.clarifyAnswers) {
      if (qa.question && qa.answer) {
        lines.push(`- Q: ${qa.question}`);
        lines.push(`  A: ${qa.answer}`);
      }
    }
  }
  lines.push("");
  if (c === "hook") {
    lines.push(`Generate exactly ${variations} distinct hook variations. Reply with JSON ONLY: {"hooks":[...]}`);
  } else if (c === "script") {
    lines.push(`Generate exactly ${variations} distinct script variations. Reply with JSON ONLY: {"scripts":[...]}`);
  } else {
    lines.push(`Generate exactly ${variations} distinct ad copy variations. Reply with JSON ONLY: {"adCopy":[...]}`);
  }
  return lines.join("\n");
}

function extractJson(text: string): unknown {
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fence ? fence[1]! : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1) {
    throw new Error("Model did not return JSON");
  }
  const json = candidate.slice(start, end + 1);
  return JSON.parse(json);
}

async function callOnce(
  systemPrompt: string,
  userPrompt: string,
  model: string,
  temperature: number,
  maxTokens: number,
): Promise<string> {
  const message = await anthropic.messages.create({
    model,
    max_tokens: maxTokens,
    temperature,
    system: systemPrompt,
    messages: [{ role: "user", content: userPrompt }],
  });
  const block = message.content[0];
  if (!block || block.type !== "text") return "";
  return block.text;
}

export interface GenerationDebug {
  components: Array<{
    component: "hook" | "script" | "adcopy";
    model: string;
    temperature: number;
    systemPrompt: string;
    userPrompt: string;
    rawResponse: string;
    kb: KbContextResult["debug"];
  }>;
}

export interface GenerationResult {
  output: GenerationOutput;
  debug: GenerationDebug;
}

export async function refineOne(
  component: "hook" | "script" | "adcopy",
  inputs: GenerationInputs,
  originalText: string,
  instruction: string,
  profileContext = "",
  toneLabel = "",
): Promise<string> {
  const settings = await getSettings();
  const resolvedTone = normalizeToneLabel(toneLabel, inputs);
  const queryParts = retrievalQueryParts(inputs, resolvedTone);
  const taxonomyTags = retrievalTags(inputs);
  const kb = await getKbContextForComponent({
    component,
    query: queryParts.join(" "),
    taxonomyTags,
    semanticK: 5,
    hookBankPerTag: 2,
  });
  const sys = await getActivePrompt(component);
  const hot = hotContext(component, settings);
  const baseUser = userPromptForComponent(component, inputs, 1, kb.text, hot, profileContext, resolvedTone);
  const key = component === "hook" ? "hooks" : component === "script" ? "scripts" : "adCopy";
  const refineBlock = [
    "",
    "## REFINEMENT TASK",
    "You previously produced this draft for the brief above:",
    "---",
    originalText,
    "---",
    "The user wants you to revise it with this instruction:",
    `> ${instruction.trim()}`,
    "",
    `Return exactly ONE revised ${component}. Reply with JSON ONLY: {"${key}":["..."]}`,
  ].join("\n");
  const user = `${baseUser}\n${refineBlock}`;
  const model = modelForComponent(component, settings);
  const temperature = tempForComponent(component, settings);
  const text = await callOnce(sys, user, model, temperature, settings.maxTokens);
  const parsed = extractJson(text) as Record<string, unknown>;
  const arr = Array.isArray(parsed[key]) ? (parsed[key] as unknown[]) : [];
  const out = arr[0];
  if (typeof out !== "string" || !out.trim()) {
    throw new Error("Model did not return a refined variation");
  }
  return out;
}

export async function clarifyBrief(
  mode: string,
  inputs: GenerationInputs,
  profileContext = "",
  toneLabel = "",
): Promise<ClarifyQuestion[]> {
  const settings = await getSettings();
  const components = MODE_COMPONENTS[mode] ?? ["hook"];
  const compLabel = components
    .map((c) => (c === "hook" ? "hooks" : c === "script" ? "scripts" : "ad copy"))
    .join(", ");
  const resolvedTone = normalizeToneLabel(toneLabel, inputs);
  const briefLines: string[] = [];
  briefLines.push(`- Topic: ${inputs.topic}`);
  if (inputs.service) briefLines.push(`- Service / offer: ${inputs.service}`);
  if (inputs.audience) briefLines.push(`- Audience: ${inputs.audience}`);
  if (inputs.platform) briefLines.push(`- Platform: ${inputs.platform}`);
  briefLines.push(`- Tone of voice: ${resolvedTone}`);
  if (inputs.positioning) {
    briefLines.push(`- Angle / positioning: ${labelFor(POSITIONING_OPTIONS, inputs.positioning) ?? inputs.positioning}`);
  }
  if (inputs.length) briefLines.push(`- Desired length: ${inputs.length}`);
  if (inputs.cta) briefLines.push(`- CTA: ${inputs.cta}`);
  if (inputs.extras) {
    for (const [k, v] of Object.entries(inputs.extras)) {
      if (v) briefLines.push(`- ${k}: ${v}`);
    }
  }
  if (inputs.transcript) {
    briefLines.push(`- Source transcript snippet: ${inputs.transcript.slice(0, 400)}`);
  }
  const system = [
    "You are a senior content strategist helping a creator sharpen a brief BEFORE generating short-form social content.",
    "Your job: read the brief and produce 2 to 4 short, high-signal CLARIFYING QUESTIONS that would meaningfully change the output if answered.",
    "If the brief is already detailed enough that no clarification would change the output, return an empty questions array. Do NOT invent filler questions.",
    "Rules:",
    "- Never ask anything already answered in the brief.",
    "- Prefer concrete questions over vague ones (e.g. 'Which proof point is strongest?' beats 'Tell me more').",
    "- Keep each question under 90 characters.",
    "- Mix question formats. Use 'choice' (closed set), 'choice_other' (closed set with an Other text fallback), or 'text' (short free text).",
    "- For 'choice' and 'choice_other', supply 3 to 5 short option labels (each under 32 chars).",
    "- NEVER use em dashes. Use commas, parentheses, or hyphens instead.",
    "Reply with JSON ONLY in this exact shape:",
    '{"questions":[{"id":"q1","question":"...","type":"choice|choice_other|text","options":["..."]}]}',
    "Omit the options field for 'text' type questions.",
  ].join("\n");
  const userLines: string[] = [];
  if (profileContext) userLines.push(profileContext);
  userLines.push(`## Generation target: ${compLabel}`);
  userLines.push("");
  userLines.push("## Brief so far");
  userLines.push(...briefLines);
  userLines.push("");
  userLines.push("Produce the JSON now.");
  const text = await callOnce(system, userLines.join("\n"), settings.model, 0.4, 2048);
  const parsed = extractJson(text) as { questions?: unknown };
  const arr = Array.isArray(parsed.questions) ? parsed.questions : [];
  const out: ClarifyQuestion[] = [];
  for (let i = 0; i < arr.length && out.length < 4; i++) {
    const q = arr[i] as Record<string, unknown>;
    if (!q || typeof q !== "object") continue;
    const question = typeof q.question === "string" ? q.question.trim() : "";
    const type = q.type === "choice" || q.type === "choice_other" || q.type === "text" ? q.type : "text";
    if (!question) continue;
    const id = typeof q.id === "string" && q.id ? q.id : `q${i + 1}`;
    const cleaned: ClarifyQuestion = { id, question, type };
    if (type !== "text" && Array.isArray(q.options)) {
      const opts = q.options
        .filter((o): o is string => typeof o === "string" && o.trim().length > 0)
        .map((o) => o.trim())
        .slice(0, 5);
      if (opts.length >= 2) cleaned.options = opts;
      else cleaned.type = "text";
    }
    out.push(cleaned);
  }
  if (out.length === 1) {
    return [];
  }
  if (out.length === 0) {
    return [];
  }
  const trimmed = out.slice(0, 4);
  const formats = new Set(trimmed.map((q) => q.type));
  if (trimmed.length >= 2 && formats.size < 2) {
    const target: ClarifyQuestion["type"] = trimmed[0].type === "text" ? "choice" : "text";
    const swapAt = trimmed.length - 1;
    const q = trimmed[swapAt];
    if (target === "text") {
      trimmed[swapAt] = { id: q.id, question: q.question, type: "text" };
    } else {
      trimmed[swapAt] = {
        id: q.id,
        question: q.question,
        type: "choice",
        options: ["Yes", "No", "Not sure"],
      };
    }
  }
  return trimmed;
}

export async function generate(
  mode: string,
  inputs: GenerationInputs,
  variations: number,
  profileContext = "",
  toneLabel = "",
): Promise<GenerationResult> {
  const settings = await getSettings();
  const components = MODE_COMPONENTS[mode] ?? ["hook"];
  const resolvedTone = normalizeToneLabel(toneLabel, inputs);
  const queryParts = retrievalQueryParts(inputs, resolvedTone);
  const taxonomyTags = retrievalTags(inputs);
  const cap = Math.min(Math.max(1, variations), 5);
  const queryString = queryParts.join(" ");

  const out: GenerationOutput = {};
  const debugComponents: GenerationDebug["components"] = [];
  for (const c of components) {
    const kb = await getKbContextForComponent({
      component: c,
      query: queryString,
      taxonomyTags,
      semanticK: 5,
      hookBankPerTag: 2,
    });
    const sys = await getActivePrompt(c);
    const hot = hotContext(c, settings);
    const user = userPromptForComponent(c, inputs, cap, kb.text, hot, profileContext, resolvedTone);
    const model = modelForComponent(c, settings);
    const temperature = tempForComponent(c, settings);
    const text = await callOnce(sys, user, model, temperature, settings.maxTokens);
    debugComponents.push({
      component: c,
      model,
      temperature,
      systemPrompt: sys,
      userPrompt: user,
      rawResponse: text,
      kb: kb.debug,
    });
    const parsed = extractJson(text) as Record<string, unknown>;
    if (c === "hook") {
      const arr = Array.isArray(parsed["hooks"]) ? (parsed["hooks"] as string[]) : [];
      out.hooks = arr.slice(0, cap).map(String);
    } else if (c === "script") {
      const arr = Array.isArray(parsed["scripts"]) ? (parsed["scripts"] as string[]) : [];
      out.scripts = arr.slice(0, cap).map(String);
    } else {
      const arr = Array.isArray(parsed["adCopy"]) ? (parsed["adCopy"] as string[]) : [];
      out.adCopy = arr.slice(0, cap).map(String);
    }
  }
  return { output: out, debug: { components: debugComponents } };
}
