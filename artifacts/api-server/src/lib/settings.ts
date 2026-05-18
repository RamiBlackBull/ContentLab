import { eq } from "drizzle-orm";
import { db, settingsTable } from "@workspace/db";

export const DEFAULT_SETTINGS = {
  model: "claude-sonnet-4-6",
  modelHook: "claude-sonnet-4-6",
  modelScript: "claude-sonnet-4-6",
  modelAdcopy: "claude-sonnet-4-6",
  temperatureHook: 0.9,
  temperatureScript: 0.7,
  temperatureAdcopy: 0.8,
  maxTokens: 8192,
  marketplaceUrl: "https://marketplace.blackbull.example/upgrade",
  styleGuide:
    "Write in the BlackBull voice: confident, direct, conversion-driven. Short sentences. No hedging. Prefer concrete nouns and active verbs. Never use em dashes (use commas, parentheses, or hyphens instead). Never use the words 'unleash', 'leverage', or 'synergy'.",
  styleGuideHook:
    "Hooks are spoken or read in the first 1.5 seconds of a short video. No emojis. No headline formatting. Sound like a person talking, not a caption. One idea per hook.",
  styleGuideScript:
    "Scripts are read to camera. Write the words a creator will say out loud, beat by beat. No headline emojis, no bullet markers, no ad-style formatting. Plain prose paragraphs or short dialogue beats. Cue lines like [hook], [beat 1], [CTA] are fine; emojis at the start of lines are not.",
  styleGuideAdcopy:
    "Ad copy is read on a feed beside an image or video. Use emojis strategically (unless the brief says no emojis): siren or red-stop at the top of the headline to grab attention, green ticks for positive bullets, red Xs for negative bullets. Keep emojis limited and clean. Use line breaks between sections for scannability.",
  voiceRules:
    "Speak to one person, not a crowd. Use second person. Mirror the creator's transcript cadence when supplied. Cut filler. Pay off every promise made in the opening line.",
  frameworkHook:
    "Hook framework: Pattern Interrupt → Stakes → Specific Promise. The first 7 words must create curiosity or contradiction. End on a question or cliffhanger that forces the next beat.",
  frameworkScript:
    "Script framework: Hook (0–3s) → Context (3–8s) → Value beats (3 max) → CTA. Each beat earns the next. Hard cuts between beats. End with a single, unambiguous action.",
  frameworkAdcopy:
    "Ad-copy framework: Disrupt → Identify the costly status quo → Introduce mechanism → Proof → Direct CTA. Lead with the customer's pain in their words. One offer, one CTA.",
};

export type SettingsValue = typeof DEFAULT_SETTINGS;

export const DEFAULT_LANDING = {
  brand: "ContentLab by BlackBull",
  tagline: "Hooks. Scripts. Ad Copy. In seconds.",
  headline: "The content cockpit for serious creators.",
  subheadline:
    "Generate scroll-stopping hooks, full short-form scripts, and direct-response ad copy — engineered by BlackBull's marketing brain. Free for 7 days.",
  ctaPrimary: "Start free trial",
  ctaSecondary: "Sign in",
  bullets: [
    {
      title: "Hooks that stop the thumb",
      body: "Five pattern-tested opening lines per topic, ranked for retention curves on TikTok, Reels, and Shorts.",
    },
    {
      title: "Scripts in your voice",
      body: "Beat-mapped short-form scripts you can read straight to camera — paste a transcript and we match your cadence.",
    },
    {
      title: "Ad copy that converts",
      body: "Direct-response variations for static, UGC, and VSL formats with built-in CTAs and audience hooks.",
    },
    {
      title: "A real strategist behind every word",
      body: "Powered by BlackBull's prompt library and frameworks — not a generic ChatGPT wrapper.",
    },
  ],
  testimonials: [
    {
      quote:
        "I'm shipping more reels in a week than I used to in a month — and they're actually landing.",
      author: "Maya R.",
      role: "Skincare brand founder",
    },
    {
      quote:
        "The hook variations alone are worth the trial. It's like having BlackBull's whole team on speed dial.",
      author: "Daniel O.",
      role: "DTC growth marketer",
    },
  ],
  socialProofStat: "Trusted by 1,200+ creators and brand teams.",
  footerNote: "© BlackBull Marketing. All rights reserved.",
};

