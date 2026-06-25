import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

/**
 * Controllable mock state for the api-client-react hooks. Defined via vi.hoisted
 * so the vi.mock factory (which is hoisted to the top of the module) can close
 * over it. Each test tweaks these fields before rendering.
 */
const h = vi.hoisted(() => {
  return {
    me: undefined as unknown,
    schemas: undefined as unknown,
    contentProfile: undefined as unknown,
    createFn: undefined as undefined | ((vars: unknown) => Promise<unknown>),
    clarifyFn: undefined as undefined | ((vars: unknown) => Promise<unknown>),
    refineFn: undefined as undefined | ((vars: unknown) => Promise<unknown>),
    updateFn: undefined as undefined | ((vars: unknown) => Promise<unknown>),
  };
});

vi.mock("@workspace/api-client-react", async () => {
  const rq = await import("@tanstack/react-query");
  class ApiError extends Error {
    status: number;
    data: unknown;
    constructor(status: number, data?: unknown) {
      super(`ApiError ${status}`);
      this.status = status;
      this.data = data;
    }
  }
  return {
    CreateGenerationBodyMode: {
      hook: "hook",
      hook_script: "hook_script",
      hook_script_adcopy: "hook_script_adcopy",
      script: "script",
      adcopy: "adcopy",
    },
    RefineGenerationBodyComponent: {
      hook: "hook",
      script: "script",
      adcopy: "adcopy",
    },
    ApiError,
    getListGenerationsQueryKey: () => ["generations"],
    getGetGenerationQueryKey: (id: number) => ["generation", id],
    useGetMe: () => ({ data: h.me }),
    useGetContentProfile: () => ({ data: h.contentProfile }),
    useGetPublicFormSchemas: () => ({ data: h.schemas }),
    useCreateGeneration: () =>
      rq.useMutation({ mutationFn: (vars: unknown) => h.createFn!(vars) }),
    useUpdateGenerationVariations: () =>
      rq.useMutation({ mutationFn: (vars: unknown) => h.updateFn!(vars) }),
    useRefineGenerationVariation: () =>
      rq.useMutation({ mutationFn: (vars: unknown) => h.refineFn!(vars) }),
    useClarifyGeneration: () =>
      rq.useMutation({ mutationFn: (vars: unknown) => h.clarifyFn!(vars) }),
  };
});

const toastSpy = vi.fn();
vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: toastSpy }),
}));

import Generate from "./generate";

function renderGenerate() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <Generate />
    </QueryClientProvider>,
  );
}

function makeOutput(opts?: {
  hooks?: string[];
  scripts?: string[];
  adCopy?: string[];
  adCopyHeadlines?: Array<string | null>;
}) {
  return {
    hooks: opts?.hooks ?? ["Hook one", "Hook two", "Hook three"],
    scripts: opts?.scripts ?? ["Script one", "Script two", "Script three"],
    adCopy: opts?.adCopy,
    adCopyHeadlines: opts?.adCopyHeadlines,
  };
}

/** A promise we can resolve on demand, to hold a mutation in its pending state. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => {
  toastSpy.mockReset();
  h.me = { quota: { canGenerate: true, blockReason: null, upgradeUrl: "https://example.com" } };
  h.schemas = { generation: [] };
  h.contentProfile = { services: [] };
  h.createFn = vi.fn(async () => ({ id: 1, output: makeOutput() }));
  h.clarifyFn = vi.fn(async () => ({ questions: [] }));
  h.refineFn = vi.fn(async () => ({ id: 1, output: makeOutput() }));
  h.updateFn = vi.fn(async () => ({ id: 1, output: makeOutput() }));
});

/** Fill the required topic field so the form passes zod validation. */
async function fillTopic(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByTestId("input-topic"), "Saving money on taxes");
  await user.selectOptions(screen.getByTestId("select-platform"), "tiktok");
}

