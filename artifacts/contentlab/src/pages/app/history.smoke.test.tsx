import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/**
 * Render smoke test for the History page. Guards against the HeroUI/react-aria
 * "cannot be rendered outside a collection" crash by mounting the real Table and
 * Select components with mocked data hooks.
 */
const h = vi.hoisted(() => {
  return {
    generations: [] as unknown[],
  };
});

vi.mock("@workspace/api-client-react", () => {
  return {
    getListGenerationsQueryKey: () => ["generations"],
    useListGenerations: () => ({ data: h.generations, isLoading: false }),
    useDeleteGeneration: () => ({ mutate: vi.fn(), isPending: false }),
    useUpdateGenerationVariations: () => ({ mutateAsync: vi.fn(), isPending: false }),
  };
});

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

import History from "./history";

function makeGen(id: number, createdAt: string, overrides?: Record<string, unknown>) {
  return {
    id,
    mode: "hook",
    createdAt,
    variations: 3,
    inputs: { topic: `Topic ${id}`, service: "coaching", platform: "tiktok" },
    output: { hooks: ["a", "b", "c"], scripts: [], adCopy: [] },
    ...overrides,
  };
}

function renderHistory() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <History />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  h.generations = [];
});

describe("History page – render smoke", () => {
  it("renders grouped tables without crashing when generations span buckets", () => {
    const now = new Date();
    const daysAgo = (n: number) =>
      new Date(now.getTime() - n * 24 * 60 * 60 * 1000).toISOString();
    h.generations = [
      makeGen(1, now.toISOString()),
      makeGen(2, daysAgo(1)),
      makeGen(3, daysAgo(20), {
        output: { hooks: [], scripts: ["s"], adCopy: [] },
      }),
    ];

    expect(() => renderHistory()).not.toThrow();
    expect(screen.getByTestId("row-generation-1")).toBeTruthy();
    expect(screen.getByTestId("row-generation-2")).toBeTruthy();
    expect(screen.getByTestId("row-generation-3")).toBeTruthy();
  });

  it("renders the empty state without crashing when there are no generations", () => {
    h.generations = [];
    expect(() => renderHistory()).not.toThrow();
  });
});
