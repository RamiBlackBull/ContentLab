export interface Option<T extends string> {
  value: T;
  label: string;
}

export type ToneKey =
  | "friendly_conversational"
  | "professional_authoritative"
  | "bold_punchy"
  | "playful_witty"
  | "inspirational_motivational"
  | "empathetic_supportive"
  | "luxury_premium"
  | "educational_informative";

export const TONE_OPTIONS: Option<ToneKey>[] = [
  { value: "friendly_conversational", label: "Friendly / Conversational" },
  { value: "professional_authoritative", label: "Professional / Authoritative" },
  { value: "bold_punchy", label: "Bold / Punchy" },
  { value: "playful_witty", label: "Playful / Witty" },
  { value: "inspirational_motivational", label: "Inspirational / Motivational" },
  { value: "empathetic_supportive", label: "Empathetic / Supportive" },
  { value: "luxury_premium", label: "Luxury / Premium" },
  { value: "educational_informative", label: "Educational / Informative" },
];

export const DEFAULT_TONE: ToneKey = "friendly_conversational";

export type PositioningKey =
  | "problem_aware"
  | "pain_agitation"
  | "aspiration_desire"
  | "contrarian_myth_bust"
  | "curiosity_intrigue"
  | "social_proof"
  | "offer_urgency"
  | "story_led"
  | "mechanism_led";

export const POSITIONING_OPTIONS: Option<PositioningKey>[] = [
  { value: "problem_aware", label: "Problem-Aware" },
  { value: "pain_agitation", label: "Pain / Agitation" },
  { value: "aspiration_desire", label: "Aspiration / Desire" },
  { value: "contrarian_myth_bust", label: "Contrarian / Myth-Bust" },
  { value: "curiosity_intrigue", label: "Curiosity / Intrigue" },
  { value: "social_proof", label: "Social Proof" },
  { value: "offer_urgency", label: "Offer / Urgency" },
  { value: "story_led", label: "Story-Led" },
  { value: "mechanism_led", label: "Mechanism-Led" },
];

export type StageKey = "tof" | "mof" | "bof";

export const STAGE_OPTIONS: Option<StageKey>[] = [
  { value: "tof", label: "TOF" },
  { value: "mof", label: "MOF" },
  { value: "bof", label: "BOF" },
];

export const STAGE_TOOLTIP: Record<StageKey, string> = {
  tof: "TOF (Top of Funnel): Cold audience who don't know you yet. Goal: stop the scroll, spark curiosity, grab attention.",
  mof: "MOF (Middle of Funnel): Warmer audience aware of their problem. Goal: build trust, educate, show you can solve it.",
  bof: "BOF (Bottom of Funnel): Ready-to-act audience who know you. Goal: prove it works and drive the decision.",
};

export type AdFormatKey = "image" | "video" | "carousel";

export const FORMAT_OPTIONS: Option<AdFormatKey>[] = [
  { value: "image", label: "Image" },
  { value: "video", label: "Video" },
  { value: "carousel", label: "Carousel" },
];

export type PlatformKey =
  | "tiktok"
  | "meta"
  | "youtube_shorts"
  | "linkedin"
  | "twitter_x"
  | "other";

export const PLATFORM_OPTIONS: Option<PlatformKey>[] = [
  { value: "tiktok", label: "TikTok" },
  { value: "meta", label: "Meta (Facebook & Instagram)" },
  { value: "youtube_shorts", label: "YouTube Shorts" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "twitter_x", label: "Twitter / X" },
  { value: "other", label: "Other" },
];

export interface PlatformAdCopyCaps {
  /** Hard cap for the ad-copy body text. null means no enforced cap. */
  body: number | null;
  /** Hard cap for a separate headline, when the platform uses one. */
  headline: number | null;
}

export const PLATFORM_ADCOPY_CAPS: Record<PlatformKey, PlatformAdCopyCaps> = {
  tiktok: { body: 100, headline: null },
  meta: { body: 3500, headline: 255 },
  youtube_shorts: { body: 100, headline: null },
  linkedin: { body: 600, headline: null },
  twitter_x: { body: 280, headline: null },
  other: { body: null, headline: null },
};

export function getPlatformCaps(platform: string | null | undefined): PlatformAdCopyCaps {
  if (platform && platform in PLATFORM_ADCOPY_CAPS) {
    return PLATFORM_ADCOPY_CAPS[platform as PlatformKey];
  }
  return PLATFORM_ADCOPY_CAPS.other;
}

export function labelFor<T extends string>(options: Option<T>[], value: string | null | undefined): string | null {
  if (!value) return null;
  return options.find((o) => o.value === value)?.label ?? null;
}
