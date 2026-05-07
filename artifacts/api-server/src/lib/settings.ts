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
    { id: "goal", label: "Primary goal of this piece", type: "text", placeholder: "e.g. drive sign-ups", required: false, order: 2 },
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
