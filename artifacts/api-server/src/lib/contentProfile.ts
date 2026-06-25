import { eq } from "drizzle-orm";
import { db, usersTable, type User } from "@workspace/db";
import { TONE_OPTIONS, DEFAULT_TONE, labelFor, type ToneKey } from "@workspace/content-options";

const KEY = "contentProfile";

const TONE_KEYS = new Set<string>(TONE_OPTIONS.map((o) => o.value));

function asTone(v: unknown): ToneKey | undefined {
  return typeof v === "string" && TONE_KEYS.has(v) ? (v as ToneKey) : undefined;
}

export interface ContentProfileLink {
  url: string;
  label?: string;
}

export interface ContentProfileValue {
  businessName: string;
  description: string;
  services: string[];
  serviceAreas: string;
  audience: string;
  links: ContentProfileLink[];
  toneOfVoice?: ToneKey | null;
}

interface StoredProfile {
  services?: unknown;
  serviceAreas?: unknown;
  audience?: unknown;
  links?: unknown;
  toneOfVoice?: unknown;
}

function safeStored(user: User): StoredProfile {
  const fd = user.formData;
  if (fd && typeof fd === "object" && !Array.isArray(fd)) {
    const raw = (fd as Record<string, unknown>)[KEY];
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      return raw as StoredProfile;
    }
  }
  return {};
}

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string");
}

function asLinks(v: unknown): ContentProfileValue["links"] {
  if (!Array.isArray(v)) return [];
  const out: ContentProfileValue["links"] = [];
  for (const item of v) {
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const obj = item as Record<string, unknown>;
      if (typeof obj.url === "string" && obj.url.trim()) {
        out.push({
          url: obj.url,
          ...(typeof obj.label === "string" && obj.label ? { label: obj.label } : {}),
        });
      }
    }
  }
  return out;
}

export function readContentProfile(user: User): ContentProfileValue {
  const stored = safeStored(user);
  return {
    businessName: user.businessName ?? "",
    description: user.about ?? "",
    services: asStringArray(stored.services),
    serviceAreas: typeof stored.serviceAreas === "string" ? stored.serviceAreas : "",
    audience: typeof stored.audience === "string" ? stored.audience : "",
    links: asLinks(stored.links),
    ...(asTone(stored.toneOfVoice) ? { toneOfVoice: asTone(stored.toneOfVoice) } : {}),
  };
}

export async function writeContentProfile(
  user: User,
  profile: ContentProfileValue,
): Promise<ContentProfileValue> {
  const cleanedServices = profile.services
    .map((s: string) => s.trim())
    .filter((s: string) => s.length > 0);
  const cleanedLinks = profile.links
    .map((l: ContentProfileLink) => ({
      url: l.url.trim(),
      ...(l.label && l.label.trim() ? { label: l.label.trim() } : {}),
    }))
    .filter((l: { url: string }) => l.url.length > 0);
  const fd =
    user.formData && typeof user.formData === "object" && !Array.isArray(user.formData)
      ? { ...(user.formData as Record<string, unknown>) }
      : {};
  const cleanedTone = asTone(profile.toneOfVoice);
  fd[KEY] = {
    services: cleanedServices,
    serviceAreas: profile.serviceAreas.trim(),
    audience: profile.audience.trim(),
    links: cleanedLinks,
    ...(cleanedTone ? { toneOfVoice: cleanedTone } : {}),
  };
  const [updated] = await db
    .update(usersTable)
    .set({
      businessName: profile.businessName.trim() || null,
      about: profile.description.trim() || null,
      formData: fd,
    })
    .where(eq(usersTable.id, user.id))
    .returning();
  return readContentProfile(updated!);
}

// Resolve the tone-of-voice label following the cascade:
// per-request override, then the brand default from the Content Profile,
// then Friendly / Conversational.
export function resolveToneLabel(
  user: User | null | undefined,
  toneOverride?: string | null,
): string {
  const override = asTone(toneOverride);
  if (override) return labelFor(TONE_OPTIONS, override)!;
  const brand = user ? readContentProfile(user).toneOfVoice : null;
  if (brand) return labelFor(TONE_OPTIONS, brand)!;
  return labelFor(TONE_OPTIONS, DEFAULT_TONE)!;
}

export function profileContextText(user: User | null | undefined): string {
  if (!user) return "";
  const p = readContentProfile(user);
  const lines: string[] = [];
  if (p.businessName) lines.push(`- Business name: ${p.businessName}`);
  if (p.description) lines.push(`- About the business: ${p.description}`);
  lines.push(
    `- Brand tone of voice: ${labelFor(TONE_OPTIONS, p.toneOfVoice ?? DEFAULT_TONE)}`,
  );
  if (p.services.length) {
    lines.push("- Services offered:");
    for (const s of p.services) lines.push(`  - ${s}`);
  }
  if (p.serviceAreas) lines.push(`- Service areas: ${p.serviceAreas}`);
  if (p.audience) lines.push(`- Target customer / avatar: ${p.audience}`);
  if (p.links.length) {
    lines.push("- Reference links (do not fetch, just be aware these exist):");
    for (const l of p.links) {
      lines.push(`  - ${l.label ? `${l.label}: ` : ""}${l.url}`);
    }
  }
  if (lines.length === 0) return "";
  return ["## Creator profile (use this to ground every variation in their actual business)", ...lines, ""].join("\n");
}