describe("Create page – results-pane render precedence", () => {
  it("shows the empty state before any generation", () => {
    renderGenerate();
    expect(screen.getByText(/will appear here/i)).toBeInTheDocument();
    expect(screen.queryByText("Your results")).not.toBeInTheDocument();
  });

  it("shows the loading panel while a generation is pending", async () => {
    const d = deferred<{ id: number; output: ReturnType<typeof makeOutput> }>();
    h.createFn = vi.fn(() => d.promise);
    const user = userEvent.setup();
    renderGenerate();
    await fillTopic(user);
    await user.click(screen.getByTestId("button-generate"));

    expect(await screen.findByText(/Drafting your content/i)).toBeInTheDocument();
    expect(screen.queryByText("Your results")).not.toBeInTheDocument();

    d.resolve({ id: 1, output: makeOutput() });
    expect(await screen.findByText("Your results")).toBeInTheDocument();
  });

  it("shows the real results card after a successful generation", async () => {
    const user = userEvent.setup();
    renderGenerate();
    await fillTopic(user);
    await user.click(screen.getByTestId("button-generate"));

    expect(await screen.findByText("Your results")).toBeInTheDocument();
    expect(screen.getByTestId("tab-hooks")).toBeInTheDocument();
    expect(screen.getByText("Hook one")).toBeInTheDocument();
    expect(screen.queryByText(/will appear here/i)).not.toBeInTheDocument();
  });

  it("shows the 'mode switched' panel when the mode changes after generating", async () => {
    const user = userEvent.setup();
    renderGenerate();
    await fillTopic(user);
    await user.click(screen.getByTestId("button-generate"));
    expect(await screen.findByText("Your results")).toBeInTheDocument();

    // Switch from the default (Hooks + Script) to Hooks.
    await user.click(screen.getByTestId("button-mode-hook"));

    expect(await screen.findByText(/You switched to/i)).toBeInTheDocument();
    expect(screen.getByTestId("button-generate-switched")).toBeInTheDocument();
    expect(screen.queryByText("Your results")).not.toBeInTheDocument();

    // Generating from the switched panel restores the results card.
    await user.click(screen.getByTestId("button-generate-switched"));
    expect(await screen.findByText("Your results")).toBeInTheDocument();
  });
});

describe("Create page – Ad Copy transcript field", () => {
  it("shows the transcript field only when the ad format is Video", async () => {
    const user = userEvent.setup();
    renderGenerate();
    // Open advanced options so the (conditional) transcript field can render.
    await user.click(screen.getByText("Advanced options"));
    await user.click(screen.getByTestId("button-mode-adcopy"));

    // No format chosen yet: transcript is hidden for Ad Copy.
    expect(screen.queryByTestId("textarea-transcript")).not.toBeInTheDocument();

    // Image / carousel formats keep it hidden.
    await user.selectOptions(screen.getByTestId("select-format"), "image");
    expect(screen.queryByTestId("textarea-transcript")).not.toBeInTheDocument();

    // Video reveals it with the recommended helper text.
    await user.selectOptions(screen.getByTestId("select-format"), "video");
    expect(await screen.findByTestId("textarea-transcript")).toBeVisible();
    expect(
      screen.getByText(/paste your video transcript so the ad copy matches your video/i),
    ).toBeInTheDocument();
  });

  it("generates Ad Copy without any source material", async () => {
    const user = userEvent.setup();
    renderGenerate();
    await fillTopic(user);
    await user.click(screen.getByTestId("button-mode-adcopy"));
    await user.selectOptions(screen.getByTestId("select-format"), "image");
    await user.click(screen.getByTestId("button-generate"));

    await waitFor(() => expect(h.createFn).toHaveBeenCalledTimes(1));
  });

  it("includes the transcript in the payload when provided for a Video ad", async () => {
    const user = userEvent.setup();
    renderGenerate();
    await fillTopic(user);
    await user.click(screen.getByTestId("button-mode-adcopy"));
    await user.selectOptions(screen.getByTestId("select-format"), "video");
    await user.type(
      await screen.findByTestId("textarea-transcript"),
      "Here is a transcript to write ad copy from.",
    );
    await user.click(screen.getByTestId("button-generate"));

    await waitFor(() => expect(h.createFn).toHaveBeenCalledTimes(1));
    const vars = (h.createFn as ReturnType<typeof vi.fn>).mock.calls[0][0] as {
      data: { inputs: { transcript?: string } };
    };
    expect(vars.data.inputs.transcript).toBe("Here is a transcript to write ad copy from.");
  });
});

describe("Create page – Start over", () => {
  it("clears the form and results", async () => {
    const user = userEvent.setup();
    renderGenerate();
    const topic = screen.getByTestId("input-topic") as HTMLTextAreaElement;
    await user.type(topic, "Saving money on taxes");
    await user.selectOptions(screen.getByTestId("select-platform"), "tiktok");
    await user.click(screen.getByTestId("button-generate"));
    expect(await screen.findByText("Your results")).toBeInTheDocument();

    await user.click(screen.getByTestId("button-start-over"));

    expect(screen.queryByText("Your results")).not.toBeInTheDocument();
    expect(screen.getByText(/will appear here/i)).toBeInTheDocument();
    expect((screen.getByTestId("input-topic") as HTMLTextAreaElement).value).toBe("");
  });
});

