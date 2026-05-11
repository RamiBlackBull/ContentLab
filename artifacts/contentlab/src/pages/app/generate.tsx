import { useState, useRef, useEffect, useMemo } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  useGetMe,
  useCreateGeneration,
  useUpdateGenerationVariations,
  useGetPublicFormSchemas,
  ApiError,
  getListGenerationsQueryKey,
  getGetGenerationQueryKey,
  CreateGenerationBodyMode,
  GenerationInputs,
  GenerationOutput,
  QuotaError,
  FormField as FormFieldSchema,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2,
  Copy,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Wand2,
  Plus,
  Minus,
  RotateCw,
  ChevronDown,
  ChevronUp,
  FileText,
  Megaphone,
  Zap,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const formSchema = z.object({
  topic: z.string().min(3, "Topic must be at least 3 characters"),
  audience: z.string().optional(),
  platform: z.string().optional(),
  tone: z.string().optional(),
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

export default function Generate() {
  const { data: me } = useGetMe();
  const { data: schemas } = useGetPublicFormSchemas();
  const createGeneration = useCreateGeneration();
  const updateGeneration = useUpdateGenerationVariations();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const genFields = (schemas?.generation ?? []).slice().sort((a, b) => a.order - b.order);
  const [extras, setExtras] = useState<Record<string, string>>({});
  const setExtra = (id: string, val: string) =>
    setExtras((prev) => ({ ...prev, [id]: val }));

  const [mode, setMode] = useState<CreateGenerationBodyMode>(CreateGenerationBodyMode.hook_script);
  const [variations, setVariations] = useState(3);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [generatedOutput, setGeneratedOutput] = useState<GenerationOutput | null>(null);
  const [generationId, setGenerationId] = useState<number | null>(null);
  const lastInputsRef = useRef<{ mode: CreateGenerationBodyMode; inputs: GenerationInputs } | null>(null);
  const [upgradeDialogOpen, setUpgradeDialogOpen] = useState(false);
  const [upgradeDialogReason, setUpgradeDialogReason] = useState("");

  const resultsTopRef = useRef<HTMLDivElement>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      topic: "",
      audience: "",
      platform: "TikTok",
      tone: "",
      length: "Short",
      cta: "",
      transcript: "",
    },
  });

  const onSubmit = (values: FormValues) => {
    if (mode === CreateGenerationBodyMode.adcopy && !(values.transcript ?? "").trim()) {
      form.setError("transcript", {
        type: "manual",
        message: "For ad-copy-only mode, paste a transcript or describe the source content/image.",
      });
      toast({
        variant: "destructive",
        title: "Transcript or content description required",
        description: "Ad-copy-only mode needs source material to generate from.",
      });
      setAdvancedOpen(true);
      return;
    }
    for (const f of genFields) {
      if (f.required && !(extras[f.id] ?? "").trim()) {
        toast({ variant: "destructive", title: `${f.label} is required` });
        setAdvancedOpen(true);
        return;
      }
    }
    const inputs: GenerationInputs = { topic: values.topic };
    if (values.audience) inputs.audience = values.audience;
    if (values.platform) inputs.platform = values.platform;
    if (values.tone) inputs.tone = values.tone;
    if (values.length) inputs.length = values.length;
    if (values.cta) inputs.cta = values.cta;
    if (values.transcript) inputs.transcript = values.transcript;
    const extrasFiltered = Object.fromEntries(
      Object.entries(extras).filter(([, v]) => v && v.trim() !== "")
    );
    if (Object.keys(extrasFiltered).length) inputs.extras = extrasFiltered;

    lastInputsRef.current = { mode, inputs };
    createGeneration.mutate(
      { data: { mode, variations, inputs } },
      {
        onSuccess: (res) => {
          setGeneratedOutput(res.output);
          setGenerationId(res.id);
          queryClient.invalidateQueries({ queryKey: getListGenerationsQueryKey() });
          setTimeout(() => {
            resultsTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 80);
        },
        onError: (err) => {
          if (err instanceof ApiError && err.status === 402) {
            const data = err.data as QuotaError | undefined;
            setUpgradeDialogReason(
              data?.reason === "trial_expired"
                ? "Your trial has expired."
                : "You have reached your daily generation limit."
            );
            setUpgradeDialogOpen(true);
          } else {
            toast({
              variant: "destructive",
              title: "Generation failed",
              description:
                (err instanceof Error ? err.message : null) || "An error occurred.",
            });
          }
        },
      }
    );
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
          const merged: GenerationOutput = {
            hooks: [...(generatedOutput.hooks ?? []), ...(res.output.hooks ?? [])].slice(0, 5),
            scripts: [...(generatedOutput.scripts ?? []), ...(res.output.scripts ?? [])].slice(0, 5),
            adCopy: [...(generatedOutput.adCopy ?? []), ...(res.output.adCopy ?? [])].slice(0, 5),
          };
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
            setUpgradeDialogReason(
              data?.reason === "trial_expired"
                ? "Your trial has expired."
                : "You have reached your daily generation limit.",
            );
            setUpgradeDialogOpen(true);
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

  const handleCopy = (text: string, type: string, idx: number) => {
    navigator.clipboard.writeText(text);
    toast({ title: "Copied", description: `${type} variation ${idx + 1} copied to clipboard` });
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
          toast({ title: "Edit saved" });
        },
        onError: (err) => {
          toast({
            variant: "destructive",
            title: "Save failed",
            description: (err instanceof Error ? err.message : null) || "An error occurred.",
          });
        }
      }
    );
  };

  const canGenerate = me?.quota?.canGenerate ?? true;

  useEffect(() => {
    if (me?.quota && !me.quota.canGenerate && me.quota.blockReason) {
      if (me.quota.blockReason === "trial_expired") {
        setUpgradeDialogReason("Your trial has expired.");
      } else {
        setUpgradeDialogReason("You have reached your daily generation limit.");
      }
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
  useEffect(() => {
    if (tabs.length && !tabs.find(t => t.key === activeTab)) {
      setActiveTab(tabs[0].key);
    }
  }, [tabs, activeTab]);

  const isPending = createGeneration.isPending;

  return (
    <div className="space-y-6 pb-12">
      {/* Page header */}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-serif font-bold tracking-tight">Create</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Pick a mode, describe your topic, and BlackBull AI will draft high-converting content for you.
          </p>
        </div>
      </div>

      {!canGenerate && me?.quota?.blockReason && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="flex items-center justify-between p-4">
            <div className="flex items-center space-x-3">
              <AlertCircle className="h-5 w-5 text-destructive" />
              <div>
                <p className="font-medium text-destructive text-sm">Generation paused</p>
                <p className="text-xs text-destructive/80">
                  {me.quota.blockReason === "trial_expired" ? "Your free trial has expired." : "You've hit today's free limit."}
                </p>
              </div>
            </div>
            <Button variant="destructive" size="sm" onClick={() => setUpgradeDialogOpen(true)}>Upgrade</Button>
          </CardContent>
        </Card>
      )}

      {/* Mode segmented row */}
      <div className="flex flex-wrap gap-2">
        {MODES.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id as CreateGenerationBodyMode)}
              data-testid={`button-mode-${m.id}`}
              className={`group inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition-all ${
                active
                  ? "border-primary bg-primary text-primary-foreground shadow-sm"
                  : "border-border bg-card hover:border-primary/50 hover:bg-accent"
              }`}
            >
              <Icon className="h-4 w-4" />
              {m.label}
            </button>
          );
        })}
      </div>

      {/* 2-column workspace */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] items-start">
        {/* Form panel */}
        <Card className="lg:sticky lg:top-4 overflow-hidden">
          <CardContent className="p-5 space-y-5">
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" id="generate-form">
                <FormField
                  control={form.control}
                  name="topic"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Topic</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="What do you want to talk about? e.g. 5 ways small businesses can save on taxes."
                          className="min-h-[88px] resize-none text-base"
                          data-testid="input-topic"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="platform"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Platform</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-platform">
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="TikTok">TikTok</SelectItem>
                            <SelectItem value="Instagram Reels">Instagram Reels</SelectItem>
                            <SelectItem value="YouTube Shorts">YouTube Shorts</SelectItem>
                            <SelectItem value="LinkedIn">LinkedIn</SelectItem>
                            <SelectItem value="Twitter">Twitter</SelectItem>
                            <SelectItem value="Other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="length"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Length</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-length">
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="Short">Short</SelectItem>
                            <SelectItem value="Medium">Medium</SelectItem>
                            <SelectItem value="Long">Long</SelectItem>
                          </SelectContent>
                        </Select>
                      </FormItem>
                    )}
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Variations</Label>
                  <NumberStepper
                    value={variations}
                    onChange={setVariations}
                    min={1}
                    max={5}
                    testId="variations"
                  />
                </div>

                {/* Advanced disclosure */}
                <button
                  type="button"
                  onClick={() => setAdvancedOpen((o) => !o)}
                  className="flex w-full items-center justify-between rounded-md border border-dashed border-border px-3 py-2 text-sm text-muted-foreground hover:bg-accent transition"
                  data-testid="button-toggle-advanced"
                >
                  <span>Advanced options {mode === CreateGenerationBodyMode.adcopy && <span className="text-destructive">*</span>}</span>
                  {advancedOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>

                {advancedOpen && (
                  <div className="space-y-4 rounded-md bg-muted/30 p-4">
                    <FormField
                      control={form.control}
                      name="audience"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs">Target audience</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Small business owners" data-testid="input-audience" {...field} />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="tone"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs">Tone</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Confident, witty" data-testid="input-tone" {...field} />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="cta"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs">Call to action</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g. Click link in bio" data-testid="input-cta" {...field} />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="transcript"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs">
                            Source transcript / notes
                            {mode === CreateGenerationBodyMode.adcopy ? (
                              <span className="text-destructive"> *</span>
                            ) : (
                              <span className="text-muted-foreground"> (optional)</span>
                            )}
                          </FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Paste a transcript, blog post, or notes to use as source material…"
                              className="min-h-[100px]"
                              data-testid="textarea-transcript"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    {genFields.length > 0 && (
                      <div className="space-y-3">
                        {genFields.map((f) => (
                          <DynamicGenField
                            key={f.id}
                            field={f}
                            value={extras[f.id] ?? ""}
                            onChange={(v) => setExtra(f.id, v)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  disabled={!canGenerate || isPending}
                  data-testid="button-generate"
                >
                  {isPending ? (
                    <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Generating…</>
                  ) : (
                    <><Sparkles className="mr-2 h-4 w-4" /> Generate</>
                  )}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>

        {/* Results panel */}
        <div ref={resultsTopRef}>
          {!generatedOutput && !isPending && <EmptyResults mode={mode} />}
          {!generatedOutput && isPending && <LoadingResults />}
          {generatedOutput && (
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/30 px-4 py-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <span className="text-sm font-semibold">Your results</span>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleMoreVariations}
                    disabled={isPending || !canGenerate || !lastInputsRef.current || isOutputAtCap(generatedOutput)}
                    data-testid="button-more-variations"
                    title={isOutputAtCap(generatedOutput) ? "Maximum 5 variations per category" : "Generate additional variations"}
                  >
                    {isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <Plus className="mr-1.5 h-3.5 w-3.5" />}
                    More
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={form.handleSubmit(onSubmit)}
                    disabled={isPending || !canGenerate}
                    data-testid="button-regenerate"
                  >
                    {isPending ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <RotateCw className="mr-1.5 h-3.5 w-3.5" />}
                    Regenerate
                  </Button>
                </div>
              </div>

              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="w-full justify-start rounded-none border-b border-border bg-transparent px-2 h-auto p-0">
                  {tabs.map((t) => {
                    const Icon = t.icon;
                    return (
                      <TabsTrigger
                        key={t.key}
                        value={t.key}
                        className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:shadow-none px-4 py-3 text-sm font-medium gap-2"
                        data-testid={`tab-${t.key}`}
                      >
                        <Icon className="h-4 w-4" />
                        {t.label}
                        <span className="ml-1 rounded-full bg-muted px-1.5 text-xs font-normal tabular-nums">{t.items.length}</span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>

                {tabs.map((t) => (
                  <TabsContent key={t.key} value={t.key} className="m-0 p-4 space-y-3">
                    {t.items.map((text, idx) => (
                      <VariationCard
                        key={`${t.key}-${idx}`}
                        type={t.key}
                        idx={idx}
                        text={text}
                        onCopy={() => handleCopy(text, t.label, idx)}
                        onSave={(newText) => handleSaveEdit(t.key, idx, newText)}
                      />
                    ))}
                  </TabsContent>
                ))}
              </Tabs>
            </Card>
          )}
        </div>
      </div>

      <Dialog open={upgradeDialogOpen} onOpenChange={setUpgradeDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upgrade to Continue</DialogTitle>
            <DialogDescription>{upgradeDialogReason}</DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <p className="text-sm text-muted-foreground mb-4">
              Subscribe to a paid plan on the BlackBull Marketplace to unlock unlimited generations.
            </p>
            <Button
              className="w-full"
              onClick={() => {
                const url = me?.quota?.upgradeUrl;
                if (url) window.open(url, "_blank", "noopener,noreferrer");
                setUpgradeDialogOpen(false);
              }}
              disabled={!me?.quota?.upgradeUrl}
              data-testid="button-marketplace"
            >
              Visit BlackBull Marketplace
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EmptyResults({ mode }: { mode: CreateGenerationBodyMode }) {
  const label = MODES.find((m) => m.id === mode)?.label ?? "content";
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center justify-center text-center py-16 px-6">
        <div className="rounded-full bg-primary/10 p-4 mb-4">
          <Sparkles className="h-8 w-8 text-primary" />
        </div>
        <h3 className="text-lg font-serif font-semibold">Your {label.toLowerCase()} will appear here</h3>
        <p className="text-sm text-muted-foreground mt-2 max-w-sm">
          Fill in a topic on the left and hit <span className="font-medium text-foreground">Generate</span>. Each variation will be editable and copyable in one click.
        </p>
      </CardContent>
    </Card>
  );
}

function LoadingResults() {
  return (
    <Card>
      <CardContent className="py-12 px-6 space-y-4">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Drafting your content with BlackBull AI…
        </div>
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="rounded-md border border-border p-4 space-y-2 animate-pulse">
              <div className="h-3 w-3/4 bg-muted rounded" />
              <div className="h-3 w-2/3 bg-muted rounded" />
              <div className="h-3 w-1/2 bg-muted rounded" />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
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
      <div className="space-y-1.5">
        <Label htmlFor={`gen-extra-${field.id}`} className="text-xs">
          {field.label}
          {field.required ? " *" : ""}
        </Label>
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger id={`gen-extra-${field.id}`} data-testid={`select-gen-extra-${field.id}`}>
            <SelectValue placeholder={field.placeholder ?? "Select..."} />
          </SelectTrigger>
          <SelectContent>
            {(field.options ?? []).map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }
  if (field.type === "textarea") {
    return (
      <div className="space-y-1.5">
        <Label htmlFor={`gen-extra-${field.id}`} className="text-xs">
          {field.label}
          {field.required ? " *" : ""}
        </Label>
        <Textarea
          id={`gen-extra-${field.id}`}
          rows={3}
          placeholder={field.placeholder ?? ""}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={`input-gen-extra-${field.id}`}
        />
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      <Label htmlFor={`gen-extra-${field.id}`} className="text-xs">
        {field.label}
        {field.required ? " *" : ""}
      </Label>
      <Input
        id={`gen-extra-${field.id}`}
        type={field.type === "email" ? "email" : field.type === "tel" ? "tel" : "text"}
        placeholder={field.placeholder ?? ""}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={`input-gen-extra-${field.id}`}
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
  const dec = () => onChange(Math.max(min, value - 1));
  const inc = () => onChange(Math.min(max, value + 1));
  return (
    <div
      className="inline-flex items-center rounded-md border border-border bg-background"
      data-testid={`stepper-${testId}`}
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-9 w-9 rounded-r-none p-0"
        onClick={dec}
        disabled={value <= min}
        aria-label="Decrease"
        data-testid={`button-${testId}-dec`}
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
        className="h-9 w-9 rounded-l-none p-0"
        onClick={inc}
        disabled={value >= max}
        aria-label="Increase"
        data-testid={`button-${testId}-inc`}
      >
        <Plus className="h-4 w-4" />
      </Button>
    </div>
  );
}

function VariationCard({
  type,
  idx,
  text,
  onCopy,
  onSave
}: {
  type: string;
  idx: number;
  text: string;
  onCopy: () => void;
  onSave: (text: string) => void;
}) {
  const [value, setValue] = useState(text);
  const [isEditing, setIsEditing] = useState(false);

  useEffect(() => { setValue(text); }, [text]);

  const handleSave = () => {
    onSave(value);
    setIsEditing(false);
  };

  return (
    <div
      className="group rounded-lg border border-border bg-card p-4 transition hover:border-primary/40 hover:shadow-sm"
      data-testid={`card-variation-${type}-${idx}`}
    >
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-primary text-[10px] font-bold">
            {idx + 1}
          </span>
          Variation {idx + 1}
        </div>
        <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition">
          {isEditing ? (
            <Button variant="default" size="sm" onClick={handleSave} data-testid={`button-save-${type}-${idx}`}>
              <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
              Save
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setIsEditing(true)}>
              Edit
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={onCopy} data-testid={`button-copy-${type}-${idx}`}>
            <Copy className="h-3.5 w-3.5 mr-1.5" />
            Copy
          </Button>
        </div>
      </div>
      {isEditing ? (
        <Textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="min-h-[120px] text-sm"
        />
      ) : (
        <div className="whitespace-pre-wrap text-sm leading-relaxed">{text}</div>
      )}
    </div>
  );
}