export type LandingValue = typeof DEFAULT_LANDING;

export interface FormFieldOption {
  label: string;
  value: string;
}
export interface FormField {
  id: string;
  label: string;
  type: "text" | "textarea" | "email" | "tel" | "select";
  placeholder?: string | null;
  required: boolean;
  order: number;
  options?: FormFieldOption[];
}
export interface FormSchemasValue {
  optIn: FormField[];
  generation: FormField[];
}

export const DEFAULT_FORM_SCHEMAS: FormSchemasValue = {
  optIn: [
    { id: "instagram", label: "Instagram handle", type: "text", placeholder: "@yourbrand", required: false, order: 1 },
    { id: "monthlyContent", label: "How many posts/videos per month?", type: "text", placeholder: "e.g. 12", required: false, order: 2 },
  ],
  generation: [
    {
      id: "industry",
      label: "Industry / niche",
      type: "select",
      required: false,
      order: 1,
      options: [
        { label: "DTC / e-commerce", value: "dtc" },
        { label: "SaaS / B2B", value: "saas" },
        { label: "Creator / personal brand", value: "creator" },
        { label: "Coaching / services", value: "coaching" },
        { label: "Other", value: "other" },
      ],
    },
    { id: "goal", label: "Primary goal of this piece", type: "textarea", placeholder: "e.g. drive sign-ups for our new beta program", required: false, order: 2 },
  ],
};

export async function getSettings(): Promise<SettingsValue> {
  const [row] = await db
    .select()
    .from(settingsTable)
    .where(eq(settingsTable.key, "settings"));
  if (!row) return DEFAULT_SETTINGS;
  return { ...DEFAULT_SETTINGS, ...(row.value as Partial<SettingsValue>) };
}

export async function saveSettings(value: SettingsValue): Promise<SettingsValue> {
  const [existing] = await db
    .select()
    .from(settingsTable)
    .where(eq(settingsTable.key, "settings"));
  if (existing) {
    await db
      .update(settingsTable)
      .set({ value, updatedAt: new Date() })
      .where(eq(settingsTable.key, "settings"));
  } else {
    await db.insert(settingsTable).values({ key: "settings", value });
  }
  return value;
}

export async function getLanding(): Promise<LandingValue> {
  const [row] = await db
    .select()
    .from(settingsTable)
    .where(eq(settingsTable.key, "landing"));
  if (!row) return DEFAULT_LANDING;
  return { ...DEFAULT_LANDING, ...(row.value as Partial<LandingValue>) };
}

export async function saveLanding(value: LandingValue): Promise<LandingValue> {
  const [existing] = await db
    .select()
    .from(settingsTable)
    .where(eq(settingsTable.key, "landing"));
  if (existing) {
    await db
      .update(settingsTable)
      .set({ value, updatedAt: new Date() })
      .where(eq(settingsTable.key, "landing"));
  } else {
    await db.insert(settingsTable).values({ key: "landing", value });
  }
  return value;
}

export async function getFormSchemas(): Promise<FormSchemasValue> {
  const [row] = await db
    .select()
    .from(settingsTable)
    .where(eq(settingsTable.key, "forms"));
  if (!row) return DEFAULT_FORM_SCHEMAS;
  const stored = row.value as Partial<FormSchemasValue>;
  return {
    optIn: Array.isArray(stored.optIn) ? stored.optIn : DEFAULT_FORM_SCHEMAS.optIn,
    generation: Array.isArray(stored.generation) ? stored.generation : DEFAULT_FORM_SCHEMAS.generation,
  };
}

export async function saveFormSchemas(value: FormSchemasValue): Promise<FormSchemasValue> {
  const sanitized: FormSchemasValue = {
    optIn: value.optIn.map((f, i) => ({ ...f, order: i + 1 })),
    generation: value.generation.map((f, i) => ({ ...f, order: i + 1 })),
  };
  const [existing] = await db
    .select()
    .from(settingsTable)
    .where(eq(settingsTable.key, "forms"));
  if (existing) {
    await db
      .update(settingsTable)
      .set({ value: sanitized, updatedAt: new Date() })
      .where(eq(settingsTable.key, "forms"));
  } else {
    await db.insert(settingsTable).values({ key: "forms", value: sanitized });
  }
  return sanitized;
}
