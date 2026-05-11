import { eq, inArray } from "drizzle-orm";
import { db, knowledgeBaseTable, kbChunksTable, type KnowledgeBaseEntry, type KbChunk } from "@workspace/db";

const STOPWORDS = new Set([
  "a","an","and","are","as","at","be","but","by","for","from","has","have","i","if","in","into","is","it","its",
  "no","not","of","on","or","s","such","t","that","the","their","then","there","these","they","this","to","was",
  "will","with","you","your","we","our","us","me","my","do","does","did","so","can","could","should","would",
  "about","than","up","down","over","under","out","just","also","too","very","more","most","some","any","all",
  "one","two","three","when","where","what","why","how","who","which","while","because","like","get","got",
]);

export function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && w.length <= 32 && !STOPWORDS.has(w));
}

export function chunkText(text: string, target = 600, overlap = 80): string[] {
  const cleaned = text.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!cleaned) return [];
  const paragraphs = cleaned.split(/\n{2,}/);
  const chunks: string[] = [];
  let buf = "";
  for (const p of paragraphs) {
    if ((buf + "\n\n" + p).length > target && buf) {
      chunks.push(buf.trim());
      const tail = buf.slice(Math.max(0, buf.length - overlap));
      buf = (tail + "\n\n" + p).trim();
    } else {
      buf = buf ? buf + "\n\n" + p : p;
    }
    while (buf.length > target * 1.6) {
      chunks.push(buf.slice(0, target).trim());
      buf = buf.slice(target - overlap);
    }
  }
  if (buf.trim()) chunks.push(buf.trim());
  return chunks;
}

export interface Embedding {
  vec: Record<string, number>;
  norm: number;
  tokens: string[];
}

export function embed(text: string, idf?: Record<string, number>): Embedding {
  const tokens = tokenize(text);
  const tf: Record<string, number> = {};
  for (const t of tokens) tf[t] = (tf[t] ?? 0) + 1;
  const vec: Record<string, number> = {};
  for (const [term, count] of Object.entries(tf)) {
    const w = idf ? (idf[term] ?? 0) : 1;
    vec[term] = (1 + Math.log(count)) * w;
  }
  let sum = 0;
  for (const v of Object.values(vec)) sum += v * v;
  const norm = Math.sqrt(sum);
  return { vec, norm, tokens };
}

export function cosine(a: Embedding, b: Embedding): number {
  if (a.norm === 0 || b.norm === 0) return 0;
  let dot = 0;
  const small = Object.keys(a.vec).length < Object.keys(b.vec).length ? a.vec : b.vec;
  const large = small === a.vec ? b.vec : a.vec;
  for (const [term, val] of Object.entries(small)) {
    const other = large[term];
    if (other) dot += val * other;
  }
  return dot / (a.norm * b.norm);
}

async function computeIdf(): Promise<Record<string, number>> {
  const all = await db.select().from(kbChunksTable);
  const N = all.length;
  if (N === 0) return {};
  const df: Record<string, number> = {};
  for (const c of all) {
    const seen = new Set<string>(((c.tokens as unknown) as string[]) ?? []);
    for (const t of seen) df[t] = (df[t] ?? 0) + 1;
  }
  const idf: Record<string, number> = {};
  for (const [term, count] of Object.entries(df)) {
    idf[term] = Math.log((N + 1) / (count + 0.5)) + 1;
  }
  return idf;
}

export async function reindexEntry(entryId: number): Promise<number> {
  const [entry] = await db.select().from(knowledgeBaseTable).where(eq(knowledgeBaseTable.id, entryId));
  if (!entry) return 0;
  await db.delete(kbChunksTable).where(eq(kbChunksTable.entryId, entryId));
  const text = `${entry.title}\n\n${entry.body}`;
  const chunks = chunkText(text);
  if (chunks.length === 0) return 0;
  const rows = chunks.map((c, i) => {
    const e = embed(c);
    return {
      entryId,
      chunkIndex: i,
      text: c,
      tokens: e.tokens,
      embedding: e.vec,
      norm: e.norm.toString(),
    };
  });
  await db.insert(kbChunksTable).values(rows);
  return rows.length;
}

export async function reindexAll(): Promise<number> {
  const entries = await db.select().from(knowledgeBaseTable);
  let total = 0;
  for (const e of entries) total += await reindexEntry(e.id);
  return total;
}

interface RetrievedChunk {
  chunk: KbChunk;
  entry: KnowledgeBaseEntry;
  score: number;
}

export async function retrieveSemantic(
  query: string,
  k: number,
): Promise<RetrievedChunk[]> {
  const idf = await computeIdf();
  const q = embed(query, idf);
  if (q.norm === 0) return [];
  const chunks = await db.select().from(kbChunksTable);
  if (chunks.length === 0) return [];
  const entryIds = Array.from(new Set(chunks.map((c) => c.entryId)));
  const entries = await db.select().from(knowledgeBaseTable).where(inArray(knowledgeBaseTable.id, entryIds));
  const entryById = new Map(entries.map((e) => [e.id, e]));
  const scored: RetrievedChunk[] = [];
  for (const c of chunks) {
    const entry = entryById.get(c.entryId);
    if (!entry) continue;
    const cVec = (c.embedding as Record<string, number>) ?? {};
    const cNorm = parseFloat((c.norm as string) || "0");
    const score = cosine(q, { vec: cVec, norm: cNorm, tokens: [] });
    if (score > 0) scored.push({ chunk: c, entry, score });
  }
  scored.sort((a, b) => b.score - a.score);
  const seenEntries = new Set<number>();
  const diversified: RetrievedChunk[] = [];
  for (const s of scored) {
    if (diversified.length >= k) break;
    if (seenEntries.has(s.entry.id) && diversified.length < k) {
      continue;
    }
    diversified.push(s);
    seenEntries.add(s.entry.id);
  }
  if (diversified.length < k) {
    for (const s of scored) {
      if (diversified.length >= k) break;
      if (!diversified.includes(s)) diversified.push(s);
    }
  }
  return diversified;
}

