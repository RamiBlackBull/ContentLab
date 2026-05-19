import { anthropic } from "@workspace/integrations-anthropic-ai";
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
  transcript?: string | null;
  extras?: Record<string, string> | null;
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
  if (inputs.audience) lines.push(`- Audience: ${inputs.audience}`);
  if (inputs.platform) lines.push(`- Platform: ${inputs.platform}`);
  if (inputs.tone) lines.push(`- Tone: ${inputs.tone}`);
  if (inputs.length) lines.push(`- Desired length: ${inputs.length}`);
  if (inputs.cta) lines.push(`- CTA: ${inputs.cta}`);
  if (inputs.extras) {
    for (const [k, v] of Object.entries(inputs.extras)) {
      if (v) lines.push(`- ${k}: ${v}`);
    }
  }
  if (inputs.transcript) {
    lines.push("");
    lines.push("## Creator transcript / voice sample");
    lines.push(inputs.transcript);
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
): Promise<string> {
  const settings = await getSettings();
  const queryParts = [
    inputs.topic,
    inputs.audience,
    inputs.platform,
    inputs.tone,
    inputs.cta,
  ].filter((s): s is string => typeof s === "string" && s.length > 0);
  const taxonomyTags: string[] = [];
  if (inputs.platform) taxonomyTags.push(inputs.platform);
  if (inputs.length) taxonomyTags.push(inputs.length);
  if (inputs.audience) taxonomyTags.push(inputs.audience);
  if (inputs.extras) {
    for (const v of Object.values(inputs.extras)) {
      if (typeof v === "string" && v) taxonomyTags.push(v);
    }
  }
  const kb = await getKbContextForComponent({
    component,
    query: queryParts.join(" "),
    taxonomyTags,
    semanticK: 5,
    hookBankPerTag: 2,
  });
  const sys = await getActivePrompt(component);
  const hot = hotContext(component, settings);
  const baseUser = userPromptForComponent(component, inputs, 1, kb.text, hot, profileContext);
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

export async function generate(
  mode: string,
  inputs: GenerationInputs,
  variations: number,
  profileContext = "",
): Promise<GenerationResult> {
  const settings = await getSettings();
  const components = MODE_COMPONENTS[mode] ?? ["hook"];
  const queryParts = [
    inputs.topic,
    inputs.audience,
    inputs.platform,
    inputs.tone,
    inputs.cta,
  ].filter((s): s is string => typeof s === "string" && s.length > 0);
  const taxonomyTags: string[] = [];
  if (inputs.platform) taxonomyTags.push(inputs.platform);
  if (inputs.length) taxonomyTags.push(inputs.length);
  if (inputs.audience) taxonomyTags.push(inputs.audience);
  if (inputs.extras) {
    for (const v of Object.values(inputs.extras)) {
      if (typeof v === "string" && v) taxonomyTags.push(v);
    }
  }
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
    const user = userPromptForComponent(c, inputs, cap, kb.text, hot, profileContext);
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
