import { describe, it, expect } from "vitest";
import {
  filterGenerations,
  getOutputTypes,
  getTypeLabel,
  getDateBucket,
  matchesDatePreset,
  DEFAULT_FILTERS,
  type HistoryFilters,
} from "./history";
import type { Generation } from "@workspace/api-client-react";

function makeGen(overrides: Partial<Generation> = {}): Generation {
  return {
    id: 1,
    userId: 1,
    mode: "hook",
    variations: 3,
    inputs: { topic: "Sample topic" },
    output: { hooks: ["a", "b"] },
    createdAt: new Date("2026-06-25T10:00:00Z"),
    ...overrides,
  } as Generation;
}

describe("getOutputTypes / getTypeLabel", () => {
  it("derives output types from present arrays", () => {
    const gen = makeGen({
      output: { hooks: ["x"], scripts: ["y"], adCopy: [] },
    });
    expect(getOutputTypes(gen)).toEqual(["hooks", "scripts"]);
    expect(getTypeLabel(gen)).toBe("Hooks + Scripts");
  });

  it("falls back to a friendly mode label when no output", () => {
    const gen = makeGen({ mode: "hook_script", output: {} });
    expect(getOutputTypes(gen)).toEqual([]);
    expect(getTypeLabel(gen)).toBe("Hook script");
  });
});

describe("getDateBucket", () => {
  const now = new Date("2026-06-25T12:00:00");
  it("buckets today", () => {
    expect(getDateBucket(new Date("2026-06-25T08:00:00"), now)).toBe("Today");
  });
  it("buckets yesterday", () => {
    expect(getDateBucket(new Date("2026-06-24T08:00:00"), now)).toBe(
      "Yesterday",
    );
  });
  it("buckets older", () => {
    expect(getDateBucket(new Date("2026-01-01T08:00:00"), now)).toBe("Older");
  });
});

describe("matchesDatePreset", () => {
  const now = new Date("2026-06-25T12:00:00");
  it("today only matches today", () => {
    expect(matchesDatePreset(new Date("2026-06-25T01:00:00"), "today", now)).toBe(
      true,
    );
    expect(matchesDatePreset(new Date("2026-06-24T01:00:00"), "today", now)).toBe(
      false,
    );
  });
  it("7d matches within the last week", () => {
    expect(matchesDatePreset(new Date("2026-06-20T12:00:00"), "7d", now)).toBe(
      true,
    );
    expect(matchesDatePreset(new Date("2026-06-10T12:00:00"), "7d", now)).toBe(
      false,
    );
  });
  it("all matches everything", () => {
    expect(matchesDatePreset(new Date("2020-01-01"), "all", now)).toBe(true);
  });
});

describe("filterGenerations", () => {
  const now = new Date("2026-06-25T12:00:00");
  const gens: Generation[] = [
    makeGen({
      id: 1,
      inputs: { topic: "Best coffee in town", service: "Cafe", platform: "tiktok" },
      output: { hooks: ["h"] },
      createdAt: new Date("2026-06-25T09:00:00"),
    }),
    makeGen({
      id: 2,
      inputs: { topic: "Gym routine tips", service: "Fitness", platform: "instagram" },
      output: { scripts: ["s"] },
      createdAt: new Date("2026-06-24T09:00:00"),
    }),
    makeGen({
      id: 3,
      inputs: { topic: "Coffee subscription", service: "Cafe", platform: "youtube" },
      output: { adCopy: ["ad"] },
      createdAt: new Date("2026-05-01T09:00:00"),
    }),
  ];

  it("returns all with default filters", () => {
    expect(filterGenerations(gens, DEFAULT_FILTERS, now)).toHaveLength(3);
  });

  it("filters by keyword on topic (case-insensitive)", () => {
    const f: HistoryFilters = { ...DEFAULT_FILTERS, query: "coffee" };
    const result = filterGenerations(gens, f, now);
    expect(result.map((g) => g.id)).toEqual([1, 3]);
  });

  it("filters by content type", () => {
    const f: HistoryFilters = { ...DEFAULT_FILTERS, type: "scripts" };
    expect(filterGenerations(gens, f, now).map((g) => g.id)).toEqual([2]);
  });

  it("filters by service", () => {
    const f: HistoryFilters = { ...DEFAULT_FILTERS, service: "Cafe" };
    expect(filterGenerations(gens, f, now).map((g) => g.id)).toEqual([1, 3]);
  });

  it("filters by platform", () => {
    const f: HistoryFilters = { ...DEFAULT_FILTERS, platform: "instagram" };
    expect(filterGenerations(gens, f, now).map((g) => g.id)).toEqual([2]);
  });

  it("filters by date preset", () => {
    const f: HistoryFilters = { ...DEFAULT_FILTERS, datePreset: "7d" };
    expect(filterGenerations(gens, f, now).map((g) => g.id)).toEqual([1, 2]);
  });

  it("combines filters", () => {
    const f: HistoryFilters = {
      ...DEFAULT_FILTERS,
      query: "coffee",
      service: "Cafe",
      datePreset: "7d",
    };
    expect(filterGenerations(gens, f, now).map((g) => g.id)).toEqual([1]);
  });
});
