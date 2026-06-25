import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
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
  it("renders one flat table with all rows and pagination controls", () => {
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
    // Exactly one table renders (no per-date-bucket tables).
    expect(screen.getAllByRole("grid")).toHaveLength(1);
    expect(screen.getByTestId("row-generation-1")).toBeTruthy();
    expect(screen.getByTestId("row-generation-2")).toBeTruthy();
    expect(screen.getByTestId("row-generation-3")).toBeTruthy();
    // Pagination controls are present.
    expect(screen.getByTestId("pagination-controls")).toBeTruthy();
    expect(screen.getByTestId("select-page-size")).toBeTruthy();
  });

  it("opens the detail view when a row is clicked", () => {
    h.generations = [
      makeGen(1, new Date().toISOString(), {
        inputs: { topic: "Click me topic", service: "coaching", platform: "tiktok" },
      }),
    ];
    renderHistory();
    fireEvent.click(screen.getByTestId("row-generation-1"));
    expect(screen.getAllByText("Click me topic").length).toBeGreaterThan(1);
  });

  it("opens detail for a row on a later page after paginating", () => {
    const base = Date.now();
    // 60 rows: newest first by createdAt, so ids 1..50 are page 1, 51..60 page 2.
    h.generations = Array.from({ length: 60 }, (_, i) =>
      makeGen(i + 1, new Date(base - (i + 1) * 60000).toISOString()),
    );
    renderHistory();
    // Row 51 is not on page 1.
    expect(screen.queryByTestId("row-generation-51")).toBeNull();
    fireEvent.click(screen.getByTestId("button-next-page"));
    const row51 = screen.getByTestId("row-generation-51");
    fireEvent.click(row51);
    // Detail opens for the correct generation (topic appears in cell + detail).
    expect(screen.getAllByText("Topic 51").length).toBeGreaterThan(1);
  });

  it("renders the empty state without crashing when there are no generations", () => {
    h.generations = [];
    expect(() => renderHistory()).not.toThrow();
  });
});
