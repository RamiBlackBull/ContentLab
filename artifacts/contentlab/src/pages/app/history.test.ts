import { describe, it, expect } from "vitest";
import {
  filterGenerations,
  getOutputTypes,
  getTypeLabel,
  sortGenerations,
  matchesDatePreset,
  DEFAULT_FILTERS,
  type HistoryFilters,
  type SortState,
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

describe("sortGenerations", () => {
  const gens: Generation[] = [
    makeGen({
      id: 1,
      variations: 2,
      inputs: { topic: "Banana", service: "Cafe", platform: "tiktok" },
      output: { hooks: ["h"] },
      createdAt: new Date("2026-06-20T09:00:00"),
    }),
    makeGen({
      id: 2,
      variations: 5,
      inputs: { topic: "Apple", service: "Fitness", platform: "youtube" },
      output: { scripts: ["s"] },
      createdAt: new Date("2026-06-25T09:00:00"),
    }),
    makeGen({
      id: 3,
      variations: 3,
      inputs: { topic: "Cherry", service: "Cafe", platform: "instagram" },
      output: { adCopy: ["ad"] },
      createdAt: new Date("2026-06-22T09:00:00"),
    }),
  ];

  const ids = (s: SortState) => sortGenerations(gens, s).map((g) => g.id);

  it("sorts by date descending (newest first) by default direction", () => {
    expect(ids({ key: "date", dir: "desc" })).toEqual([2, 3, 1]);
  });

  it("sorts by date ascending", () => {
    expect(ids({ key: "date", dir: "asc" })).toEqual([1, 3, 2]);
  });

  it("sorts by topic alphabetically", () => {
    expect(ids({ key: "topic", dir: "asc" })).toEqual([2, 1, 3]);
    expect(ids({ key: "topic", dir: "desc" })).toEqual([3, 1, 2]);
  });

  it("sorts by variations numerically", () => {
    expect(ids({ key: "variations", dir: "asc" })).toEqual([1, 3, 2]);
  });

  it("does not mutate the input array", () => {
    const before = gens.map((g) => g.id);
    sortGenerations(gens, { key: "topic", dir: "asc" });
    expect(gens.map((g) => g.id)).toEqual(before);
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
