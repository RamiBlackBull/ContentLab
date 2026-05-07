import { useState, useRef, useEffect } from "react";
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { useToast } from "@/hooks/use-toast";
import { Loader2, Copy, CheckCircle2, AlertTriangle, AlertCircle } from "lucide-react";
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
  { id: CreateGenerationBodyMode.hook, label: "Hooks only" },
  { id: CreateGenerationBodyMode.hook_script, label: "Hooks + Script" },
  { id: CreateGenerationBodyMode.hook_script_adcopy, label: "Hooks + Script + Ad Copy" },
  { id: CreateGenerationBodyMode.script, label: "Script only" },
  { id: CreateGenerationBodyMode.adcopy, label: "Ad Copy only" },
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
  const [generatedOutput, setGeneratedOutput] = useState<GenerationOutput | null>(null);
  const [generationId, setGenerationId] = useState<number | null>(null);
  const lastInputsRef = useRef<{ mode: CreateGenerationBodyMode; inputs: GenerationInputs } | null>(null);
  const [upgradeDialogOpen, setUpgradeDialogOpen] = useState(false);
  const [upgradeDialogReason, setUpgradeDialogReason] = useState("");

  const resultsRef = useRef<HTMLDivElement>(null);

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
      return;
    }
    for (const f of genFields) {
      if (f.required && !(extras[f.id] ?? "").trim()) {
        toast({
          variant: "destructive",
          title: `${f.label} is required`,
        });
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
            resultsRef.current?.scrollIntoView({ behavior: "smooth" });
          }, 100);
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
                (err instanceof Error ? err.message : null) ||
                "An error occurred.",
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

  const isOutputAtCap = (out: GenerationOutput): boolean => {
    return Math.max(out.hooks?.length ?? 0, out.scripts?.length ?? 0, out.adCopy?.length ?? 0) >= 5;
  };

  const handleCopy = (text: string, type: string, idx: number) => {
    navigator.clipboard.writeText(text);
    toast({
      title: "Copied to clipboard",
      description: `Copied ${type} variation ${idx + 1}`,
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
          toast({ title: "Edit saved" });
        },
        onError: (err) => {
          toast({
            variant: "destructive",
            title: "Save failed",
            description:
              (err instanceof Error ? err.message : null) ||
              "An error occurred.",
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

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1 className="text-3xl font-serif font-bold">New Generation</h1>
        <p className="text-muted-foreground mt-1">Create highly converting content with BlackBull AI.</p>
      </div>

      {!canGenerate && me?.quota?.blockReason && (
        <Card className="border-destructive/50 bg-destructive/5">
          <CardContent className="flex items-center justify-between p-6">
            <div className="flex items-center space-x-4">
              <AlertCircle className="h-6 w-6 text-destructive" />
              <div>
                <p className="font-medium text-destructive">Generation blocked</p>
                <p className="text-sm text-destructive/80">
                  {me.quota.blockReason === "trial_expired" ? "Your free trial has expired." : "You have reached your daily limit."}
                </p>
              </div>
            </div>
            <Button variant="destructive" onClick={() => setUpgradeDialogOpen(true)}>Upgrade Plan</Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Generation Mode</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {MODES.map((m) => (
              <Card
                key={m.id}
                className={`cursor-pointer transition-colors ${
                  mode === m.id ? "border-primary bg-primary/5" : "hover:border-primary/50"
                }`}
                onClick={() => setMode(m.id as CreateGenerationBodyMode)}
                data-testid={`button-mode-${m.id}`}
              >
                <CardContent className="p-4 text-center">
                  <p className="text-sm font-medium">{m.label}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Configuration</CardTitle>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="grid md:grid-cols-2 gap-6">
                <FormField
                  control={form.control}
                  name="topic"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Topic *</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. 5 ways to save money" data-testid="input-topic" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                
                <FormField
                  control={form.control}
                  name="audience"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Target Audience</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Small business owners" data-testid="input-audience" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="platform"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Platform</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-platform">
                            <SelectValue placeholder="Select platform" />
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
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="tone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Tone</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Engaging, professional" data-testid="input-tone" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="length"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Length</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-length">
                            <SelectValue placeholder="Select length" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="Short">Short</SelectItem>
                          <SelectItem value="Medium">Medium</SelectItem>
                          <SelectItem value="Long">Long</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="cta"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Call to Action</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Click link in bio" data-testid="input-cta" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="transcript"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Source Transcript / Notes
                      {mode === CreateGenerationBodyMode.adcopy ? (
                        <span className="text-destructive"> *</span>
                      ) : (
                        <span className="text-muted-foreground"> (Optional)</span>
                      )}
                    </FormLabel>
                    <FormControl>
                      <Textarea 
                        placeholder="Paste existing video transcript, blog post, or unstructured notes here to use as context..."
                        className="h-32"
                        data-testid="textarea-transcript"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {genFields.length > 0 && (
                <div className="grid md:grid-cols-2 gap-6">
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

              <div className="space-y-4">
                <Label>Number of Variations ({variations})</Label>
                <Slider
                  min={1}
                  max={5}
                  step={1}
                  value={[variations]}
                  onValueChange={(vals) => setVariations(vals[0])}
                  className="w-full md:w-1/2"
                  data-testid="slider-variations"
                />
              </div>

              <div className="flex justify-end pt-4 border-t border-border">
                <Button 
                  type="submit" 
                  size="lg" 
                  disabled={!canGenerate || createGeneration.isPending}
                  data-testid="button-generate"
                >
                  {createGeneration.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Generate Content
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>

      {generatedOutput && (
        <div ref={resultsRef} className="space-y-6 pt-8">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-serif font-bold">Results</h2>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={handleMoreVariations}
                disabled={createGeneration.isPending || !canGenerate || !lastInputsRef.current || isOutputAtCap(generatedOutput)}
                data-testid="button-more-variations"
                title={isOutputAtCap(generatedOutput) ? "Maximum 5 variations per category" : "Generate additional variations and append to the existing results"}
              >
                {createGeneration.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                More variations
              </Button>
              <Button
                variant="outline"
                onClick={form.handleSubmit(onSubmit)}
                disabled={createGeneration.isPending || !canGenerate}
                data-testid="button-regenerate"
              >
                {createGeneration.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Regenerate
              </Button>
            </div>
          </div>
          <div className="grid md:grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            
            {generatedOutput.hooks && generatedOutput.hooks.length > 0 && (
              <div className="space-y-4">
                <h3 className="text-lg font-medium flex items-center gap-2">
                  Hooks
                  <span className="bg-primary/10 text-primary text-xs px-2 py-1 rounded-full">{generatedOutput.hooks.length}</span>
                </h3>
                {generatedOutput.hooks.map((text, idx) => (
                  <VariationCard 
                    key={`hook-${idx}`}
                    type="hooks"
                    idx={idx}
                    text={text}
                    onCopy={() => handleCopy(text, "Hook", idx)}
                    onSave={(newText) => handleSaveEdit("hooks", idx, newText)}
                  />
                ))}
              </div>
            )}

            {generatedOutput.scripts && generatedOutput.scripts.length > 0 && (
              <div className="space-y-4">
                <h3 className="text-lg font-medium flex items-center gap-2">
                  Scripts
                  <span className="bg-primary/10 text-primary text-xs px-2 py-1 rounded-full">{generatedOutput.scripts.length}</span>
                </h3>
                {generatedOutput.scripts.map((text, idx) => (
                  <VariationCard 
                    key={`script-${idx}`}
                    type="scripts"
                    idx={idx}
                    text={text}
                    onCopy={() => handleCopy(text, "Script", idx)}
                    onSave={(newText) => handleSaveEdit("scripts", idx, newText)}
                  />
                ))}
              </div>
            )}

            {generatedOutput.adCopy && generatedOutput.adCopy.length > 0 && (
              <div className="space-y-4">
                <h3 className="text-lg font-medium flex items-center gap-2">
                  Ad Copy
                  <span className="bg-primary/10 text-primary text-xs px-2 py-1 rounded-full">{generatedOutput.adCopy.length}</span>
                </h3>
                {generatedOutput.adCopy.map((text, idx) => (
                  <VariationCard 
                    key={`adcopy-${idx}`}
                    type="adCopy"
                    idx={idx}
                    text={text}
                    onCopy={() => handleCopy(text, "Ad Copy", idx)}
                    onSave={(newText) => handleSaveEdit("adCopy", idx, newText)}
                  />
                ))}
              </div>
            )}

          </div>
        </div>
      )}

      <Dialog open={upgradeDialogOpen} onOpenChange={setUpgradeDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Upgrade to Continue</DialogTitle>
            <DialogDescription>
              {upgradeDialogReason}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <p className="text-sm text-muted-foreground mb-6">
              Subscribe to a paid plan on the BlackBull Marketplace to unlock unlimited generations.
            </p>
            <Button
              className="w-full"
              onClick={() => {
                const url = me?.quota?.upgradeUrl;
                if (url) {
                  window.open(url, "_blank", "noopener,noreferrer");
                }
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
      <div className="space-y-2">
        <Label htmlFor={`gen-extra-${field.id}`}>
          {field.label}
          {field.required ? " *" : ""}
        </Label>
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger id={`gen-extra-${field.id}`} data-testid={`select-gen-extra-${field.id}`}>
            <SelectValue placeholder={field.placeholder ?? "Select..."} />
          </SelectTrigger>
          <SelectContent>
            {(field.options ?? []).map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }
  if (field.type === "textarea") {
    return (
      <div className="space-y-2 md:col-span-2">
        <Label htmlFor={`gen-extra-${field.id}`}>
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
    <div className="space-y-2">
      <Label htmlFor={`gen-extra-${field.id}`}>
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

  useEffect(() => {
    setValue(text);
  }, [text]);

  const handleSave = () => {
    onSave(value);
    setIsEditing(false);
  };

  return (
    <Card data-testid={`card-variation-${type}-${idx}`}>
      <CardContent className="p-4 space-y-4">
        {isEditing ? (
          <Textarea 
            value={value} 
            onChange={(e) => setValue(e.target.value)} 
            className="min-h-[100px] text-sm font-medium"
          />
        ) : (
          <div className="whitespace-pre-wrap text-sm">{text}</div>
        )}
        <div className="flex items-center gap-2 justify-end">
          <Button 
            variant="outline" 
            size="sm" 
            onClick={onCopy}
            data-testid={`button-copy-${type}-${idx}`}
          >
            <Copy className="h-4 w-4 mr-2" />
            Copy
          </Button>
          {isEditing ? (
            <Button 
              variant="default" 
              size="sm" 
              onClick={handleSave}
              data-testid={`button-save-${type}-${idx}`}
            >
              <CheckCircle2 className="h-4 w-4 mr-2" />
              Save edits
            </Button>
          ) : (
            <Button 
              variant="secondary" 
              size="sm" 
              onClick={() => setIsEditing(true)}
            >
              Edit
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
