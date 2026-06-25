import { anthropic } from "@workspace/integrations-anthropic-ai";
import { POSITIONING_OPTIONS, FORMAT_OPTIONS, TONE_OPTIONS, DEFAULT_TONE, labelFor, getPlatformCaps } from "@workspace/content-options";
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
  stage?: string | null;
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
  mechanism_led:
    "Lead with the unique mechanism or how-it-works: the specific method, process, or reason this solution delivers results. Make the mechanism the hero of the angle.",
};

const NEVER_INVENT_OFFER =
  "Never invent an offer, discount, deadline, guarantee, price, or statistic that is not present in the brief.";

// --- Hard output guarantees (enforced AFTER generation, never trusting the model) ---

// Em dashes are banned in all output. Replace any em dash / horizontal bar with a
// comma (when it separates clauses) and clean up the resulting spacing so the text
// reads naturally with no leading or doubled commas.
function stripEmDashes(text: string): string {
  return text
    .replace(/\s*[\u2014\u2015]\s*/g, ", ")
    .replace(/\s+,/g, ",")
    .replace(/,\s*,+/g, ",")
    .replace(/^\s*,\s*/, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

// Remove every emoji (pictographs, flags, skin-tone modifiers, variation selectors,
// and zero-width joiners) and tidy the leftover spacing.
const EMOJI_RE =
  /[\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{200D}\p{Extended_Pictographic}]/gu;

function stripEmojis(text: string): string {
  return text
    .replace(EMOJI_RE, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([.,!?])/g, "$1")
    .trim();
}

// Bring text within a hard character cap, preferring to cut on a word boundary so
// we never deliver over-limit copy to the user. A null cap means no limit.
function enforceCap(text: string, cap: number | null): string {
  if (cap === null || text.length <= cap) return text;
  let cut = text.slice(0, cap);
  const lastSpace = cut.lastIndexOf(" ");
  if (lastSpace > cap * 0.6) cut = cut.slice(0, lastSpace);
  return cut.trimEnd();
}

// Section labels a model commonly attaches to a structured breakdown. We strip
// these so a "no sectioned breakdown" platform (TikTok) gets clean caption text.
const SECTION_LABELS =
  "hook|body|caption|cta|call[\\s-]?to[\\s-]?action|text|copy|script|headline|hashtags?|opening|open|close|closing|visual|on[\\s-]?screen[\\s-]?text|voice[\\s-]?over|vo";
// Leading label on a line: allows a colon, bracket, or a space-padded dash.
const SECTION_LABEL_RE = new RegExp(`^(?:${SECTION_LABELS})(?:\\s*[:)\\]]|\\s+[-\\u2013]\\s+)\\s*`, "i");
// Inline label anywhere in the joined line: matches a boundary, an optional
// numbered token (e.g. "2) "), the label, and a colon/bracket OR space-padded dash
// separator. This flattens single-line "Hook: ... Body - ... 2) CTA: ..." formats
// while leaving compound words ("body-positive") and mid-sentence numbers intact.
const INLINE_SECTION_LABEL_RE = new RegExp(
  `(^|[\\s.!?,;])(?:\\d+[.)]\\s+)?(?:${SECTION_LABELS})(?:\\s*[:)\\]]|\\s+[-\\u2013]\\s+)\\s*`,
  "gi",
);

// Collapse copy into a single plain-text line: drop section labels (leading and
// inline), bullets, numbered prefixes, markdown markers, and line breaks so
// platforms like TikTok get one caption with no sectioned breakdown, no matter how
// the model formatted its answer.
function collapseToSingleLine(text: string): string {
  const parts = text
    .split(/\r?\n+/)
    .map((l) =>
      l
        .replace(/^[\s>#*\u2022\-]+/, "")
        .replace(/^\d+[.)]\s+/, "")
        .replace(SECTION_LABEL_RE, "")
        .trim(),
    )
    .filter((l) => l.length > 0);
  const joined = parts.join(" ").replace(INLINE_SECTION_LABEL_RE, "$1");
  return joined.replace(/[ \t]{2,}/g, " ").trim();
}

// Sanitize an ad-copy body: strip em dashes, honor the emoji toggle, optionally
// flatten to a single line, then cap length.
function sanitizeAdCopyBody(text: string, cap: number | null, emojisOn: boolean, singleLine = false): string {
  let out = stripEmDashes(text);
  if (!emojisOn) out = stripEmojis(out);
  if (singleLine) out = collapseToSingleLine(out);
  return enforceCap(out, cap);
}

// Sanitize an ad-copy headline (Meta): same rules with the headline cap.
function sanitizeAdCopyHeadline(text: string, cap: number | null, emojisOn: boolean): string {
  let out = stripEmDashes(text);
  if (!emojisOn) out = stripEmojis(out);
  return collapseToSingleLine(enforceCap(out, cap));
}

// Deterministic headline fallback: when Meta copy comes back without a usable
// headline, derive one from the (already sanitized) body so the guarantee holds no
// matter what the model returns.
function deriveHeadline(body: string, cap: number | null): string {
  const match = body.match(/^[^.!?\n]{1,}[.!?]?/);
  const candidate = (match ? match[0] : body).trim();
  return enforceCap(collapseToSingleLine(candidate || body.trim()), cap);
}

// Hooks and scripts only need the em-dash guarantee.
function sanitizeText(text: string): string {
  return stripEmDashes(text);
}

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
  if (inputs.stage) tags.push(inputs.stage.toLowerCase());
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
  // Parallel to adCopy: per-variation headline (Meta). null when the platform has
  // no headline. Present whenever the platform is Meta or any headline exists.
  adCopyHeadlines?: Array<string | null>;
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
  singleAdcopyString = false,
  chain?: { hook?: string; script?: string },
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
  if (inputs.stage) lines.push(`- Funnel stage: ${inputs.stage.toUpperCase()}`);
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

  if (c === "script" && chain?.hook) {
    lines.push("");
    lines.push("## Hook to build on");
    lines.push(chain.hook);
    lines.push(
      "The script's opening line MUST be this hook, adapted only for natural speech, and the payoff MUST deliver on it.",
    );
  }
  if (c === "adcopy" && (chain?.hook || chain?.script)) {
    lines.push("");
    lines.push("## Source hook and script (for alignment)");
    if (chain.hook) {
      lines.push("Hook:");
      lines.push(chain.hook);
    }
    if (chain.script) {
      lines.push("Script:");
      lines.push(chain.script);
    }
    lines.push("The ad copy must align with and reinforce this hook and script.");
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
  lines.push("## Hard output rules (must follow exactly)");
  lines.push("- Never use em dashes anywhere. Use commas, parentheses, or hyphens instead.");
  if (c === "adcopy") {
    const caps = getPlatformCaps(inputs.platform);
    const isMeta = inputs.platform === "meta";
    const isTikTok = inputs.platform === "tiktok";
    if (inputs.emojis) {
      lines.push("- Emojis are ON: use them tastefully, following the knowledge base emoji guidance.");
    } else {
      lines.push("- Emojis are OFF: do not include any emojis at all.");
    }
    if (isMeta && !singleAdcopyString) {
      lines.push(
        `- Each variation needs a body (max ${caps.body} characters) and a separate scroll-stopping headline (max ${caps.headline} characters).`,
      );
    } else if (isMeta) {
      lines.push(`- Keep the ad copy body within ${caps.body} characters (hard limit).`);
    } else if (isTikTok) {
      lines.push(
        `- Compress the whole idea into ONE short plain-text caption of at most ${caps.body} characters. No sections, headers, labels, or breakdowns.`,
      );
    } else if (caps.body !== null) {
      lines.push(`- Keep each ad copy within ${caps.body} characters (hard limit).`);
    }
  }

  lines.push("");
  if (c === "hook") {
    lines.push(`Generate exactly ${variations} distinct hook variations. Reply with JSON ONLY: {"hooks":[...]}`);
  } else if (c === "script") {
    lines.push(`Generate exactly ${variations} distinct script variations. Reply with JSON ONLY: {"scripts":[...]}`);
  } else if (inputs.platform === "meta" && !singleAdcopyString) {
    lines.push(
      `Generate exactly ${variations} distinct ad copy variations. Reply with JSON ONLY: {"adCopy":[{"body":"...","headline":"..."}]} containing exactly ${variations} items.`,
    );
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
  const baseUser = userPromptForComponent(component, inputs, 1, kb.text, hot, profileContext, resolvedTone, true);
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
  if (component === "adcopy") {
    const caps = getPlatformCaps(inputs.platform);
    return sanitizeAdCopyBody(out, caps.body, !!inputs.emojis, inputs.platform === "tiktok");
  }
  return sanitizeText(out);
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

// Turn the raw adCopy array (objects or strings) into sanitized bodies and
// per-variation headlines, applying every platform cap and the Meta headline
// guarantee. Shared by both the single-call and chained per-variation paths.
function processAdcopyArray(
  arr: unknown[],
  inputs: GenerationInputs,
  cap: number,
): { bodies: string[]; headlines: Array<string | null>; isMeta: boolean } {
  const caps = getPlatformCaps(inputs.platform);
  const emojisOn = !!inputs.emojis;
  const isMeta = inputs.platform === "meta";
  const isTikTok = inputs.platform === "tiktok";
  const bodies: string[] = [];
  const headlines: Array<string | null> = [];
  for (const item of arr.slice(0, cap)) {
    let rawBody = "";
    let rawHeadline = "";
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const o = item as Record<string, unknown>;
      rawBody =
        typeof o["body"] === "string"
          ? o["body"]
          : typeof o["text"] === "string"
            ? o["text"]
            : "";
      rawHeadline = typeof o["headline"] === "string" ? o["headline"] : "";
    } else {
      rawBody = String(item ?? "");
    }
    const body = sanitizeAdCopyBody(rawBody, caps.body, emojisOn, isTikTok);
    bodies.push(body);
    if (isMeta) {
      // Meta must always deliver a non-null headline within its cap, even when
      // the model returns a plain string or omits the headline.
      const headline = rawHeadline
        ? sanitizeAdCopyHeadline(rawHeadline, caps.headline, emojisOn)
        : deriveHeadline(body, caps.headline);
      headlines.push(headline);
    } else {
      headlines.push(rawHeadline ? sanitizeAdCopyHeadline(rawHeadline, caps.headline, emojisOn) : null);
    }
  }
  return { bodies, headlines, isMeta };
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

  // Run one model call for a component and return its raw text plus a debug
  // entry. perVariation controls how many variations the prompt asks for, and
  // chain optionally pins a source hook / script for combined modes.
  const runComponentCall = async (
    c: "hook" | "script" | "adcopy",
    perVariation: number,
    chain?: { hook?: string; script?: string },
  ): Promise<{ text: string; debug: GenerationDebug["components"][number] }> => {
    const kb = await getKbContextForComponent({
      component: c,
      query: queryString,
      taxonomyTags,
      semanticK: 5,
      hookBankPerTag: 2,
    });
    const sys = await getActivePrompt(c);
    const hot = hotContext(c, settings);
    const user = userPromptForComponent(
      c,
      inputs,
      perVariation,
      kb.text,
      hot,
      profileContext,
      resolvedTone,
      false,
      chain,
    );
    const model = modelForComponent(c, settings);
    const temperature = tempForComponent(c, settings);
    const text = await callOnce(sys, user, model, temperature, settings.maxTokens);
    return {
      text,
      debug: {
        component: c,
        model,
        temperature,
        systemPrompt: sys,
        userPrompt: user,
        rawResponse: text,
        kb: kb.debug,
      },
    };
  };

  for (const c of components) {
    if (c === "hook") {
      // Hooks always stay a single batched call.
      const { text, debug } = await runComponentCall(c, cap);
      debugComponents.push(debug);
      const parsed = extractJson(text) as Record<string, unknown>;
      const arr = Array.isArray(parsed["hooks"]) ? (parsed["hooks"] as unknown[]) : [];
      out.hooks = arr.slice(0, cap).map((s) => sanitizeText(String(s ?? "")));
    } else if (c === "script") {
      const chained = components.includes("hook") && (out.hooks?.length ?? 0) > 0;
      if (chained) {
        // One concurrent call per requested variation, each script built on its
        // paired hook (falling back to the first hook when fewer were returned).
        const hooks = out.hooks!;
        const results = await Promise.all(
          Array.from({ length: cap }, (_, i) =>
            runComponentCall(c, 1, { hook: hooks[i] ?? hooks[0] }),
          ),
        );
        const scripts: string[] = [];
        for (const r of results) {
          debugComponents.push(r.debug);
          const parsed = extractJson(r.text) as Record<string, unknown>;
          const arr = Array.isArray(parsed["scripts"]) ? (parsed["scripts"] as unknown[]) : [];
          scripts.push(sanitizeText(String(arr[0] ?? "")));
        }
        out.scripts = scripts;
      } else {
        const { text, debug } = await runComponentCall(c, cap);
        debugComponents.push(debug);
        const parsed = extractJson(text) as Record<string, unknown>;
        const arr = Array.isArray(parsed["scripts"]) ? (parsed["scripts"] as unknown[]) : [];
        out.scripts = arr.slice(0, cap).map((s) => sanitizeText(String(s ?? "")));
      }
    } else {
      const chained =
        components.includes("hook") &&
        components.includes("script") &&
        (out.scripts?.length ?? 0) > 0;
      let arr: unknown[];
      if (chained) {
        // One concurrent call per requested variation, each aligned to its
        // paired hook+script (falling back to the first when fewer were returned).
        const scripts = out.scripts!;
        const hooks = out.hooks ?? [];
        const results = await Promise.all(
          Array.from({ length: cap }, (_, i) =>
            runComponentCall(c, 1, {
              hook: hooks[i] ?? hooks[0],
              script: scripts[i] ?? scripts[0],
            }),
          ),
        );
        arr = [];
        for (const r of results) {
          debugComponents.push(r.debug);
          const parsed = extractJson(r.text) as Record<string, unknown>;
          const a = Array.isArray(parsed["adCopy"]) ? (parsed["adCopy"] as unknown[]) : [];
          arr.push(a[0]);
        }
      } else {
        const { text, debug } = await runComponentCall(c, cap);
        debugComponents.push(debug);
        const parsed = extractJson(text) as Record<string, unknown>;
        arr = Array.isArray(parsed["adCopy"]) ? (parsed["adCopy"] as unknown[]) : [];
      }
      const { bodies, headlines, isMeta } = processAdcopyArray(arr, inputs, cap);
      out.adCopy = bodies;
      if (isMeta || headlines.some((h) => h !== null)) {
        out.adCopyHeadlines = headlines;
      }
    }
  }
  return { output: out, debug: { components: debugComponents } };
}
