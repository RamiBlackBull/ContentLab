import { useState, useRef, useEffect, useMemo } from "react";
import { Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  useGetMe,
  useGetContentProfile,
  useCreateGeneration,
  useUpdateGenerationVariations,
  useRefineGenerationVariation,
  useClarifyGeneration,
  RefineGenerationBodyComponent,
  useGetPublicFormSchemas,
  ApiError,
  getListGenerationsQueryKey,
  getGetGenerationQueryKey,
  CreateGenerationBodyMode,
  ClarifyQuestion,
  GenerationInputs,
  GenerationInputsFormat,
  GenerationInputsPositioning,
  GenerationInputsToneOverride,
  GenerationOutput,
  QuotaError,
  FormField as FormFieldSchema,
} from "@workspace/api-client-react";
import {
  PLATFORM_OPTIONS,
  FORMAT_OPTIONS,
  POSITIONING_OPTIONS,
  TONE_OPTIONS,
  getPlatformCaps,
} from "@workspace/content-options";
import { useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Card,
  Disclosure,
  Modal,
  Spinner,
} from "@heroui/react";
import { useToast } from "@/hooks/use-toast";
import {
  Copy,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Wand2,
  Plus,
  Minus,
  RotateCw,
  ChevronDown,
  FileText,
  Megaphone,
  Zap,
  Edit2,
  X,
} from "lucide-react";