export async function sampleDiverseByTags(
  tags: string[],
  perTag: number,
): Promise<KnowledgeBaseEntry[]> {
  if (tags.length === 0) return [];
  const all = await db.select().from(knowledgeBaseTable);
  const tagSet = new Set(tags);
  const buckets = new Map<string, KnowledgeBaseEntry[]>();
  for (const e of all) {
    const eTags = ((e.tags as unknown) as string[]) ?? [];
    for (const t of eTags) {
      if (!tagSet.has(t)) continue;
      if (!buckets.has(t)) buckets.set(t, []);
      buckets.get(t)!.push(e);
    }
  }
  const picked = new Map<number, KnowledgeBaseEntry>();
  for (const t of tags) {
    const bucket = buckets.get(t) ?? [];
    const seed = hashStr(t);
    const shuffled = deterministicShuffle(bucket, seed);
    for (let i = 0; i < Math.min(perTag, shuffled.length); i++) {
      const e = shuffled[i]!;
      if (!picked.has(e.id)) picked.set(e.id, e);
    }
  }
  return Array.from(picked.values());
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deterministicShuffle<T>(arr: T[], seed: number): T[] {
  const out = arr.slice();
  let s = seed || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

export interface KbContextOptions {
  query: string;
  taxonomyTags: string[];
  semanticK?: number;
  hookBankPerTag?: number;
}

export interface KbDebugChunk {
  entryId: number;
  entryTitle: string;
  entryType: string;
  chunkIndex: number;
  score: number;
  preview: string;
}

export interface KbDebugTagEntry {
  entryId: number;
  entryTitle: string;
  entryType: string;
  tags: string[];
}

export interface KbContextResult {
  text: string;
  debug: {
    query: string;
    queryTokens: string[];
    requestedTags: string[];
    semantic: KbDebugChunk[];
    tagSampled: KbDebugTagEntry[];
    totalEntries: number;
    totalChunks: number;
  };
}

export async function getKbContext(opts: KbContextOptions): Promise<KbContextResult> {
  const { query, taxonomyTags, semanticK = 5, hookBankPerTag = 2 } = opts;
  const sections: string[] = [];

  const semantic = query.trim() ? await retrieveSemantic(query, semanticK) : [];
  if (semantic.length > 0) {
    sections.push(
      "## Semantically retrieved passages\n" +
        semantic
          .map((s, i) => `### [${i + 1}] ${s.entry.title} (${s.entry.type}) — score ${s.score.toFixed(2)}\n${s.chunk.text}`)
          .join("\n\n"),
    );
  }

  const normalizedTags = Array.from(
    new Set(
      taxonomyTags
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t.length > 0),
    ),
  );
  const tagSamples = await sampleDiverseByTags(normalizedTags, hookBankPerTag);
  const semanticEntryIds = new Set(semantic.map((s) => s.entry.id));
  const fresh = tagSamples.filter((e) => !semanticEntryIds.has(e.id));
  if (fresh.length > 0) {
    sections.push(
      "## Tagged reference bank (matched on platform / format / niche)\n" +
        fresh
          .map((e) => `### ${e.title} (${e.type}) [tags: ${(((e.tags as unknown) as string[]) ?? []).join(", ")}]\n${e.body}`)
          .join("\n\n"),
    );
  }

  const totalEntries = (await db.select().from(knowledgeBaseTable)).length;
  const totalChunks = (await db.select().from(kbChunksTable)).length;

  return {
    text: sections.join("\n\n"),
    debug: {
      query,
      queryTokens: tokenize(query),
      requestedTags: normalizedTags,
      semantic: semantic.map((s) => ({
        entryId: s.entry.id,
        entryTitle: s.entry.title,
        entryType: s.entry.type,
        chunkIndex: s.chunk.chunkIndex,
        score: s.score,
        preview: s.chunk.text.slice(0, 400),
      })),
      tagSampled: fresh.map((e) => ({
        entryId: e.id,
        entryTitle: e.title,
        entryType: e.type,
        tags: ((e.tags as unknown) as string[]) ?? [],
      })),
      totalEntries,
      totalChunks,
    },
  };
}

export async function parseFileBuffer(filename: string, buffer: Buffer): Promise<string> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".txt") || lower.endsWith(".md")) {
    return buffer.toString("utf8");
  }
  if (lower.endsWith(".pdf")) {
    // @ts-expect-error - pdf-parse internal entry has no types; bypass debug auto-run in index.js
    const mod = (await import("pdf-parse/lib/pdf-parse.js")) as {
      default: (b: Buffer) => Promise<{ text: string }>;
    };
    const result = await mod.default(buffer);
    return result.text;
  }
  if (lower.endsWith(".docx")) {
    const mod = (await import("mammoth")) as unknown as {
      extractRawText: (input: { buffer: Buffer }) => Promise<{ value: string }>;
    };
    const result = await mod.extractRawText({ buffer });
    return result.value;
  }
  throw new Error(`Unsupported file type: ${filename}`);
}