describe("Create page – existing flows (regression)", () => {
  it("regenerates using the same inputs", async () => {
    const user = userEvent.setup();
    renderGenerate();
    await fillTopic(user);
    await user.click(screen.getByTestId("button-generate"));
    expect(await screen.findByText("Your results")).toBeInTheDocument();
    expect(h.createFn).toHaveBeenCalledTimes(1);

    await user.click(screen.getByTestId("button-regenerate"));
    await waitFor(() => expect(h.createFn).toHaveBeenCalledTimes(2));
  });

  it("adds more variations and persists them", async () => {
    const user = userEvent.setup();
    h.createFn = vi
      .fn()
      .mockResolvedValueOnce({ id: 7, output: makeOutput() })
      .mockResolvedValueOnce({ id: 7, output: makeOutput({ hooks: ["Hook four"], scripts: ["Script four"] }) });
    renderGenerate();
    await fillTopic(user);
    await user.click(screen.getByTestId("button-generate"));
    expect(await screen.findByText("Your results")).toBeInTheDocument();

    await user.click(screen.getByTestId("button-more-variations"));

    await waitFor(() => expect(h.createFn).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(h.updateFn).toHaveBeenCalledTimes(1));
  });

  it("saves an edited ad-copy body and headline in a single update", async () => {
    const user = userEvent.setup();
    h.createFn = vi.fn(async () => ({
      id: 9,
      output: makeOutput({
        hooks: [],
        scripts: [],
        adCopy: ["Body one"],
        adCopyHeadlines: ["Headline one"],
      }),
    }));
    renderGenerate();
    await fillTopic(user);
    await user.click(screen.getByTestId("button-generate"));
    expect(await screen.findByText("Your results")).toBeInTheDocument();

    // The ad-copy variation shows both its body and its headline.
    expect(screen.getByText("Body one")).toBeInTheDocument();
    expect(screen.getByText("Headline one")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /edit/i }));
    const body = screen.getByDisplayValue("Body one");
    await user.clear(body);
    await user.type(body, "Body edited");
    const headline = screen.getByTestId("input-headline-adCopy-0");
    await user.clear(headline);
    await user.type(headline, "Headline edited");
    await user.click(screen.getByTestId("button-save-adCopy-0"));

    await waitFor(() => expect(h.updateFn).toHaveBeenCalledTimes(1));
    const arg = (h.updateFn as ReturnType<typeof vi.fn>).mock.calls[0][0] as {
      data: { output: { adCopy: string[]; adCopyHeadlines: Array<string | null> } };
    };
    expect(arg.data.output.adCopy[0]).toBe("Body edited");
    expect(arg.data.output.adCopyHeadlines[0]).toBe("Headline edited");
  });

  it("runs the ask-me-first clarify flow before generating", async () => {
    const user = userEvent.setup();
    h.clarifyFn = vi.fn(async () => ({
      questions: [
        { id: "q1", question: "Who is the audience?", type: "text", options: [] },
      ],
    }));
    renderGenerate();
    await fillTopic(user);

    await user.click(screen.getByTestId("toggle-ask-first"));
    await user.click(screen.getByTestId("button-generate"));

    expect(await screen.findByTestId("clarify-panel")).toBeInTheDocument();
    await waitFor(() => expect(h.clarifyFn).toHaveBeenCalledTimes(1));
    expect(h.createFn).not.toHaveBeenCalled();

    await user.type(screen.getByTestId("clarify-input-0"), "Small business owners");
    await user.click(screen.getByTestId("button-clarify-continue"));

    expect(await screen.findByText("Your results")).toBeInTheDocument();
    await waitFor(() => expect(h.createFn).toHaveBeenCalledTimes(1));
  });
});

describe("Create page – new inputs payload", () => {
  it("sends the platform key and combines selected service with typed free text", async () => {
    h.contentProfile = { services: ["Window Cleaning", "Gutter Repair"] };
    const user = userEvent.setup();
    renderGenerate();
    await fillTopic(user);
    await user.selectOptions(screen.getByTestId("select-service"), "Window Cleaning");
    await user.type(screen.getByTestId("input-service-text"), "spring promo");
    await user.click(screen.getByTestId("button-generate"));

    await waitFor(() => expect(h.createFn).toHaveBeenCalledTimes(1));
    const arg = (h.createFn as ReturnType<typeof vi.fn>).mock.calls[0][0] as {
      data: { inputs: { platform?: string; service?: string } };
    };
    expect(arg.data.inputs.platform).toBe("tiktok");
    expect(arg.data.inputs.service).toBe("Window Cleaning; spring promo");
  });

  it("blocks generation until a platform is chosen", async () => {
    const user = userEvent.setup();
    renderGenerate();
    await user.type(screen.getByTestId("input-topic"), "Saving money on taxes");
    await user.click(screen.getByTestId("button-generate"));

    expect(await screen.findByText(/Choose a platform to continue/i)).toBeInTheDocument();
    expect(h.createFn).not.toHaveBeenCalled();
  });
});