const formSchema = z.object({
  topic: z.string().min(3, "Topic must be at least 3 characters"),
  audience: z.string().optional(),
  platform: z.string().optional(),
  length: z.string().optional(),
  cta: z.string().optional(),
  transcript: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

const MODES = [
  { id: CreateGenerationBodyMode.hook, label: "Hooks", icon: Zap },
  { id: CreateGenerationBodyMode.hook_script, label: "Hooks + Script", icon: Sparkles },
  { id: CreateGenerationBodyMode.hook_script_adcopy, label: "Full Pack", icon: Wand2 },
  { id: CreateGenerationBodyMode.script, label: "Script", icon: FileText },
  { id: CreateGenerationBodyMode.adcopy, label: "Ad Copy", icon: Megaphone },
];

const LENGTHS = ["Short", "Medium", "Long"];

export default function Generate() {
  const { data: me } = useGetMe();
  const { data: schemas } = useGetPublicFormSchemas();
  const createGeneration = useCreateGeneration();
  const updateGeneration = useUpdateGenerationVariations();
  const refineVariation = useRefineGenerationVariation();
  const clarifyGeneration = useClarifyGeneration();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: contentProfile } = useGetContentProfile();
  const profileServices = (contentProfile?.services ?? []).filter((s) => s.trim() !== "");
  const genFields = (schemas?.generation ?? [])
    .filter((f) => f.id !== "industry")
    .slice()
    .sort((a, b) => a.order - b.order);
  const [extras, setExtras] = useState<Record<string, string>>({});
  const setExtra = (id: string, val: string) =>
    setExtras((prev) => ({ ...prev, [id]: val }));

  const [mode, setMode] = useState<CreateGenerationBodyMode>(CreateGenerationBodyMode.hook_script);
  const [variations, setVariations] = useState(3);
  const [generatedOutput, setGeneratedOutput] = useState<GenerationOutput | null>(null);
  const [generationId, setGenerationId] = useState<number | null>(null);
  const [resultsMode, setResultsMode] = useState<CreateGenerationBodyMode | null>(null);
  const [resultsPlatform, setResultsPlatform] = useState<string | null>(null);
  const lastInputsRef = useRef<{ mode: CreateGenerationBodyMode; inputs: GenerationInputs } | null>(null);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [upgradeReason, setUpgradeReason] = useState("");
  const resultsTopRef = useRef<HTMLDivElement>(null);

  // Source material ("Advanced options") expansion + inline validation
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [transcriptError, setTranscriptError] = useState(false);
  const transcriptRef = useRef<HTMLTextAreaElement>(null);
  const modeNeedsSource = mode === CreateGenerationBodyMode.adcopy;

  // "Ask me first" clarifying-questions flow
  const [askFirst, setAskFirst] = useState(false);
  const [clarifyQuestions, setClarifyQuestions] = useState<ClarifyQuestion[] | null>(null);
  const [clarifyAnswers, setClarifyAnswers] = useState<Record<string, string>>({});
  const [clarifyOtherToggles, setClarifyOtherToggles] = useState<Record<string, boolean>>({});
  const pendingBriefRef = useRef<{ mode: CreateGenerationBodyMode; inputs: GenerationInputs } | null>(null);

  // Create-tab inputs (platform required; the rest optional)
  const [platformError, setPlatformError] = useState(false);
  const [serviceSelect, setServiceSelect] = useState("");
  const [serviceText, setServiceText] = useState("");
  const [positioning, setPositioning] = useState("");
  const [toneOverride, setToneOverride] = useState("");
  const [adFormat, setAdFormat] = useState("");
  const [formatError, setFormatError] = useState(false);
  const [emojis, setEmojis] = useState(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      topic: "",
      audience: "",
      platform: "",
      length: "Short",
      cta: "",
      transcript: "",
    },
  });

  const { register, handleSubmit, watch, setValue, formState: { errors } } = form;

  const runGenerate = (
    targetMode: CreateGenerationBodyMode,
    inputs: GenerationInputs,
  ) => {
    lastInputsRef.current = { mode: targetMode, inputs };
    createGeneration.mutate(
      { data: { mode: targetMode, variations, inputs } },
      {
        onSuccess: (res) => {
          setGeneratedOutput(res.output);
          setGenerationId(res.id);
          setResultsMode(targetMode);
          setResultsPlatform(inputs.platform ?? null);
          setClarifyQuestions(null);
          setClarifyAnswers({});
          setClarifyOtherToggles({});
          pendingBriefRef.current = null;
          queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() });
          setTimeout(() => {
            resultsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 80);
        },
        onError: (err) => {
          if (err instanceof ApiError && err.status === 402) {
            const data = err.data as QuotaError | undefined;
            setUpgradeReason(
              data?.reason === "trial_expired"
                ? "Your trial has expired."
                : "You have reached your daily generation limit.",
            );
            setUpgradeOpen(true);
          } else {
            toast({
              variant: "destructive",
              title: "Generation failed",
              description: (err instanceof Error ? err.message : null) || "An error occurred.",
            });
          }
        },
      },
    );
  };

  const onSubmit = (values: FormValues) => {
    const platformValue = (values.platform ?? "").trim();
    if (!platformValue) {
      setPlatformError(true);
      toast({ variant: "destructive", title: "Pick a platform to continue" });
      return;
    }
    if (mode === CreateGenerationBodyMode.adcopy && !(values.transcript ?? "").trim()) {
      setAdvancedOpen(true);
      setTranscriptError(true);
      setTimeout(() => {
        transcriptRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        transcriptRef.current?.focus();
      }, 80);
      return;
    }
    if (mode === CreateGenerationBodyMode.adcopy && !adFormat) {
      setFormatError(true);
      toast({ variant: "destructive", title: "Pick an ad format to continue" });
      return;
    }
    for (const f of genFields) {
      if (f.required && !(extras[f.id] ?? "").trim()) {
        toast({ variant: "destructive", title: `${f.label} is required` });
        return;
      }
    }
    const inputs: GenerationInputs = { topic: values.topic };
    if (values.audience) inputs.audience = values.audience;
    inputs.platform = platformValue;
    const serviceParts = [serviceSelect.trim(), serviceText.trim()].filter(Boolean);
    if (serviceParts.length) inputs.service = serviceParts.join("; ");
    if (positioning) inputs.positioning = positioning as GenerationInputsPositioning;
    if (toneOverride) inputs.toneOverride = toneOverride as GenerationInputsToneOverride;
    if (mode === CreateGenerationBodyMode.adcopy) {
      inputs.format = adFormat as GenerationInputsFormat;
      inputs.emojis = emojis;
    }
    if (values.length) inputs.length = values.length;
    if (values.cta) inputs.cta = values.cta;
    if (values.transcript) inputs.transcript = values.transcript;
    const extrasFiltered = Object.fromEntries(
      Object.entries(extras).filter(([, v]) => v && v.trim() !== ""),
    );
    if (Object.keys(extrasFiltered).length) inputs.extras = extrasFiltered;

    if (askFirst) {
      pendingBriefRef.current = { mode, inputs };
      setGeneratedOutput(null);
      setClarifyQuestions(null);
      setClarifyAnswers({});
      setClarifyOtherToggles({});
      clarifyGeneration.mutate(
        { data: { mode, inputs } },
        {
          onSuccess: (res) => {
            const qs = Array.isArray(res.questions) ? res.questions : [];
            if (qs.length === 0) {
              pendingBriefRef.current = null;
              runGenerate(mode, inputs);
              return;
            }
            setClarifyQuestions(qs);
            setTimeout(() => {
              resultsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
            }, 80);
          },
          onError: () => {
            pendingBriefRef.current = null;
            toast({
              title: "Skipping questions",
              description: "Could not load questions, generating with what you have.",
            });
            runGenerate(mode, inputs);
          },
        },
      );
      return;
    }

    runGenerate(mode, inputs);
  };

  const submitClarifyAnswers = (skip: boolean) => {
    const brief = pendingBriefRef.current;
    if (!brief) return;
    let inputs = brief.inputs;
    if (!skip && clarifyQuestions) {
      const qa: Array<{ question: string; answer: string }> = [];
      for (const q of clarifyQuestions) {
        const ans = (clarifyAnswers[q.id] ?? "").trim();
        if (ans) qa.push({ question: q.question, answer: ans });
      }
      if (qa.length) inputs = { ...brief.inputs, clarifyAnswers: qa };
    }
    setClarifyQuestions(null);
    setClarifyAnswers({});
    setClarifyOtherToggles({});
    pendingBriefRef.current = null;
    runGenerate(brief.mode, inputs);
  };

  const cancelClarify = () => {
    setClarifyQuestions(null);
    setClarifyAnswers({});
    setClarifyOtherToggles({});
    pendingBriefRef.current = null;
  };

  const handleModeChange = (next: CreateGenerationBodyMode) => {
    if (next === mode) return;
    setMode(next);
    setTranscriptError(false);
    // Surface the required source field as soon as a source-needing mode is picked.
    if (next === CreateGenerationBodyMode.adcopy) setAdvancedOpen(true);
  };

  const handleStartOver = () => {
    form.reset({
      topic: "",
      audience: "",
      platform: "",
      length: "Short",
      cta: "",
      transcript: "",
    });
    setExtras({});
    setVariations(3);
    setGeneratedOutput(null);
    setGenerationId(null);
    setResultsMode(null);
    setResultsPlatform(null);
    lastInputsRef.current = null;
    setVariationIdx({});
    setTranscriptError(false);
    setAdvancedOpen(false);
    setPlatformError(false);
    setServiceSelect("");
    setServiceText("");
    setPositioning("");
    setToneOverride("");
    setAdFormat("");
    setFormatError(false);
    setEmojis(false);
    cancelClarify();
  };

  const handleMoreVariations = () => {
    const last = lastInputsRef.current;
    if (!last || !generatedOutput || !generationId) return;
    const currentMax = Math.max(
      generatedOutput.hooks?.length ?? 0,
      generatedOutput.scripts?.length ?? 0,
      generatedOutput.adCopy?.length ?? 0,
    );
    const room = Math.max(0, 5 - currentMax);
    if (room === 0) {
      toast({ variant: "destructive", title: "Maximum reached", description: "Each category is capped at 5 variations." });
      return;
    }
    const want = Math.min(2, room);
    createGeneration.mutate(
      { data: { mode: last.mode, variations: want, inputs: last.inputs } },
      {
        onSuccess: (res) => {
          const mergedAdCopy = [
            ...(generatedOutput.adCopy ?? []),
            ...(res.output.adCopy ?? []),
          ].slice(0, 5);
          const mergedHeadlines = [
            ...(generatedOutput.adCopyHeadlines ?? []),
            ...(res.output.adCopyHeadlines ?? []),
          ].slice(0, 5);
          const merged: GenerationOutput = {
            hooks: [...(generatedOutput.hooks ?? []), ...(res.output.hooks ?? [])].slice(0, 5),
            scripts: [...(generatedOutput.scripts ?? []), ...(res.output.scripts ?? [])].slice(0, 5),
            adCopy: mergedAdCopy,
          };
          // Keep headline alignment with the body array when any headline exists.
          if (mergedHeadlines.some((h) => h != null)) {
            merged.adCopyHeadlines = mergedHeadlines;
          }
          setGeneratedOutput(merged);
          updateGeneration.mutate(
            { id: generationId, data: { output: merged } },
            { onSuccess: () => queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() }) },
          );
          toast({ title: `Added ${want} variation${want === 1 ? "" : "s"}` });
        },
        onError: (err) => {
          if (err instanceof ApiError && err.status === 402) {
            const data = err.data as QuotaError | undefined;
            setUpgradeReason(
              data?.reason === "trial_expired"
                ? "Your trial has expired."
                : "You have reached your daily generation limit.",
            );
            setUpgradeOpen(true);
          } else {
            toast({
              variant: "destructive",
              title: "More variations failed",
              description: (err instanceof Error ? err.message : null) || "An error occurred.",
            });
          }
        },
      },
    );
  };

  const isOutputAtCap = (out: GenerationOutput): boolean =>
    Math.max(out.hooks?.length ?? 0, out.scripts?.length ?? 0, out.adCopy?.length ?? 0) >= 5;

  const handleCopy = (text: string, label: string, idx: number) => {
    navigator.clipboard.writeText(text);
    toast({ title: "Copied", description: `${label} #${idx + 1} copied` });
  };

  const handleRefine = (
    type: keyof GenerationOutput,
    idx: number,
    instruction: string,
  ): Promise<void> => {
    return new Promise((resolve) => {
      if (!generationId) {
        toast({ variant: "destructive", title: "Nothing to refine yet" });
        resolve();
        return;
      }
      const component =
        type === "hooks"
          ? RefineGenerationBodyComponent.hook
          : type === "scripts"
            ? RefineGenerationBodyComponent.script
            : RefineGenerationBodyComponent.adcopy;
      refineVariation.mutate(
        { id: generationId, data: { component, index: idx, instruction } },
        {
          onSuccess: (row) => {
            setGeneratedOutput(row.output);
            queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() });
            queryClient.invalidateQueries({ queryKey: getGetGenerationQueryKey(generationId) });
            toast({ title: "Variation refined" });
            resolve();
          },
          onError: (err) => {
            if (err instanceof ApiError && err.status === 402) {
              const data = err.data as QuotaError | undefined;
              setUpgradeReason(
                data?.reason === "trial_expired"
                  ? "Your trial has expired."
                  : "You have reached your daily generation limit.",
              );
              setUpgradeOpen(true);
            } else {
              toast({
                variant: "destructive",
                title: "Refine failed",
                description:
                  (err instanceof Error ? err.message : null) || "An error occurred.",
              });
            }
            resolve();
          },
        },
      );
    });
  };

  const handleSaveEdit = (type: keyof GenerationOutput, idx: number, newText: string) => {
    if (!generatedOutput || !generationId) return;
    const newOutput = { ...generatedOutput };
    if (newOutput[type] && Array.isArray(newOutput[type])) {
      const arr = [...(newOutput[type] as string[])];
      arr[idx] = newText;
      newOutput[type] = arr;
    }
    updateGeneration.mutate(
      { id: generationId, data: { output: newOutput } },
      {
        onSuccess: () => {
          setGeneratedOutput(newOutput);
          queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetGenerationQueryKey(generationId) });
          toast({ title: "Saved" });
        },
        onError: (err) => {
          toast({
            variant: "destructive",
            title: "Save failed",
            description: (err instanceof Error ? err.message : null) || "An error occurred.",
          });
        },
      },
    );
  };

  // Save body and headline together in a single payload so the two writes cannot
  // race and clobber each other (each mutation rebuilds output from the snapshot).
  const handleSaveAdCopyVariation = (idx: number, body: string, headline: string | null) => {
    if (!generatedOutput || !generationId) return;
    const adCopy = [...(generatedOutput.adCopy ?? [])];
    adCopy[idx] = body;
    const newOutput: GenerationOutput = { ...generatedOutput, adCopy };
    if (headline != null) {
      const headlines = [...(generatedOutput.adCopyHeadlines ?? [])];
      while (headlines.length <= idx) headlines.push(null);
      headlines[idx] = headline;
      newOutput.adCopyHeadlines = headlines;
    }
    updateGeneration.mutate(
      { id: generationId, data: { output: newOutput } },
      {
        onSuccess: () => {
          setGeneratedOutput(newOutput);
          queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetGenerationQueryKey(generationId) });
          toast({ title: "Saved" });
        },
        onError: (err) => {
          toast({
            variant: "destructive",
            title: "Save failed",
            description: (err instanceof Error ? err.message : null) || "An error occurred.",
          });
        },
      },
    );
  };

  const canGenerate = me?.quota?.canGenerate ?? true;

  useEffect(() => {
    if (me?.quota && !me.quota.canGenerate && me.quota.blockReason) {
      setUpgradeReason(
        me.quota.blockReason === "trial_expired"
          ? "Your trial has expired."
          : "You have reached your daily generation limit.",
      );
    }
  }, [me]);

  const tabs = useMemo(() => {
    const out = generatedOutput;
    if (!out) return [];
    const list: Array<{ key: keyof GenerationOutput; label: string; items: string[]; icon: typeof Zap }> = [];
    if (out.hooks?.length) list.push({ key: "hooks", label: "Hooks", items: out.hooks, icon: Zap });
    if (out.scripts?.length) list.push({ key: "scripts", label: "Scripts", items: out.scripts, icon: FileText });
    if (out.adCopy?.length) list.push({ key: "adCopy", label: "Ad Copy", items: out.adCopy, icon: Megaphone });
    return list;
  }, [generatedOutput]);

  const [activeTab, setActiveTab] = useState<string>("hooks");
  const [variationIdx, setVariationIdx] = useState<Record<string, number>>({});
  useEffect(() => {
    if (tabs.length && !tabs.find((t) => t.key === activeTab)) {
      setActiveTab(tabs[0].key);
    }
  }, [tabs, activeTab]);
  useEffect(() => {
    // Clamp the per-tab selected variation index if items shrank.
    setVariationIdx((prev) => {
      const next: Record<string, number> = { ...prev };
      let changed = false;
      for (const t of tabs) {
        const key = String(t.key);
        const cur = next[key] ?? 0;
        if (cur > t.items.length - 1) {
          next[key] = Math.max(0, t.items.length - 1);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [tabs]);

  const isPending = createGeneration.isPending;
  const isClarifying = clarifyGeneration.isPending;
  const isBusy = isPending || isClarifying;
  const allClarifyAnswered = (clarifyQuestions ?? []).every(
    (q) => (clarifyAnswers[q.id] ?? "").trim().length > 0,
  );
  const platform = watch("platform") ?? "";
  const length = watch("length") || "Short";
  const modeMismatch =
    !!generatedOutput && resultsMode !== null && resultsMode !== mode;
  const showLoadingResults = isPending && (modeMismatch || !generatedOutput);

  return (
    <div className="space-y-6 pb-12">
      {/* Page header */}
      <div>
        <h1
          className="text-2xl md:text-3xl font-semibold tracking-tight"
          style={{ color: "var(--foreground)" }}
        >
          Create
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>
          Pick a mode, describe your topic, and ContentLab will draft high-converting content for you.
        </p>
      </div>

      {!canGenerate && me?.quota?.blockReason && (
        <Alert status="danger">
          <Alert.Indicator>
            <AlertCircle className="h-5 w-5" />
          </Alert.Indicator>
          <Alert.Content>
            <Alert.Title>Generation paused</Alert.Title>
            <Alert.Description>
              {me.quota.blockReason === "trial_expired"
                ? "Your free trial has expired."
                : "You've hit today's free limit."}
            </Alert.Description>
          </Alert.Content>
          <Button size="sm" variant="primary" onPress={() => setUpgradeOpen(true)}>
            Upgrade
          </Button>
        </Alert>
      )}

      {/* Mode segmented control */}
      <div
        className="inline-flex items-center rounded-full p-1 max-w-full overflow-x-auto"
        style={{ background: "var(--default)" }}
        role="tablist"
      >
        {MODES.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleModeChange(m.id as CreateGenerationBodyMode)}
              data-testid={`button-mode-${m.id}`}
              className="hover-elevate inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium whitespace-nowrap transition-all"
              style={{
                background: active ? "var(--surface)" : "transparent",
                color: active ? "var(--foreground)" : "var(--muted)",
                boxShadow: active ? "0 1px 2px rgba(0,0,0,0.08)" : "none",
              }}
            >
              <Icon className="h-3.5 w-3.5" />
              {m.label}
            </button>
          );
        })}
      </div>

      {/* 2-column workspace */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] items-stretch">
        {/* Form panel */}
        <Card className="lg:sticky lg:top-4 overflow-hidden h-full flex flex-col">
          <Card.Content className="p-5">
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
              <div>
                <FieldLabel required>Topic</FieldLabel>
                <textarea
                  placeholder="What do you want to talk about? e.g. 5 ways small businesses can save on taxes."
                  rows={3}
                  data-testid="input-topic"
                  className="w-full rounded-md border px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 transition resize-y"
                  style={{
                    background: "var(--field-background)",
                    color: "var(--foreground)",
                    borderColor: "var(--border)",
                  }}
                  {...register("topic")}
                />
                {errors.topic && (
                  <p className="text-xs mt-1.5" style={{ color: "var(--danger)" }}>
                    {errors.topic.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel required>Platform</FieldLabel>
                  <KeyedSelect
                    value={platform}
                    options={PLATFORM_OPTIONS}
                    placeholder="Select a platform"
                    error={platformError}
                    onChange={(v) => {
                      setValue("platform", v);
                      if (v) setPlatformError(false);
                    }}
                    testId="select-platform"
                  />
                  {platformError && (
                    <p className="text-xs mt-1.5" style={{ color: "var(--danger)" }}>
                      Choose a platform to continue.
                    </p>
                  )}
                </div>
                <div>
                  <FieldLabel>Length</FieldLabel>
                  <PillSelect
                    value={length}
                    options={LENGTHS}
                    onChange={(v) => setValue("length", v)}
                    testId="select-length"
                  />
                </div>
              </div>

              <div>
                <FieldLabel>Service</FieldLabel>
                <KeyedSelect
                  value={serviceSelect}
                  options={profileServices.map((s) => ({ value: s, label: s }))}
                  placeholder="Free text"
                  onChange={setServiceSelect}
                  testId="select-service"
                />
                <input
                  type="text"
                  placeholder="Or type a service / offer"
                  data-testid="input-service-text"
                  className="mt-2 w-full rounded-md border px-3 py-2 text-sm focus:outline-none"
                  style={{ background: "var(--field-background)", color: "var(--foreground)", borderColor: "var(--border)" }}
                  value={serviceText}
                  onChange={(e) => setServiceText(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <FieldLabel>Positioning</FieldLabel>
                  <KeyedSelect
                    value={positioning}
                    options={POSITIONING_OPTIONS}
                    placeholder="Let the AI decide"
                    onChange={setPositioning}
                    testId="select-positioning"
                  />
                </div>
                <div>
                  <FieldLabel>Tone</FieldLabel>
                  <KeyedSelect
                    value={toneOverride}
                    options={TONE_OPTIONS}
                    placeholder="Use brand default"
                    onChange={setToneOverride}
                    testId="select-tone"
                  />
                </div>
              </div>

              {mode === CreateGenerationBodyMode.adcopy && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <FieldLabel required>Format</FieldLabel>
                    <KeyedSelect
                      value={adFormat}
                      options={FORMAT_OPTIONS}
                      placeholder="Select a format"
                      error={formatError}
                      onChange={(v) => {
                        setAdFormat(v);
                        if (v) setFormatError(false);
                      }}
                      testId="select-format"
                    />
                    {formatError && (
                      <p className="text-xs mt-1.5" style={{ color: "var(--danger)" }}>
                        Choose an ad format to continue.
                      </p>
                    )}
                  </div>
                  <div>
                    <FieldLabel>Emojis</FieldLabel>
                    <div className="flex h-[42px] items-center justify-between rounded-md border px-3" style={{ borderColor: "var(--border)", background: "var(--field-background)" }}>
                      <span className="text-sm" style={{ color: "var(--foreground)" }}>
                        {emojis ? "Yes" : "No"}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={emojis}
                        onClick={() => setEmojis((v) => !v)}
                        data-testid="toggle-emojis"
                        className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition"
                        style={{ background: emojis ? "var(--foreground)" : "var(--border)" }}
                      >
                        <span
                          className="inline-block h-5 w-5 transform rounded-full transition"
                          style={{ background: "var(--background)", transform: emojis ? "translateX(22px)" : "translateX(2px)" }}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div>
                <FieldLabel>Variations</FieldLabel>
                <NumberStepper
                  value={variations}
                  onChange={setVariations}
                  min={1}
                  max={5}
                  testId="variations"
                />
              </div>

              {modeNeedsSource && (
                <Alert status="warning">
                  <Alert.Indicator>
                    <AlertCircle className="h-5 w-5" />
                  </Alert.Indicator>
                  <Alert.Content>
                    <Alert.Title>Ad Copy needs source material</Alert.Title>
                    <Alert.Description>
                      Add a transcript or notes below so the AI has something to write from.
                    </Alert.Description>
                  </Alert.Content>
                </Alert>
              )}

              <Disclosure isExpanded={advancedOpen} onExpandedChange={setAdvancedOpen}>
                <Disclosure.Heading>
                  <Disclosure.Trigger className="flex w-full items-center justify-between rounded-md border border-dashed px-3 py-2 text-sm transition" style={{ borderColor: "var(--border)", color: "var(--muted)" }}>
                    <span>
                      Advanced options
                      {modeNeedsSource && (
                        <span style={{ color: "var(--danger)" }}> *</span>
                      )}
                    </span>
                    <Disclosure.Indicator>
                      <ChevronDown className="h-4 w-4" />
                    </Disclosure.Indicator>
                  </Disclosure.Trigger>
                </Disclosure.Heading>
                <Disclosure.Content>
                  <Disclosure.Body className="pt-3 space-y-3">
                    <div>
                      <FieldLabel small>Target audience</FieldLabel>
                      <input type="text" placeholder="e.g. Small business owners" data-testid="input-audience" className="w-full rounded-md border px-3 py-2 text-sm focus:outline-none" style={{ background: "var(--field-background)", color: "var(--foreground)", borderColor: "var(--border)" }} {...register("audience")} />
                    </div>
                    <div>
                      <FieldLabel small>Call to action</FieldLabel>
                      <input type="text" placeholder="e.g. Click link in bio" data-testid="input-cta" className="w-full rounded-md border px-3 py-2 text-sm focus:outline-none" style={{ background: "var(--field-background)", color: "var(--foreground)", borderColor: "var(--border)" }} {...register("cta")} />
                    </div>
                    <div>
                      <FieldLabel small required={modeNeedsSource}>
                        Source transcript / notes
                      </FieldLabel>
                      <textarea
                        rows={4}
                        placeholder="Paste a transcript, blog post, or notes to use as source material..."
                        data-testid="textarea-transcript"
                        className="w-full rounded-md border px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 resize-y transition"
                        style={{
                          background: "var(--field-background)",
                          color: "var(--foreground)",
                          borderColor: transcriptError ? "var(--danger)" : "var(--border)",
                          boxShadow: transcriptError ? "0 0 0 2px var(--danger)" : undefined,
                        }}
                        {...register("transcript", {
                          onChange: () => {
                            if (transcriptError) setTranscriptError(false);
                          },
                        })}
                        ref={(el) => {
                          register("transcript").ref(el);
                          transcriptRef.current = el;
                        }}
                      />
                      {transcriptError && (
                        <p className="text-xs mt-1.5" style={{ color: "var(--danger)" }}>
                          Ad Copy needs source material. Paste a transcript or notes here to continue.
                        </p>
                      )}
                    </div>
                    {genFields.map((f) => (
                      <DynamicGenField
                        key={f.id}
                        field={f}
                        value={extras[f.id] ?? ""}
                        onChange={(v) => setExtra(f.id, v)}
                      />
                    ))}
                  </Disclosure.Body>
                </Disclosure.Content>
              </Disclosure>

              <label
                className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5"
                style={{ borderColor: "var(--border)", background: "var(--field-background)" }}
                data-testid="toggle-ask-first-wrapper"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium" style={{ color: "var(--foreground)" }}>
                    Ask me first
                  </div>
                  <div className="text-[11px] leading-snug mt-0.5" style={{ color: "var(--muted)" }}>
                    The AI asks a few short questions before generating.
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={askFirst}
                  onClick={() => setAskFirst((v) => !v)}
                  data-testid="toggle-ask-first"
                  className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition"
                  style={{ background: askFirst ? "var(--foreground)" : "var(--border)" }}
                >
                  <span
                    className="inline-block h-5 w-5 transform rounded-full transition"
                    style={{
                      background: "var(--background)",
                      transform: askFirst ? "translateX(22px)" : "translateX(2px)",
                    }}
                  />
                </button>
              </label>

              <Button
                type="submit"
                variant="primary"
                className="w-full h-11 rounded-lg text-[15px] font-medium"
                isDisabled={!canGenerate || isBusy}
                data-testid="button-generate"
              >
                {isBusy ? <Spinner className="mr-2 h-4 w-4" /> : <Sparkles className="mr-2 h-4 w-4" />}
                {isClarifying
                  ? "Thinking of questions..."
                  : isPending
                    ? "Generating..."
                    : askFirst
                      ? "Ask me first"
                      : "Generate"}
              </Button>
            </form>
          </Card.Content>
        </Card>

        {/* Results panel */}
        <div ref={resultsTopRef} className="h-full">
          {clarifyQuestions && !generatedOutput && (
            <ClarifyPanel
              questions={clarifyQuestions}
              answers={clarifyAnswers}
              setAnswer={(id, v) => setClarifyAnswers((p) => ({ ...p, [id]: v }))}
              otherToggles={clarifyOtherToggles}
              setOtherToggle={(id, v) => setClarifyOtherToggles((p) => ({ ...p, [id]: v }))}
              isPending={isPending}
              allAnswered={allClarifyAnswered}
              onContinue={() => submitClarifyAnswers(false)}
              onSkip={() => submitClarifyAnswers(true)}
              onCancel={cancelClarify}
            />
          )}
          {!clarifyQuestions && !generatedOutput && isClarifying && <LoadingClarify />}
          {!clarifyQuestions && !generatedOutput && !isBusy && <EmptyResults mode={mode} />}
          {!clarifyQuestions && showLoadingResults && <LoadingResults />}
          {!clarifyQuestions && !showLoadingResults && generatedOutput && modeMismatch && (
            <ModeSwitchedPanel mode={mode} onGenerate={() => handleSubmit(onSubmit)()} />
          )}
          {!clarifyQuestions && generatedOutput && !modeMismatch && (
            <Card className="overflow-hidden h-full flex flex-col rounded-2xl">
              <div className="flex items-center justify-between gap-2 px-5 pt-5 pb-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4" style={{ color: "var(--foreground)" }} />
                  <span className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>
                    Your results
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleMoreVariations}
                    disabled={isPending || !canGenerate || !lastInputsRef.current || isOutputAtCap(generatedOutput)}
                    data-testid="button-more-variations"
                    className="hover-elevate inline-flex items-center rounded-full px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ background: "var(--foreground)", color: "var(--background)" }}
                  >
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    More
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSubmit(onSubmit)()}
                    disabled={isPending || !canGenerate}
                    data-testid="button-regenerate"
                    className="hover-elevate inline-flex items-center rounded-full px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed border"
                    style={{ background: "var(--surface)", color: "var(--foreground)", borderColor: "var(--border)" }}
                  >
                    {isPending ? <Spinner className="mr-1.5 h-3.5 w-3.5" /> : <RotateCw className="mr-1.5 h-3.5 w-3.5" />}
                    Regenerate
                  </button>
                  <button
                    type="button"
                    onClick={handleStartOver}
                    disabled={isPending}
                    data-testid="button-start-over"
                    className="hover-elevate inline-flex items-center rounded-full px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed border"
                    style={{ background: "transparent", color: "var(--muted)", borderColor: "var(--border)" }}
                  >
                    <X className="mr-1.5 h-3.5 w-3.5" />
                    Start over
                  </button>
                </div>
              </div>

              {/* Category segmented control (Hooks / Scripts / Ad Copy) */}
              <div className="px-4 pt-4">
                <div
                  className="inline-flex items-center rounded-full p-1 max-w-full overflow-x-auto"
                  style={{ background: "var(--default)" }}
                  role="tablist"
                >
                  {tabs.map((t) => {
                    const Icon = t.icon;
                    const active = activeTab === String(t.key);
                    return (
                      <button
                        key={String(t.key)}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveTab(String(t.key))}
                        data-testid={`tab-${String(t.key)}`}
                        className="hover-elevate inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium whitespace-nowrap transition-all"
                        style={{
                          background: active ? "var(--foreground)" : "transparent",
                          color: active ? "var(--background)" : "var(--muted)",
                          boxShadow: active ? "0 1px 2px rgba(0,0,0,0.12)" : "none",
                        }}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {t.label}
                        <span
                          className="rounded-full px-1.5 text-[10px] font-semibold tabular-nums"
                          style={{
                            background: active ? "var(--background)" : "var(--surface)",
                            color: active ? "var(--foreground)" : "var(--muted)",
                          }}
                        >
                          {t.items.length}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Variation numbering + single-variation view */}
              {tabs
                .filter((t) => String(t.key) === activeTab)
                .map((t) => {
                  const tabKey = String(t.key);
                  const total = t.items.length;
                  const current = Math.min(variationIdx[tabKey] ?? 0, Math.max(0, total - 1));
                  const text = t.items[current] ?? "";
                  const singular = t.label.endsWith("s") ? t.label.slice(0, -1) : t.label;
                  const isAdCopy = t.key === "adCopy";
                  const caps = getPlatformCaps(resultsPlatform);
                  const headline = isAdCopy
                    ? generatedOutput?.adCopyHeadlines?.[current] ?? null
                    : null;
                  return (
                    <div key={tabKey} className="p-4 space-y-3">
                      <div
                        className="inline-flex items-center rounded-full p-1 max-w-full overflow-x-auto"
                        style={{ background: "var(--default)" }}
                        role="tablist"
                        aria-label={`${t.label} variations`}
                      >
                        {t.items.map((_, idx) => {
                          const active = idx === current;
                          return (
                            <button
                              key={idx}
                              type="button"
                              role="tab"
                              aria-selected={active}
                              onClick={() =>
                                setVariationIdx((prev) => ({ ...prev, [tabKey]: idx }))
                              }
                              data-testid={`variation-${tabKey}-${idx}`}
                              className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap transition-all"
                              style={{
                                background: active ? "var(--foreground)" : "transparent",
                                color: active ? "var(--background)" : "var(--muted)",
                                boxShadow: active ? "0 1px 2px rgba(0,0,0,0.12)" : "none",
                              }}
                            >
                              {singular} {idx + 1}
                            </button>
                          );
                        })}
                      </div>

                      <VariationCard
                        key={`${tabKey}-${current}`}
                        type={tabKey}
                        idx={current}
                        text={text}
                        headline={headline}
                        bodyCap={isAdCopy ? caps.body : null}
                        headlineCap={isAdCopy ? caps.headline : null}
                        showCounts={isAdCopy}
                        onCopy={() => handleCopy(text, singular, current)}
                        onCopyHeadline={
                          headline ? () => handleCopy(headline, "Headline", current) : undefined
                        }
                        onSave={
                          isAdCopy
                            ? (newText, newHeadline) =>
                                handleSaveAdCopyVariation(current, newText, newHeadline ?? null)
                            : (newText) => handleSaveEdit(t.key, current, newText)
                        }
                        onRefine={(instruction) => handleRefine(t.key, current, instruction)}
                      />
                    </div>
                  );
                })}
            </Card>
          )}
        </div>
      </div>

      {/* Upgrade modal */}
      <Modal isOpen={upgradeOpen} onOpenChange={setUpgradeOpen}>
        <Modal.Backdrop />
        <Modal.Container placement="center" size="sm">
          <Modal.Dialog aria-label="Upgrade required">
            <div className="bb-theme p-6 space-y-4" style={{ background: "var(--overlay)", color: "var(--foreground)" }}>
              <div>
                <h2 className="text-lg font-semibold">Upgrade to continue</h2>
                <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>
                  {upgradeReason}
                </p>
              </div>
              <p className="text-sm" style={{ color: "var(--muted)" }}>
                Subscribe on the BlackBull Marketplace to unlock unlimited generations.
              </p>
              <Button
                variant="primary"
                className="w-full h-11 rounded-lg"
                onPress={() => {
                  const url = me?.quota?.upgradeUrl;
                  if (url) window.open(url, "_blank", "noopener,noreferrer");
                  setUpgradeOpen(false);
                }}
                isDisabled={!me?.quota?.upgradeUrl}
                data-testid="button-marketplace"
              >
                Visit BlackBull Marketplace
              </Button>
            </div>
          </Modal.Dialog>
        </Modal.Container>
      </Modal>
    </div>
  );
}

function AutoGrowTextarea({
  value,
  onChange,
  placeholder,
  minRows = 3,
  ...rest
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  minRows?: number;
} & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange">) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Only auto-grow when the user hasn't manually resized (height: auto).
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, minRows * 22)}px`;
  }, [value, minRows]);
  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      rows={minRows}
      className="w-full rounded-md border px-3 py-2 text-sm leading-relaxed focus:outline-none resize-y"
      style={{
        background: "var(--field-background)",
        color: "var(--foreground)",
        borderColor: "var(--border)",
        minHeight: minRows * 22 + 16,
      }}
      {...rest}
    />
  );
}

function FieldLabel({
  children,
  required,
  small,
}: {
  children: React.ReactNode;
  required?: boolean;
  small?: boolean;
}) {
  return (
    <label
      className={`block font-semibold mb-1.5 ${small ? "text-[11px]" : "text-xs"} uppercase tracking-wide`}
      style={{ color: "var(--muted)" }}
    >
      {children}
      {required && <span style={{ color: "var(--danger)" }}> *</span>}
    </label>
  );
}

function KeyedSelect({
  value,
  options,
  onChange,
  placeholder,
  error,
  testId,
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  placeholder?: string;
  error?: boolean;
  testId?: string;
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
        className="w-full appearance-none rounded-md border px-3 py-2 pr-8 text-sm font-medium focus:outline-none"
        style={{
          background: "var(--field-background)",
          color: "var(--field-foreground)",
          borderColor: error ? "var(--danger)" : "var(--border)",
          boxShadow: error ? "0 0 0 2px var(--danger)" : undefined,
        }}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2"
        style={{ color: "var(--muted)" }}
      />
    </div>
  );
}

function PillSelect({
  value,
  options,
  onChange,
  testId,
}: {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  testId?: string;
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
        className="w-full appearance-none rounded-md border px-3 py-2 pr-8 text-sm font-medium focus:outline-none"
        style={{
          background: "var(--field-background)",
          color: "var(--field-foreground)",
          borderColor: "var(--border)",
        }}
      >
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2"
        style={{ color: "var(--muted)" }}
      />
    </div>
  );
}

function NumberStepper({
  value,
  onChange,
  min,
  max,
  testId,
}: {
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
  testId: string;
}) {
  return (
    <div
      className="inline-flex items-center rounded-md border overflow-hidden"
      style={{ borderColor: "var(--border)", background: "var(--field-background)" }}
      data-testid={`stepper-${testId}`}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-9 w-9 rounded-none p-0"
        onPress={() => onChange(Math.max(min, value - 1))}
        isDisabled={value <= min}
        data-testid={`button-${testId}-dec`}
        aria-label="Decrease"
      >
        <Minus className="h-4 w-4" />
      </Button>
      <div
        className="w-12 text-center text-sm font-medium tabular-nums select-none"
        data-testid={`value-${testId}`}
      >
        {value}
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-9 w-9 rounded-none p-0"
        onPress={() => onChange(Math.min(max, value + 1))}
        isDisabled={value >= max}
        data-testid={`button-${testId}-inc`}
        aria-label="Increase"
      >
        <Plus className="h-4 w-4" />
      </Button>
    </div>
  );
}

function EmptyResults({ mode }: { mode: CreateGenerationBodyMode }) {
  const label = MODES.find((m) => m.id === mode)?.label ?? "content";
  return (
    <Card className="border-dashed h-full">
      <Card.Content className="flex flex-col items-center justify-center text-center py-16 px-6 h-full">
        <div
          className="rounded-full p-4 mb-4"
          style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
        >
          <Sparkles className="h-8 w-8" />
        </div>
        <h3 className="text-lg font-semibold">Your {label.toLowerCase()} will appear here</h3>
        <p className="text-sm mt-2 max-w-sm" style={{ color: "var(--muted)" }}>
          Fill in a topic on the left and hit{" "}
          <span className="font-medium" style={{ color: "var(--foreground)" }}>
            Generate
          </span>
          . Each variation is editable and copyable in one click.
        </p>
      </Card.Content>
    </Card>
  );
}

function ModeSwitchedPanel({
  mode,
  onGenerate,
}: {
  mode: CreateGenerationBodyMode;
  onGenerate: () => void;
}) {
  const label = MODES.find((m) => m.id === mode)?.label ?? "content";
  return (
    <Card className="border-dashed h-full">
      <Card.Content className="flex flex-col items-center justify-center text-center py-16 px-6 h-full">
        <div
          className="rounded-full p-4 mb-4"
          style={{ background: "var(--accent-soft)", color: "var(--accent)" }}
        >
          <RotateCw className="h-8 w-8" />
        </div>
        <h3 className="text-lg font-semibold">You switched to {label}</h3>
        <p className="text-sm mt-2 max-w-sm" style={{ color: "var(--muted)" }}>
          Hit Generate to create {label.toLowerCase()} from what you have entered.
          Your previous results are safe in{" "}
          <Link href="/app/history" className="font-medium underline" style={{ color: "var(--foreground)" }}>
            History
          </Link>
          .
        </p>
        <Button
          variant="primary"
          className="mt-5 rounded-lg"
          onPress={onGenerate}
          data-testid="button-generate-switched"
        >
          <Sparkles className="mr-2 h-4 w-4" />
          Generate {label}
        </Button>
      </Card.Content>
    </Card>
  );
}

function LoadingResults() {
  return (
    <Card className="h-full">
      <Card.Content className="py-12 px-6 space-y-4 h-full">
        <div className="flex items-center gap-3 text-sm" style={{ color: "var(--muted)" }}>
          <Spinner className="h-4 w-4" />
          Drafting your content with ContentLab AI...
        </div>
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-md border p-4 space-y-2 animate-pulse"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="h-3 w-3/4 rounded" style={{ background: "var(--default)" }} />
              <div className="h-3 w-2/3 rounded" style={{ background: "var(--default)" }} />
              <div className="h-3 w-1/2 rounded" style={{ background: "var(--default)" }} />
            </div>
          ))}
        </div>
      </Card.Content>
    </Card>
  );
}

function LoadingClarify() {
  return (
    <Card className="h-full">
      <Card.Content className="py-12 px-6 space-y-4 h-full">
        <div className="flex items-center gap-3 text-sm" style={{ color: "var(--muted)" }}>
          <Spinner className="h-4 w-4" />
          Thinking of a few good questions for you...
        </div>
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-md border p-4 space-y-2 animate-pulse"
              style={{ borderColor: "var(--border)" }}
            >
              <div className="h-3 w-2/3 rounded" style={{ background: "var(--default)" }} />
              <div className="flex gap-2">
                <div className="h-6 w-16 rounded-full" style={{ background: "var(--default)" }} />
                <div className="h-6 w-20 rounded-full" style={{ background: "var(--default)" }} />
                <div className="h-6 w-14 rounded-full" style={{ background: "var(--default)" }} />
              </div>
            </div>
          ))}
        </div>
      </Card.Content>
    </Card>
  );
}

function ClarifyPanel({
  questions,
  answers,
  setAnswer,
  otherToggles,
  setOtherToggle,
  isPending,
  allAnswered,
  onContinue,
  onSkip,
  onCancel,
}: {
  questions: ClarifyQuestion[];
  answers: Record<string, string>;
  setAnswer: (id: string, v: string) => void;
  otherToggles: Record<string, boolean>;
  setOtherToggle: (id: string, v: boolean) => void;
  isPending: boolean;
  allAnswered: boolean;
  onContinue: () => void;
  onSkip: () => void;
  onCancel: () => void;
}) {
  return (
    <Card className="overflow-hidden h-full flex flex-col rounded-2xl" data-testid="clarify-panel">
      <div className="flex items-center justify-between gap-2 px-5 pt-5 pb-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4" style={{ color: "var(--foreground)" }} />
          <span className="text-sm font-semibold" style={{ color: "var(--foreground)" }}>
            A few quick questions
          </span>
        </div>
        <button
          type="button"
          onClick={onCancel}
          disabled={isPending}
          data-testid="button-clarify-cancel"
          className="text-xs font-medium underline-offset-2 hover:underline disabled:opacity-50"
          style={{ color: "var(--muted)" }}
        >
          Cancel
        </button>
      </div>
      <p className="px-5 text-[13px]" style={{ color: "var(--muted)" }}>
        Your answers go straight into the brief. Skip any you don't care about.
      </p>
      <div className="p-5 space-y-5 overflow-y-auto">
        {questions.map((q, qi) => {
          const value = answers[q.id] ?? "";
          const isText = q.type === "text" || !q.options || q.options.length === 0;
          const isChoiceOther = q.type === "choice_other";
          const showOtherInput =
            isChoiceOther &&
            (otherToggles[q.id] === true ||
              (value !== "" && !(q.options ?? []).includes(value)));
          return (
            <div key={q.id} data-testid={`clarify-q-${qi}`}>
              <div className="text-sm font-medium mb-2" style={{ color: "var(--foreground)" }}>
                <span style={{ color: "var(--muted)" }}>{qi + 1}.</span> {q.question}
              </div>
              {isText && (
                <input
                  type="text"
                  value={value}
                  onChange={(e) => setAnswer(q.id, e.target.value)}
                  placeholder="Type your answer..."
                  data-testid={`clarify-input-${qi}`}
                  className="w-full rounded-md border px-3 py-2 text-sm focus:outline-none"
                  style={{
                    background: "var(--field-background)",
                    color: "var(--foreground)",
                    borderColor: "var(--border)",
                  }}
                />
              )}
              {!isText && (
                <div className="flex flex-wrap gap-2">
                  {(q.options ?? []).map((opt) => {
                    const selected = value === opt && !showOtherInput;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setAnswer(q.id, opt);
                          setOtherToggle(q.id, false);
                        }}
                        data-testid={`clarify-opt-${qi}-${opt}`}
                        className="rounded-full px-3 py-1.5 text-xs font-medium border transition"
                        style={{
                          background: selected ? "var(--foreground)" : "var(--surface)",
                          color: selected ? "var(--background)" : "var(--foreground)",
                          borderColor: selected ? "var(--foreground)" : "var(--border)",
                        }}
                      >
                        {opt}
                      </button>
                    );
                  })}
                  {isChoiceOther && (
                    <button
                      type="button"
                      onClick={() => {
                        setOtherToggle(q.id, true);
                        if ((q.options ?? []).includes(value)) setAnswer(q.id, "");
                      }}
                      data-testid={`clarify-other-${qi}`}
                      className="rounded-full px-3 py-1.5 text-xs font-medium border transition"
                      style={{
                        background: showOtherInput ? "var(--foreground)" : "var(--surface)",
                        color: showOtherInput ? "var(--background)" : "var(--foreground)",
                        borderColor: showOtherInput ? "var(--foreground)" : "var(--border)",
                      }}
                    >
                      Other...
                    </button>
                  )}
                </div>
              )}
              {!isText && showOtherInput && (
                <input
                  type="text"
                  value={value}
                  onChange={(e) => setAnswer(q.id, e.target.value)}
                  placeholder="Type your own answer..."
                  data-testid={`clarify-other-input-${qi}`}
                  className="mt-2 w-full rounded-md border px-3 py-2 text-sm focus:outline-none"
                  style={{
                    background: "var(--field-background)",
                    color: "var(--foreground)",
                    borderColor: "var(--border)",
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
      <div
        className="border-t px-5 py-4 flex flex-col-reverse sm:flex-row sm:items-center gap-3"
        style={{ borderColor: "var(--border)" }}
      >
        <button
          type="button"
          onClick={onSkip}
          disabled={isPending}
          data-testid="button-clarify-skip"
          className="text-xs font-medium underline-offset-2 hover:underline disabled:opacity-50 self-center sm:self-auto"
          style={{ color: "var(--muted)" }}
        >
          Skip and generate
        </button>
        <Button
          type="button"
          variant="primary"
          className="w-full sm:flex-1 h-10 rounded-lg text-sm font-medium"
          onPress={onContinue}
          isDisabled={isPending}
          data-testid="button-clarify-continue"
        >
          {isPending ? <Spinner className="mr-2 h-4 w-4" /> : <Sparkles className="mr-2 h-4 w-4" />}
          {isPending ? "Generating..." : allAnswered ? "Continue" : "Continue with what I have"}
        </Button>
      </div>
    </Card>
  );
}

function CharCount({ count, cap }: { count: number; cap: number | null }) {
  const over = typeof cap === "number" && count > cap;
  const near = typeof cap === "number" && !over && count >= cap * 0.9;
  const color = over ? "var(--danger)" : near ? "var(--warning)" : "var(--muted)";
  return (
    <span className="text-[11px] tabular-nums" style={{ color }}>
      {typeof cap === "number" ? `${count} / ${cap}` : `${count} characters`}
    </span>
  );
}

function VariationCard({
  type,
  idx,
  text,
  headline,
  bodyCap,
  headlineCap,
  showCounts,
  onCopy,
  onCopyHeadline,
  onSave,
  onRefine,
}: {
  type: string;
  idx: number;
  text: string;
  headline?: string | null;
  bodyCap?: number | null;
  headlineCap?: number | null;
  showCounts?: boolean;
  onCopy: () => void;
  onCopyHeadline?: () => void;
  onSave: (text: string, headline?: string) => void;
  onRefine: (instruction: string) => Promise<void>;
}) {
  const [value, setValue] = useState(text);
  const [headlineValue, setHeadlineValue] = useState(headline ?? "");
  const [isEditing, setIsEditing] = useState(false);
  const [refineText, setRefineText] = useState("");
  const [refining, setRefining] = useState(false);
  useEffect(() => {
    setValue(text);
  }, [text]);
  useEffect(() => {
    setHeadlineValue(headline ?? "");
  }, [headline]);

  const hasHeadline = headline != null;

  const handleSave = () => {
    onSave(value, hasHeadline ? headlineValue : undefined);
    setIsEditing(false);
  };

  const handleRefineClick = async () => {
    const instruction = refineText.trim();
    if (!instruction || refining) return;
    setRefining(true);
    try {
      await onRefine(instruction);
      setRefineText("");
    } finally {
      setRefining(false);
    }
  };

  return (
    <div
      className="group rounded-lg border p-4 transition hover:shadow-sm"
      style={{ borderColor: "var(--border)", background: "var(--surface)" }}
      data-testid={`card-variation-${type}-${idx}`}
    >
      <div className="flex items-center justify-end gap-3 mb-3">
        <div className="flex items-center gap-1">
          {isEditing ? (
            <Button
              variant="primary"
              size="sm"
              onPress={handleSave}
              data-testid={`button-save-${type}-${idx}`}
            >
              <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
              Save
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onPress={() => setIsEditing(true)}>
              <Edit2 className="h-3.5 w-3.5 mr-1.5" />
              Edit
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onPress={onCopy}
            data-testid={`button-copy-${type}-${idx}`}
          >
            <Copy className="h-3.5 w-3.5 mr-1.5" />
            Copy
          </Button>
        </div>
      </div>
      {hasHeadline && (
        <div className="mb-1 flex items-center justify-between gap-2">
          <span
            className="text-[11px] font-semibold uppercase tracking-wide"
            style={{ color: "var(--muted)" }}
          >
            Body
          </span>
          {showCounts && (
            <CharCount count={isEditing ? value.length : text.length} cap={bodyCap ?? null} />
          )}
        </div>
      )}
      {isEditing ? (
        <textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          rows={5}
          className="w-full rounded-md border px-3 py-2 text-sm leading-relaxed focus:outline-none resize-y"
          style={{ background: "var(--field-background)", color: "var(--foreground)", borderColor: "var(--border)" }}
        />
      ) : (
        <div className="whitespace-pre-wrap text-sm leading-relaxed" style={{ opacity: refining ? 0.5 : 1 }}>
          {text}
        </div>
      )}
      {showCounts && !hasHeadline && (
        <div className="mt-1.5 flex justify-end">
          <CharCount count={isEditing ? value.length : text.length} cap={bodyCap ?? null} />
        </div>
      )}

      {hasHeadline && (
        <div className="mt-4 pt-3 border-t" style={{ borderColor: "var(--border)" }}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-semibold uppercase tracking-wide"
              style={{ color: "var(--muted)" }}
            >
              Headline
            </span>
            <div className="flex items-center gap-2">
              {showCounts && (
                <CharCount
                  count={isEditing ? headlineValue.length : (headline ?? "").length}
                  cap={headlineCap ?? null}
                />
              )}
              {!isEditing && onCopyHeadline && (
                <Button
                  variant="ghost"
                  size="sm"
                  onPress={onCopyHeadline}
                  data-testid={`button-copy-headline-${type}-${idx}`}
                >
                  <Copy className="h-3.5 w-3.5 mr-1.5" />
                  Copy
                </Button>
              )}
            </div>
          </div>
          {isEditing ? (
            <textarea
              value={headlineValue}
              onChange={(e) => setHeadlineValue(e.target.value)}
              rows={2}
              data-testid={`input-headline-${type}-${idx}`}
              className="w-full rounded-md border px-3 py-2 text-sm leading-relaxed focus:outline-none resize-y"
              style={{ background: "var(--field-background)", color: "var(--foreground)", borderColor: "var(--border)" }}
            />
          ) : (
            <div
              className="whitespace-pre-wrap text-sm font-medium leading-relaxed"
              style={{ opacity: refining ? 0.5 : 1 }}
            >
              {headline}
            </div>
          )}
        </div>
      )}

      <div
        className="mt-4 pt-3 border-t flex items-stretch gap-2"
        style={{ borderColor: "var(--border)" }}
      >
        <input
          type="text"
          value={refineText}
          onChange={(e) => setRefineText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void handleRefineClick();
            }
          }}
          placeholder="Refine this one (e.g. make it punchier, drop the question)"
          disabled={refining}
          data-testid={`input-refine-${type}-${idx}`}
          className="flex-1 min-w-0 rounded-md border px-3 py-2 text-sm focus:outline-none"
          style={{
            background: "var(--field-background)",
            color: "var(--foreground)",
            borderColor: "var(--border)",
          }}
        />
        <Button
          variant="primary"
          size="sm"
          onPress={() => void handleRefineClick()}
          isDisabled={refining || !refineText.trim()}
          data-testid={`button-refine-${type}-${idx}`}
        >
          {refining ? (
            <>
              <Spinner size="sm" className="mr-1.5" />
              Refining
            </>
          ) : (
            <>
              <RotateCw className="h-3.5 w-3.5 mr-1.5" />
              Refine
            </>
          )}
        </Button>
      </div>
    </div>
  );
}

function DynamicGenField({
  field,
  value,
  onChange,
}: {
  field: FormFieldSchema;
  value: string;
  onChange: (v: string) => void;
}) {
  if (field.type === "select") {
    return (
      <div>
        <FieldLabel small required={field.required}>
          {field.label}
        </FieldLabel>
        <PillSelect
          value={value || (field.options?.[0]?.value ?? "")}
          options={(field.options ?? []).map((o) => o.value)}
          onChange={onChange}
          testId={`select-gen-extra-${field.id}`}
        />
      </div>
    );
  }
  if (field.type === "textarea") {
    return (
      <div>
        <FieldLabel small required={field.required}>
          {field.label}
        </FieldLabel>
        <AutoGrowTextarea
          minRows={3}
          placeholder={field.placeholder ?? ""}
          value={value}
          onChange={onChange}
          data-testid={`input-gen-extra-${field.id}`}
        />
      </div>
    );
  }
  return (
    <div>
      <FieldLabel small required={field.required}>
        {field.label}
      </FieldLabel>
      <input
        type={field.type === "email" ? "email" : field.type === "tel" ? "tel" : "text"}
        placeholder={field.placeholder ?? ""}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={`input-gen-extra-${field.id}`}
        className="w-full rounded-md border px-3 py-2 text-sm focus:outline-none"
        style={{ background: "var(--field-background)", color: "var(--foreground)", borderColor: "var(--border)" }}
      />
    </div>
  );
}
