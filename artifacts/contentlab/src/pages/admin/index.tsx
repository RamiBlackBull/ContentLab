import { useState, useMemo, useEffect } from "react";
import { useLocation } from "wouter";
import { format } from "date-fns";
import {
  useGetUsageStats,
  useListUsers,
  useListPrompts,
  useUpdatePrompt,
  useTestPrompt,
  useGetSettings,
  useUpdateSettings,
  useGetAdminLanding,
  useUpdateLanding,
  useListKb,
  useCreateKb,
  useUpdateKb,
  useDeleteKb,
  useUploadKb,
  useReindexKb,
  useListAdmins,
  useCreateAdmin,
  useDeleteAdmin,
  useChangeAdminPassword,
  useResetAdminPassword,
  useGetFormSchemas,
  useUpdateFormSchemas,
  getListPromptsQueryKey,
  getGetSettingsQueryKey,
  getGetAdminLandingQueryKey,
  getListKbQueryKey,
  getListAdminsQueryKey,
  getGetFormSchemasQueryKey,
  GenerationOutput,
  GenerationDebug,
  Settings,
  LandingContent,
  KbEntry,
  FormField,
  FormSchemas,
  FormFieldType,
} from "@workspace/api-client-react";
import { removeAdminToken } from "@/lib/auth";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { DateRangePicker, computePresetRange, type SelectedRange } from "./date-range-picker";
import { DeltaBadge } from "./delta-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from "recharts";
import { LogOut, Plus, Minus, Trash2, Download, CheckCircle2, Loader2, Edit, KeyRound, Upload, RefreshCw, GripVertical, ArrowUp, ArrowDown, Copy, ArrowLeft } from "lucide-react";

export default function AdminIndex() {
  const [, setLocation] = useLocation();

  const handleSignOut = () => {
    removeAdminToken();
    setLocation("~/admin/login");
  };

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-950 flex flex-col font-sans">
      <header className="h-16 border-b border-zinc-200 bg-white flex items-center justify-between px-6 shrink-0 sticky top-0 z-10">
        <span className="font-serif font-bold text-xl">ContentLab Admin</span>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => setLocation("~/app")} data-testid="button-back-to-app">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to app
          </Button>
          <Button variant="ghost" size="sm" onClick={handleSignOut}>
            <LogOut className="h-4 w-4 mr-2" />
            Sign Out
          </Button>
        </div>
      </header>

      <main className="flex-1 p-6 max-w-[1600px] w-full mx-auto">
        <Tabs defaultValue="overview" className="space-y-6">
          <TabsList className="bg-zinc-100 border border-zinc-200 p-1">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="leads">Leads & Users</TabsTrigger>
            <TabsTrigger value="prompts">Prompts</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
            <TabsTrigger value="landing">Landing Page</TabsTrigger>
            <TabsTrigger value="kb">Knowledge Base</TabsTrigger>
            <TabsTrigger value="forms">Forms</TabsTrigger>
            <TabsTrigger value="admins">Admins</TabsTrigger>
          </TabsList>

          <TabsContent value="overview"><OverviewTab /></TabsContent>
          <TabsContent value="leads"><LeadsTab /></TabsContent>
          <TabsContent value="prompts"><PromptsTab /></TabsContent>
          <TabsContent value="settings"><SettingsTab /></TabsContent>
          <TabsContent value="landing"><LandingTab /></TabsContent>
          <TabsContent value="kb"><KbTab /></TabsContent>
          <TabsContent value="forms"><FormsTab /></TabsContent>
          <TabsContent value="admins"><AdminsTab /></TabsContent>
        </Tabs>
      </main>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tabs Components
// ---------------------------------------------------------------------------

const SERIES_TITLES: Record<string, string> = {
  hour: "Generations (hourly)",
  day: "Generations (daily)",
  week: "Generations (weekly)",
  month: "Generations (monthly)",
};

function OverviewTab() {
  const [range, setRange] = useState<SelectedRange>(() => computePresetRange("last7"));
  const [compare, setCompare] = useState(true);

  const params = useMemo(() => {
    const tzOffset = new Date().getTimezoneOffset();
    return range.start && range.end
      ? { start: range.start.toISOString(), end: range.end.toISOString(), tzOffset }
      : { tzOffset };
  }, [range]);

  const { data: stats, isLoading } = useGetUsageStats(params);

  const showDelta = compare && Boolean(stats?.hasComparison);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h2 className="text-lg font-semibold">Overview</h2>
        <div className="flex flex-wrap items-center gap-3 sm:gap-4">
          <label className="flex items-center gap-2 text-sm text-zinc-600 cursor-pointer" data-testid="toggle-compare">
            <Switch checked={compare} onCheckedChange={setCompare} />
            vs previous period
          </label>
          <DateRangePicker value={range} onChange={setRange} />
        </div>
      </div>

      {isLoading || !stats ? (
        <div className="animate-pulse flex gap-4"><div className="h-32 bg-zinc-200 rounded w-full"></div></div>
      ) : (
      <>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-zinc-500">Total Users</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-3xl font-bold">{stats.totalUsers}</div>
              <DeltaBadge current={stats.metrics.newUsers.current} previous={stats.metrics.newUsers.previous} show={showDelta} />
            </div>
            <div className="text-xs text-zinc-500 mt-1">all time &middot; +{stats.metrics.newUsers.current} this period</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-zinc-500">Total Generations</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-3xl font-bold">{stats.metrics.generations.current}</div>
              <DeltaBadge current={stats.metrics.generations.current} previous={stats.metrics.generations.previous} show={showDelta} />
            </div>
            <div className="text-xs text-zinc-500 mt-1">in selected period</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-zinc-500">Trials Started</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-3xl font-bold">{stats.metrics.trialsStarted.current}</div>
              <DeltaBadge current={stats.metrics.trialsStarted.current} previous={stats.metrics.trialsStarted.previous} show={showDelta} />
            </div>
            <div className="text-xs text-zinc-500 mt-1">in selected period</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-zinc-500">Subscribed</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-3xl font-bold">{stats.subscribedUsers}</div>
              <DeltaBadge current={stats.metrics.newSubscriptions.current} previous={stats.metrics.newSubscriptions.previous} show={showDelta} />
            </div>
            <div className="text-xs text-zinc-500 mt-1">{stats.conversionRate}% conversion &middot; all time</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle>{SERIES_TITLES[stats.seriesGranularity] ?? "Generations"}</CardTitle></CardHeader>
          <CardContent className="h-80">
            {stats.series.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-zinc-500">No generations in this period.</div>
            ) : (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={stats.series}>
                <XAxis dataKey="label" fontSize={12} tickLine={false} axisLine={false} minTickGap={16} />
                <YAxis fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip />
                <Line type="monotone" dataKey="count" stroke="#18181b" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6 flex flex-col">
          <Card className="flex-1">
            <CardHeader><CardTitle>Top Platforms</CardTitle></CardHeader>
            <CardContent className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.topPlatforms} layout="vertical">
                  <XAxis type="number" hide />
                  <YAxis dataKey="platform" type="category" width={100} fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#18181b" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
          
          <Card className="flex-1">
            <CardHeader><CardTitle>Mode Breakdown</CardTitle></CardHeader>
            <CardContent className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.modeBreakdown} layout="vertical">
                  <XAxis type="number" hide />
                  <YAxis dataKey="mode" type="category" width={100} fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#71717a" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader><CardTitle>Top Topics</CardTitle></CardHeader>
        <CardContent>
          {stats.topTopics.length === 0 ? (
            <p className="text-sm text-zinc-500">No generations yet.</p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {stats.topTopics.map((t) => (
                <li key={t.topic} className="flex items-center justify-between py-2 text-sm">
                  <span className="truncate pr-4">{t.topic}</span>
                  <span className="text-zinc-500 tabular-nums">{t.count}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      </>
      )}
    </div>
  );
}

function LeadsTab() {
  const { data: users, isLoading } = useListUsers();
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    if (!users) return [];
    if (!search) return users;
    const lower = search.toLowerCase();
    return users.filter(u => 
      u.firstName.toLowerCase().includes(lower) || 
      u.lastName.toLowerCase().includes(lower) || 
      u.email.toLowerCase().includes(lower) || 
      (u.businessName && u.businessName.toLowerCase().includes(lower))
    );
  }, [users, search]);

  const handleDownload = () => {
    if (!filtered.length) return;
    
    const headers = ["ID", "Name", "Email", "Phone", "Business", "Signed Up", "Generations", "Subscribed"];
    const rows = filtered.map(u => [
      u.id,
      `"${u.firstName} ${u.lastName}"`,
      `"${u.email}"`,
      `"${u.phone}"`,
      `"${u.businessName || ''}"`,
      `"${u.createdAt}"`,
      u.generationCount,
      u.hasSubscription
    ]);

    const csvContent = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.setAttribute("download", `leads-${format(new Date(), "yyyy-MM-dd")}.csv`);
    a.click();
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4 border-b">
        <div className="flex items-center gap-4 flex-1">
          <CardTitle>Users & Leads</CardTitle>
          <Input 
            placeholder="Search name, email, business..." 
            value={search} 
            onChange={e => setSearch(e.target.value)} 
            className="max-w-sm ml-4"
          />
        </div>
        <Button onClick={handleDownload} variant="outline" data-testid="button-download-csv">
          <Download className="mr-2 h-4 w-4" /> Download CSV
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email / Phone</TableHead>
                <TableHead>Business</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead>Usage</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8">Loading...</TableCell></TableRow>
              ) : filtered.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center py-8">No users found</TableCell></TableRow>
              ) : (
                filtered.map(user => (
                  <TableRow key={user.id} data-testid={`row-lead-${user.id}`}>
                    <TableCell className="font-medium">{user.firstName} {user.lastName}</TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span>{user.email}</span>
                        <span className="text-xs text-zinc-500">{user.phone}</span>
                      </div>
                    </TableCell>
                    <TableCell>{user.businessName || "-"}</TableCell>
                    <TableCell>
                      <div className="flex flex-col text-sm">
                        <span>{format(new Date(user.createdAt), "MMM d, yyyy")}</span>
                        <span className="text-xs text-zinc-500">Trial: {format(new Date(user.trialStartedAt), "MMM d")}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col text-sm">
                        <span>{user.generationCount} gens</span>
                        {user.lastGenerationAt && <span className="text-xs text-zinc-500">Last: {format(new Date(user.lastGenerationAt), "MMM d")}</span>}
                      </div>
                    </TableCell>
                    <TableCell>
                      {user.hasSubscription ? (
                        <Badge className="bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 border-emerald-200">Pro</Badge>
                      ) : (
                        <Badge variant="secondary">Trial</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function PromptsTab() {
  const { data: prompts } = useListPrompts();
  const updatePrompt = useUpdatePrompt();
  const testPrompt = useTestPrompt();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [mode, setMode] = useState("hook");
  const [promptText, setPromptText] = useState("");
  
  // Test state
  const [testTopic, setTestTopic] = useState("AI in Marketing");
  const [testVars, setTestVars] = useState(1);
  const [testResult, setTestResult] = useState<GenerationOutput | null>(null);
  const [testDebug, setTestDebug] = useState<GenerationDebug | null>(null);

  // Sync text when mode changes or data loads
  useEffect(() => {
    if (prompts) {
      const p = prompts.find(x => x.mode === mode);
      if (p) setPromptText(p.systemPrompt);
    }
  }, [prompts, mode]);

  const handleSave = () => {
    updatePrompt.mutate(
      { mode, data: { systemPrompt: promptText } },
      {
        onSuccess: () => {
          toast({ title: "Prompt updated" });
          queryClient.invalidateQueries({ queryKey: getListPromptsQueryKey() });
        },
        onError: () => toast({ variant: "destructive", title: "Save failed" })
      }
    );
  };

  const handleTest = () => {
    setTestResult(null);
    setTestDebug(null);
    testPrompt.mutate(
      { mode, data: { inputs: { topic: testTopic }, variations: testVars } },
      {
        onSuccess: (res) => {
          setTestResult(res.output);
          setTestDebug(res.debug);
        },
        onError: (err) =>
          toast({
            variant: "destructive",
            title: "Test failed",
            description:
              (err instanceof Error ? err.message : null) ||
              "An error occurred.",
          }),
      }
    );
  };

  return (
    <div className="grid lg:grid-cols-2 gap-6 items-start">
      <Card>
        <CardHeader>
          <CardTitle>System Prompts</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Component Mode</Label>
            <Select value={mode} onValueChange={setMode}>
              <SelectTrigger data-testid="select-mode">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="hook">Hook</SelectItem>
                <SelectItem value="script">Script</SelectItem>
                <SelectItem value="adcopy">Ad Copy</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <Label>System Prompt Template</Label>
              <span className="text-xs text-zinc-500">Variables like {'{{inputs}}'} are replaced at runtime</span>
            </div>
            <Textarea 
              value={promptText} 
              onChange={e => setPromptText(e.target.value)} 
              className="h-[400px] font-mono text-sm leading-relaxed" 
              data-testid="textarea-prompt"
            />
          </div>
          <Button onClick={handleSave} disabled={updatePrompt.isPending} data-testid="button-save-prompt">
            {updatePrompt.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save New Version
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Test Sandbox</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="test-topic">Test Topic</Label>
            <Input
              id="test-topic"
              value={testTopic}
              onChange={e => setTestTopic(e.target.value)}
              placeholder="e.g. AI in Marketing"
              data-testid="input-test-topic"
            />
            <p className="text-xs text-muted-foreground">Type any topic to test how this prompt performs.</p>
          </div>
          <div className="space-y-2">
            <Label>Variations</Label>
            <AdminNumberStepper value={testVars} onChange={setTestVars} min={1} max={5} testId="test-variations" />
          </div>
          <Button variant="secondary" onClick={handleTest} disabled={testPrompt.isPending || !testTopic.trim()} data-testid="button-test-prompt">
            {testPrompt.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Run Test
          </Button>

          {testDebug && <KbContextPanel debug={testDebug} />}
          {testResult && <TestResultPreview output={testResult} />}
        </CardContent>
      </Card>
    </div>
  );
}

function KbContextPanel({ debug }: { debug: GenerationDebug }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="mt-6 space-y-4" data-testid="kb-context-panel">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="hover-elevate flex w-full items-center justify-between rounded-md border border-zinc-200 bg-white px-4 py-3 text-left"
      >
        <span className="text-sm font-semibold">
          Knowledge base context - {debug.components.length} component{debug.components.length === 1 ? "" : "s"}
        </span>
        {open ? <ArrowUp className="h-4 w-4 text-zinc-500" /> : <ArrowDown className="h-4 w-4 text-zinc-500" />}
      </button>
      {open && debug.components.map((c, i) => (
        <ComponentKbCard key={i} c={c} />
      ))}
    </div>
  );
}

function ComponentKbCard({ c }: { c: GenerationDebug["components"][number] }) {
  const [showPrompt, setShowPrompt] = useState(false);
  const kb = c.kb;
  const includedChars = kb.includedEntries.reduce((sum, e) => sum + e.bodyChars, 0);
  const approxTokens = Math.round(kb.totalChars / 4);
  const componentLabel: Record<string, string> = { hook: "Hooks", script: "Scripts", adcopy: "Ad copy" };
  return (
    <div className="rounded-md border border-zinc-200 bg-white">
      <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">{componentLabel[c.component] ?? c.component}</span>
          <Badge variant="secondary" className="text-[10px]">{kb.includedEntries.length} full entries loaded</Badge>
          <Badge variant="secondary" className="text-[10px]">+{kb.semantic.length} semantic chunks</Badge>
          {kb.tagSampled.length > 0 && (
            <Badge variant="secondary" className="text-[10px]">+{kb.tagSampled.length} tagged refs</Badge>
          )}
          {kb.includedEntries.length === 0 && kb.semantic.length === 0 && (
            <Badge className="text-[10px] bg-amber-100 text-amber-800 hover:bg-amber-100 border border-amber-200">
              KB not used - no entries of matching type exist
            </Badge>
          )}
        </div>
        <span className="text-xs text-zinc-500 tabular-nums">
          {kb.totalChars.toLocaleString()} chars · ~{approxTokens.toLocaleString()} tokens
        </span>
      </div>

      <div className="px-4 py-3 space-y-4 text-sm">
        <div>
          <Label className="text-xs uppercase tracking-wide text-zinc-500">
            Full entries injected ({kb.includedEntries.length} · {includedChars.toLocaleString()} chars)
          </Label>
          {kb.includedEntries.length === 0 ? (
            <div className="mt-1 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
              You have no KB entries with a type that maps to <span className="font-mono">{c.component}</span>. Upload one in the Knowledge Base tab.
            </div>
          ) : (
            <ul className="mt-1 space-y-1">
              {kb.includedEntries.map((e) => (
                <li key={e.entryId} className="flex items-center justify-between rounded border border-zinc-200 px-2 py-1 text-xs">
                  <span className="truncate font-medium text-zinc-700">{e.entryTitle}</span>
                  <span className="text-zinc-500 shrink-0 ml-2">{e.entryType} · {e.bodyChars.toLocaleString()} chars</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label className="text-xs uppercase tracking-wide text-zinc-500">Search query</Label>
            <div className="mt-1 rounded bg-zinc-50 border border-zinc-200 px-2 py-1 text-xs font-mono">
              {kb.query || <span className="text-zinc-400">(empty)</span>}
            </div>
            <Label className="text-xs uppercase tracking-wide text-zinc-500 mt-3 block">Match tokens</Label>
            <div className="mt-1 flex flex-wrap gap-1">
              {kb.queryTokens.length === 0 ? (
                <span className="text-xs text-zinc-400">none</span>
              ) : (
                kb.queryTokens.map((t) => (
                  <Badge key={t} variant="secondary" className="text-[10px]">{t}</Badge>
                ))
              )}
            </div>
          </div>
          <div>
            <Label className="text-xs uppercase tracking-wide text-zinc-500">Tag bank lookup tags</Label>
            <div className="mt-1 flex flex-wrap gap-1">
              {kb.requestedTags.length === 0 ? (
                <span className="text-xs text-zinc-400">none (test sandbox sends only topic; real flow adds platform/length/audience)</span>
              ) : (
                kb.requestedTags.map((t) => (
                  <Badge key={t} variant="secondary" className="text-[10px]">{t}</Badge>
                ))
              )}
            </div>
          </div>
        </div>

        {kb.semantic.length > 0 && (
          <div>
            <Label className="text-xs uppercase tracking-wide text-zinc-500">
              Semantic relevance highlights ({kb.semantic.length})
            </Label>
            <div className="mt-1 space-y-2">
              {kb.semantic.map((s, i) => (
                <div key={`${s.entryId}-${s.chunkIndex}`} className="rounded border border-zinc-200 p-2">
                  <div className="flex items-center justify-between text-xs text-zinc-500 mb-1">
                    <span className="font-medium text-zinc-700">[{i + 1}] {s.entryTitle}</span>
                    <span className="tabular-nums">score {s.score.toFixed(3)} · chunk #{s.chunkIndex}</span>
                  </div>
                  <div className="text-xs text-zinc-700 whitespace-pre-wrap line-clamp-4">{s.preview}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {kb.tagSampled.length > 0 && (
          <div>
            <Label className="text-xs uppercase tracking-wide text-zinc-500">
              Additional tagged references ({kb.tagSampled.length})
            </Label>
            <ul className="mt-1 text-xs text-zinc-700 space-y-1">
              {kb.tagSampled.map((e) => (
                <li key={e.entryId} className="flex items-center justify-between rounded border border-zinc-200 px-2 py-1">
                  <span className="truncate">{e.entryTitle}</span>
                  <span className="text-zinc-500">{e.tags.join(", ")}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <div className="text-xs text-zinc-500 mb-1">
            Model <span className="font-mono">{c.model}</span> · temp {c.temperature.toFixed(2)}
          </div>
          <button
            type="button"
            onClick={() => setShowPrompt((s) => !s)}
            className="text-xs font-medium text-zinc-600 hover:text-zinc-900 underline-offset-2 hover:underline"
            data-testid="button-toggle-raw-prompt"
          >
            {showPrompt ? "Hide" : "Show"} raw prompt sent to model
          </button>
          {showPrompt && (
            <div className="mt-2 space-y-2">
              <details className="rounded border border-zinc-200">
                <summary className="cursor-pointer px-2 py-1 text-xs text-zinc-600 bg-zinc-50">System prompt ({c.systemPrompt.length.toLocaleString()} chars)</summary>
                <pre className="px-2 py-2 text-[11px] whitespace-pre-wrap break-words max-h-64 overflow-auto">{c.systemPrompt}</pre>
              </details>
              <details className="rounded border border-zinc-200" open>
                <summary className="cursor-pointer px-2 py-1 text-xs text-zinc-600 bg-zinc-50">User prompt ({c.userPrompt.length.toLocaleString()} chars) - includes injected KB</summary>
                <pre className="px-2 py-2 text-[11px] whitespace-pre-wrap break-words max-h-80 overflow-auto">{c.userPrompt}</pre>
              </details>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function AdminNumberStepper({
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
    <div className="inline-flex items-center rounded-md border border-zinc-200 bg-white" data-testid={`stepper-${testId}`}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-9 w-9 rounded-r-none p-0"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label="Decrease"
        data-testid={`button-${testId}-dec`}
      >
        <Minus className="h-4 w-4" />
      </Button>
      <div className="w-12 text-center text-sm font-medium tabular-nums select-none" data-testid={`value-${testId}`}>{value}</div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-9 w-9 rounded-l-none p-0"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label="Increase"
        data-testid={`button-${testId}-inc`}
      >
        <Plus className="h-4 w-4" />
      </Button>
    </div>
  );
}

function TestResultPreview({ output }: { output: GenerationOutput }) {
  const { toast } = useToast();
  const sections: Array<{ key: "hooks" | "scripts" | "adCopy"; label: string; items: string[] }> = [
    { key: "hooks", label: "Hooks", items: output.hooks ?? [] },
    { key: "scripts", label: "Scripts", items: output.scripts ?? [] },
    { key: "adCopy", label: "Ad Copy", items: output.adCopy ?? [] },
  ].filter((s) => s.items.length > 0) as Array<{ key: "hooks" | "scripts" | "adCopy"; label: string; items: string[] }>;

  const copy = (text: string) => {
    void navigator.clipboard.writeText(text);
    toast({ title: "Copied" });
  };

  if (sections.length === 0) {
    return (
      <div className="mt-6 rounded-md border border-dashed border-zinc-300 p-4 text-sm text-zinc-500">
        The model returned no output. Check the prompt template and try again.
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-4" data-testid="test-result">
      {sections.map((section) => (
        <div key={section.key} className="space-y-2">
          <Label className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{section.label}</Label>
          <div className="space-y-2">
            {section.items.map((text, idx) => (
              <div key={idx} className="group rounded-md border border-zinc-200 bg-white p-3" data-testid={`test-${section.key}-${idx}`}>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-zinc-500">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-zinc-100 text-zinc-700 text-[10px] font-bold">
                      {idx + 1}
                    </span>
                    Variation {idx + 1}
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => copy(text)} className="opacity-70 group-hover:opacity-100">
                    <Copy className="h-3.5 w-3.5 mr-1.5" />
                    Copy
                  </Button>
                </div>
                <div className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-800">{text}</div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const KNOWN_MODELS = [
  { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6 (default)" },
  { id: "claude-3-5-sonnet-latest", label: "Claude 3.5 Sonnet (latest)" },
  { id: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku (latest)" },
  { id: "claude-3-opus-latest", label: "Claude 3 Opus (latest)" },
  { id: "gpt-4o", label: "OpenAI GPT-4o" },
  { id: "gpt-4o-mini", label: "OpenAI GPT-4o mini" },
  { id: "gpt-4.1", label: "OpenAI GPT-4.1" },
  { id: "gemini-2.5-pro", label: "Google Gemini 2.5 Pro" },
  { id: "gemini-2.5-flash", label: "Google Gemini 2.5 Flash" },
];

function ModelSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const isKnown = KNOWN_MODELS.some((m) => m.id === value);
  const [custom, setCustom] = useState(!isKnown);
  return (
    <div className="space-y-2">
      {custom ? (
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="model id (e.g. claude-sonnet-4-6, gpt-4o, gemini-2.5-pro)"
        />
      ) : (
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            {KNOWN_MODELS.map((m) => (
              <SelectItem key={m.id} value={m.id}>{m.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <button
        type="button"
        className="text-xs text-zinc-500 underline"
        onClick={() => setCustom((c) => !c)}
      >
        {custom ? "Pick from list" : "Use a custom model id"}
      </button>
    </div>
  );
}

function SettingsTab() {
  const { data: settings } = useGetSettings();
  const updateSettings = useUpdateSettings();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [form, setForm] = useState<Settings | null>(null);

  useEffect(() => {
    if (settings && !form) setForm(settings);
  }, [settings, form]);

  if (!form) return null;
  const f = form;

  const handleSave = () => {
    updateSettings.mutate(
      { data: f },
      {
        onSuccess: () => {
          toast({ title: "Settings saved" });
          queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
        },
        onError: () => toast({ variant: "destructive", title: "Save failed" })
      }
    );
  };

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Global Settings</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2">
          <Label>Default LLM Model (fallback)</Label>
          <ModelSelect value={f.model} onChange={v => setForm({...f, model: v})} />
        </div>

        <div className="grid grid-cols-1 gap-4 rounded-md border p-4">
          <div className="text-sm font-semibold">Hook</div>
          <div className="space-y-2">
            <Label>Model</Label>
            <ModelSelect value={f.modelHook} onChange={v => setForm({...f, modelHook: v})} />
          </div>
          <div className="space-y-2">
            <Label>Temperature ({f.temperatureHook})</Label>
            <Slider min={0} max={1} step={0.05} value={[f.temperatureHook]} onValueChange={v => setForm({...f, temperatureHook: v[0]})} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 rounded-md border p-4">
          <div className="text-sm font-semibold">Script</div>
          <div className="space-y-2">
            <Label>Model</Label>
            <ModelSelect value={f.modelScript} onChange={v => setForm({...f, modelScript: v})} />
          </div>
          <div className="space-y-2">
            <Label>Temperature ({f.temperatureScript})</Label>
            <Slider min={0} max={1} step={0.05} value={[f.temperatureScript]} onValueChange={v => setForm({...f, temperatureScript: v[0]})} />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 rounded-md border p-4">
          <div className="text-sm font-semibold">Ad Copy</div>
          <div className="space-y-2">
            <Label>Model</Label>
            <ModelSelect value={f.modelAdcopy} onChange={v => setForm({...f, modelAdcopy: v})} />
          </div>
          <div className="space-y-2">
            <Label>Temperature ({f.temperatureAdcopy})</Label>
            <Slider min={0} max={1} step={0.05} value={[f.temperatureAdcopy]} onValueChange={v => setForm({...f, temperatureAdcopy: v[0]})} />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Max Output Tokens</Label>
          <Input type="number" value={f.maxTokens} onChange={e => setForm({...f, maxTokens: parseInt(e.target.value) || 0})} />
        </div>

        <div className="space-y-2">
          <Label>Marketplace URL (For upgrades)</Label>
          <Input type="url" value={f.marketplaceUrl} onChange={e => setForm({...f, marketplaceUrl: e.target.value})} />
        </div>

        <div className="space-y-4 rounded-md border p-4">
          <div className="text-sm font-semibold">Hot context (always prepended to every generation)</div>
          <div className="space-y-2">
            <Label>Master style guide (applies to ALL components — keep this universal, e.g. brand voice, em dash rule)</Label>
            <Textarea rows={4} value={f.styleGuide} onChange={e => setForm({...f, styleGuide: e.target.value})} />
          </div>
          <div className="space-y-2">
            <Label>Voice rules (applies to ALL components)</Label>
            <Textarea rows={3} value={f.voiceRules} onChange={e => setForm({...f, voiceRules: e.target.value})} />
          </div>
          <div className="space-y-2">
            <Label>Style guide — Hooks only (no emojis, conversational opening lines)</Label>
            <Textarea rows={3} value={f.styleGuideHook} onChange={e => setForm({...f, styleGuideHook: e.target.value})} />
          </div>
          <div className="space-y-2">
            <Label>Style guide — Scripts only (read-to-camera prose, no ad-style formatting)</Label>
            <Textarea rows={3} value={f.styleGuideScript} onChange={e => setForm({...f, styleGuideScript: e.target.value})} />
          </div>
          <div className="space-y-2">
            <Label>Style guide — Ad Copy only (emoji guidance, headline formatting)</Label>
            <Textarea rows={4} value={f.styleGuideAdcopy} onChange={e => setForm({...f, styleGuideAdcopy: e.target.value})} />
          </div>
          <div className="space-y-2">
            <Label>Hook framework</Label>
            <Textarea rows={3} value={f.frameworkHook} onChange={e => setForm({...f, frameworkHook: e.target.value})} />
          </div>
          <div className="space-y-2">
            <Label>Script framework</Label>
            <Textarea rows={3} value={f.frameworkScript} onChange={e => setForm({...f, frameworkScript: e.target.value})} />
          </div>
          <div className="space-y-2">
            <Label>Ad-copy framework</Label>
            <Textarea rows={3} value={f.frameworkAdcopy} onChange={e => setForm({...f, frameworkAdcopy: e.target.value})} />
          </div>
        </div>

        <Button onClick={handleSave} disabled={updateSettings.isPending}>
          {updateSettings.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Save Settings
        </Button>
      </CardContent>
    </Card>
  );
}

function LandingTab() {
  const { data: landing } = useGetAdminLanding();
  const updateLanding = useUpdateLanding();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [form, setForm] = useState<LandingContent | null>(null);

  useEffect(() => {
    if (landing && !form) setForm(landing);
  }, [landing, form]);

  if (!form) return null;
  const f = form;

  const handleSave = () => {
    updateLanding.mutate(
      { data: f },
      {
        onSuccess: () => {
          toast({ title: "Landing page updated" });
          queryClient.invalidateQueries({ queryKey: getGetAdminLandingQueryKey() });
        },
        onError: () => toast({ variant: "destructive", title: "Save failed" })
      }
    );
  };

  const updateBullet = (idx: number, key: "title" | "body", val: string) => {
    const arr = [...form.bullets];
    arr[idx] = { ...arr[idx], [key]: val };
    setForm({ ...form, bullets: arr });
  };

  const removeBullet = (idx: number) => {
    const arr = [...form.bullets];
    arr.splice(idx, 1);
    setForm({ ...form, bullets: arr });
  };

  const addBullet = () => {
    setForm({ ...form, bullets: [...form.bullets, { title: "New Feature", body: "Feature description." }] });
  };

  const updateTestimonial = (idx: number, key: "quote" | "author" | "role", val: string) => {
    const arr = [...form.testimonials];
    arr[idx] = { ...arr[idx], [key]: val };
    setForm({ ...form, testimonials: arr });
  };

  const removeTestimonial = (idx: number) => {
    const arr = [...form.testimonials];
    arr.splice(idx, 1);
    setForm({ ...form, testimonials: arr });
  };

  const addTestimonial = () => {
    setForm({ ...form, testimonials: [...form.testimonials, { quote: "Amazing tool", author: "Jane Doe", role: "Creator" }] });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <Card>
        <CardHeader>
          <CardTitle>Hero Section</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2"><Label>Brand Name</Label><Input value={form.brand} onChange={e => setForm({...form, brand: e.target.value})} /></div>
            <div className="space-y-2"><Label>Tagline</Label><Input value={form.tagline} onChange={e => setForm({...form, tagline: e.target.value})} /></div>
          </div>
          <div className="space-y-2"><Label>Headline</Label><Input value={form.headline} onChange={e => setForm({...form, headline: e.target.value})} /></div>
          <div className="space-y-2"><Label>Subheadline</Label><Textarea value={form.subheadline} onChange={e => setForm({...form, subheadline: e.target.value})} /></div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2"><Label>Primary CTA</Label><Input value={form.ctaPrimary} onChange={e => setForm({...form, ctaPrimary: e.target.value})} /></div>
            <div className="space-y-2"><Label>Secondary CTA</Label><Input value={form.ctaSecondary} onChange={e => setForm({...form, ctaSecondary: e.target.value})} /></div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Features (Bullets)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {f.bullets.map((b, i) => (
            <div key={i} className="p-4 border rounded-md relative group space-y-4">
              <Button variant="ghost" size="icon" className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive" onClick={() => removeBullet(i)}>
                <Trash2 className="h-4 w-4" />
              </Button>
              <div className="space-y-2"><Label>Title</Label><Input value={b.title} onChange={e => updateBullet(i, "title", e.target.value)} /></div>
              <div className="space-y-2"><Label>Body</Label><Textarea value={b.body} onChange={e => updateBullet(i, "body", e.target.value)} /></div>
            </div>
          ))}
          <Button variant="outline" onClick={addBullet}><Plus className="h-4 w-4 mr-2" /> Add Feature</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Testimonials</CardTitle>
        </CardHeader>
        <CardContent className="space-y-6">
          {f.testimonials.map((t, i) => (
            <div key={i} className="p-4 border rounded-md relative group space-y-4">
              <Button variant="ghost" size="icon" className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 text-destructive hover:text-destructive" onClick={() => removeTestimonial(i)}>
                <Trash2 className="h-4 w-4" />
              </Button>
              <div className="space-y-2"><Label>Quote</Label><Textarea value={t.quote} onChange={e => updateTestimonial(i, "quote", e.target.value)} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label>Author</Label><Input value={t.author} onChange={e => updateTestimonial(i, "author", e.target.value)} /></div>
                <div className="space-y-2"><Label>Role</Label><Input value={t.role} onChange={e => updateTestimonial(i, "role", e.target.value)} /></div>
              </div>
            </div>
          ))}
          <Button variant="outline" onClick={addTestimonial}><Plus className="h-4 w-4 mr-2" /> Add Testimonial</Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Footer & Extras</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2"><Label>Social Proof Stat</Label><Input value={form.socialProofStat} onChange={e => setForm({...form, socialProofStat: e.target.value})} /></div>
          <div className="space-y-2"><Label>Footer Note</Label><Input value={form.footerNote} onChange={e => setForm({...form, footerNote: e.target.value})} /></div>
        </CardContent>
      </Card>

      <div className="sticky bottom-6 flex justify-end">
        <Button size="lg" onClick={handleSave} disabled={updateLanding.isPending} className="shadow-lg">
          {updateLanding.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Publish Landing Page
        </Button>
      </div>
    </div>
  );
}

function KbTab() {
  const { data: kbItems } = useListKb();
  const createKb = useCreateKb();
  const updateKb = useUpdateKb();
  const deleteKb = useDeleteKb();
  const reindexKb = useReindexKb();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const handleReindex = () => {
    reindexKb.mutate(undefined, {
      onSuccess: (res) => {
        toast({ title: "Reindex complete", description: `${res.entries} entries · ${res.chunks} chunks` });
        queryClient.invalidateQueries({ queryKey: getListKbQueryKey() });
      },
      onError: (err) =>
        toast({
          variant: "destructive",
          title: "Reindex failed",
          description: err instanceof Error ? err.message : undefined,
        }),
    });
  };
  const refreshList = () =>
    queryClient.invalidateQueries({ queryKey: getListKbQueryKey() });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ type: "hook_bank", title: "", body: "", tags: "" });

  const handleOpenNew = () => {
    setEditingId(null);
    setForm({ type: "hook_bank", title: "", body: "", tags: "" });
    setDialogOpen(true);
  };

  const handleOpenEdit = (item: KbEntry) => {
    setEditingId(item.id);
    setForm({ type: item.type, title: item.title, body: item.body, tags: item.tags.join(", ") });
    setDialogOpen(true);
  };

  const handleSave = () => {
    const payload = {
      type: form.type,
      title: form.title,
      body: form.body,
      tags: form.tags.split(",").map(t => t.trim()).filter(Boolean)
    };

    if (editingId) {
      updateKb.mutate(
        { id: editingId, data: payload },
        {
          onSuccess: () => {
            toast({ title: "Entry updated" });
            queryClient.invalidateQueries({ queryKey: getListKbQueryKey() });
            setDialogOpen(false);
          },
          onError: () => toast({ variant: "destructive", title: "Update failed" })
        }
      );
    } else {
      createKb.mutate(
        { data: payload },
        {
          onSuccess: () => {
            toast({ title: "Entry created" });
            queryClient.invalidateQueries({ queryKey: getListKbQueryKey() });
            setDialogOpen(false);
          },
          onError: () => toast({ variant: "destructive", title: "Creation failed" })
        }
      );
    }
  };

  const handleDelete = (id: number) => {
    deleteKb.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListKbQueryKey() });
          toast({ title: "Entry deleted" });
        }
      }
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold">Knowledge Base</h2>
          <p className="text-muted-foreground text-sm">Hybrid retrieval: relevant chunks are matched semantically and by tag for every generation.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleReindex} disabled={reindexKb.isPending} data-testid="button-reindex">
            {reindexKb.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Reindex All
          </Button>
          <KbUploadDialog onUploaded={refreshList} />
          <Button onClick={handleOpenNew}><Plus className="mr-2 h-4 w-4" /> Add Entry</Button>
        </div>
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {kbItems?.map(item => (
          <Card key={item.id} className="flex flex-col">
            <CardHeader className="pb-2">
              <div className="flex justify-between items-start mb-2">
                <Badge variant="secondary" className="capitalize">{item.type.replace(/_/g, " ")}</Badge>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleOpenEdit(item)}><Edit className="h-4 w-4" /></Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"><Trash2 className="h-4 w-4" /></Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete Entry?</AlertDialogTitle>
                        <AlertDialogDescription>This will remove the context from future generations.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => handleDelete(item.id)} className="bg-destructive text-destructive-foreground">Delete</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
              <CardTitle className="text-lg">{item.title}</CardTitle>
              {item.source === "upload" && item.sourceFilename && (
                <p className="text-xs text-zinc-500 flex items-center gap-1 mt-1">
                  <Upload className="h-3 w-3" /> {item.sourceFilename}
                </p>
              )}
            </CardHeader>
            <CardContent className="flex-1">
              <p className="text-sm text-zinc-500 line-clamp-4">{item.body}</p>
            </CardContent>
            <div className="px-6 pb-4 flex flex-wrap gap-1">
              {item.tags.map((t: string) => <Badge key={t} variant="outline" className="text-xs text-zinc-400">{t}</Badge>)}
            </div>
          </Card>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit" : "New"} Knowledge Base Entry</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Type</Label>
                <Select value={form.type} onValueChange={v => setForm({...form, type: v})}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="hook_bank">Hook Bank</SelectItem>
                    <SelectItem value="style_guide">Style Guide</SelectItem>
                    <SelectItem value="ad_copy_template">Ad Copy Template</SelectItem>
                    <SelectItem value="script_framework">Script Framework</SelectItem>
                    <SelectItem value="other">Other</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Title</Label>
                <Input value={form.title} onChange={e => setForm({...form, title: e.target.value})} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Tags (comma separated)</Label>
              <Input value={form.tags} onChange={e => setForm({...form, tags: e.target.value})} placeholder="e.g. hook, real estate, direct" />
              <p className="text-xs text-zinc-500">Tags + Type drive retrieval. Use platform/audience/length tags (e.g. "instagram, real-estate, short") to bias the hybrid retriever toward the right context for each generation.</p>
            </div>
            <div className="space-y-2">
              <Label>Content Body</Label>
              <Textarea value={form.body} onChange={e => setForm({...form, body: e.target.value})} className="h-64 font-mono text-sm" />
            </div>
            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button onClick={handleSave} disabled={createKb.isPending || updateKb.isPending}>
                Save Entry
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function AdminsTab() {
  const { data: admins } = useListAdmins();
  const createAdmin = useCreateAdmin();
  const deleteAdmin = useDeleteAdmin();
  const changePassword = useChangeAdminPassword();
  const resetPassword = useResetAdminPassword();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "" });

  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" });
  const [resetTarget, setResetTarget] = useState<{ id: number; name: string } | null>(null);
  const [resetPw, setResetPw] = useState("");

  const handleChangeMyPassword = () => {
    if (pw.newPassword.length < 8) {
      toast({ variant: "destructive", title: "New password must be at least 8 characters" });
      return;
    }
    changePassword.mutate(
      { data: pw },
      {
        onSuccess: () => {
          toast({ title: "Password updated" });
          setPw({ currentPassword: "", newPassword: "" });
        },
        onError: (err) =>
          toast({
            variant: "destructive",
            title: "Update failed",
            description: err instanceof Error ? err.message : undefined,
          }),
      }
    );
  };

  const handleResetPassword = () => {
    if (!resetTarget) return;
    if (resetPw.length < 8) {
      toast({ variant: "destructive", title: "Password must be at least 8 characters" });
      return;
    }
    resetPassword.mutate(
      { id: resetTarget.id, data: { newPassword: resetPw } },
      {
        onSuccess: () => {
          toast({ title: `Password reset for ${resetTarget.name}` });
          setResetTarget(null);
          setResetPw("");
        },
        onError: (err) =>
          toast({
            variant: "destructive",
            title: "Reset failed",
            description: err instanceof Error ? err.message : undefined,
          }),
      }
    );
  };

  const handleCreate = () => {
    createAdmin.mutate(
      { data: form },
      {
        onSuccess: () => {
          toast({ title: "Admin created" });
          queryClient.invalidateQueries({ queryKey: getListAdminsQueryKey() });
          setDialogOpen(false);
          setForm({ name: "", email: "", password: "" });
        },
        onError: () => toast({ variant: "destructive", title: "Creation failed" })
      }
    );
  };

  const handleDelete = (id: number) => {
    deleteAdmin.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListAdminsQueryKey() });
          toast({ title: "Admin deleted" });
        }
      }
    );
  };

  return (
    <div className="space-y-6 max-w-4xl">
    <Card>
      <CardHeader className="border-b pb-4">
        <CardTitle>My Account · Change Password</CardTitle>
      </CardHeader>
      <CardContent className="grid md:grid-cols-3 gap-4 pt-6 items-end">
        <div className="space-y-2">
          <Label>Current password</Label>
          <Input
            type="password"
            value={pw.currentPassword}
            onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })}
            data-testid="input-current-password"
          />
        </div>
        <div className="space-y-2">
          <Label>New password</Label>
          <Input
            type="password"
            value={pw.newPassword}
            onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
            data-testid="input-new-password"
          />
        </div>
        <Button
          onClick={handleChangeMyPassword}
          disabled={changePassword.isPending || !pw.currentPassword || !pw.newPassword}
          data-testid="button-change-password"
        >
          {changePassword.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          <KeyRound className="mr-2 h-4 w-4" />
          Update Password
        </Button>
      </CardContent>
    </Card>

    <Card>
      <CardHeader className="flex flex-row items-center justify-between border-b pb-4">
        <CardTitle>System Administrators</CardTitle>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button size="sm"><Plus className="h-4 w-4 mr-2" /> Add Admin</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create Admin Account</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 mt-4">
              <div className="space-y-2"><Label>Name</Label><Input value={form.name} onChange={e => setForm({...form, name: e.target.value})} /></div>
              <div className="space-y-2"><Label>Email</Label><Input type="email" value={form.email} onChange={e => setForm({...form, email: e.target.value})} /></div>
              <div className="space-y-2"><Label>Initial Password</Label><Input type="password" value={form.password} onChange={e => setForm({...form, password: e.target.value})} /></div>
              <Button onClick={handleCreate} className="w-full" disabled={createAdmin.isPending}>
                {createAdmin.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Create Account
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Added</TableHead>
              <TableHead className="w-[100px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {admins?.map(admin => (
              <TableRow key={admin.id}>
                <TableCell className="font-medium">{admin.name}</TableCell>
                <TableCell>{admin.email}</TableCell>
                <TableCell>{format(new Date(admin.createdAt), "MMM d, yyyy")}</TableCell>
                <TableCell className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    title="Reset password"
                    onClick={() => { setResetTarget({ id: admin.id, name: admin.name }); setResetPw(""); }}
                    data-testid={`button-reset-password-${admin.id}`}
                  >
                    <KeyRound className="h-4 w-4" />
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive hover:bg-destructive/10">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Remove Admin?</AlertDialogTitle>
                        <AlertDialogDescription>They will lose access immediately.</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => handleDelete(admin.id)} className="bg-destructive text-destructive-foreground">Remove</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>

    <Dialog open={!!resetTarget} onOpenChange={(o) => { if (!o) setResetTarget(null); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset Password{resetTarget ? ` for ${resetTarget.name}` : ""}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 mt-4">
          <div className="space-y-2">
            <Label>New password</Label>
            <Input
              type="password"
              value={resetPw}
              onChange={(e) => setResetPw(e.target.value)}
              data-testid="input-reset-password"
            />
            <p className="text-xs text-zinc-500">Minimum 8 characters. Share securely with the admin.</p>
          </div>
          <Button
            onClick={handleResetPassword}
            disabled={resetPassword.isPending || resetPw.length < 8}
            className="w-full"
            data-testid="button-confirm-reset-password"
          >
            {resetPassword.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Set New Password
          </Button>
        </div>
      </DialogContent>
    </Dialog>
    </div>
  );
}

function KbUploadDialog({ onUploaded }: { onUploaded: () => void }) {
  const uploadKb = useUploadKb();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [type, setType] = useState("hook_bank");
  const [tags, setTags] = useState("");

  const reset = () => {
    setFiles([]);
    setTags("");
  };

  const handleSubmit = () => {
    if (files.length === 0) return;
    uploadKb.mutate(
      { data: { files, type, tags } },
      {
        onSuccess: (res) => {
          const uploaded = res.uploaded?.length ?? 0;
          const failures = res.failures ?? [];
          if (failures.length === 0) {
            toast({ title: `Indexed ${uploaded} file${uploaded === 1 ? "" : "s"}` });
          } else {
            toast({
              variant: "destructive",
              title: `Indexed ${uploaded}, failed ${failures.length}`,
              description: failures.map((f) => `${f.filename}: ${f.error}`).join("\n"),
            });
          }
          setOpen(false);
          reset();
          onUploaded();
        },
        onError: (err) =>
          toast({
            variant: "destructive",
            title: "Upload failed",
            description: err instanceof Error ? err.message : undefined,
          }),
      }
    );
  };

  const totalMb = files.reduce((s, f) => s + f.size, 0) / (1024 * 1024);

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        <Button variant="outline" data-testid="button-upload-kb">
          <Upload className="mr-2 h-4 w-4" /> Upload Files
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload Knowledge Files</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 mt-4">
          <div className="space-y-2">
            <Label>Files (.txt, .md, .pdf, .docx - up to 25 files, 20 MB each)</Label>
            <Input
              type="file"
              accept=".txt,.md,.pdf,.docx"
              multiple
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
              data-testid="input-kb-file"
            />
            {files.length > 0 && (
              <div className="rounded-md border border-border bg-muted/30 p-2 max-h-40 overflow-auto text-xs space-y-1">
                {files.map((f, i) => (
                  <div key={i} className="flex items-center justify-between gap-2">
                    <span className="truncate">{f.name}</span>
                    <span className="text-muted-foreground tabular-nums shrink-0">{(f.size / 1024).toFixed(1)} KB</span>
                  </div>
                ))}
                <div className="border-t border-border pt-1 flex justify-between text-muted-foreground">
                  <span>{files.length} file{files.length === 1 ? "" : "s"}</span>
                  <span className="tabular-nums">{totalMb.toFixed(2)} MB total</span>
                </div>
              </div>
            )}
          </div>
          <div className="space-y-2">
            <Label>Type (applied to every file)</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="hook_bank">Hook Bank</SelectItem>
                <SelectItem value="style_guide">Style Guide</SelectItem>
                <SelectItem value="ad_copy_template">Ad Copy Template</SelectItem>
                <SelectItem value="script_framework">Script Framework</SelectItem>
                <SelectItem value="other">Other</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Tags (comma separated, applied to every file)</Label>
            <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="e.g. hook, dtc, ugc" />
          </div>
          <p className="text-xs text-muted-foreground">
            Each file becomes its own KB entry titled with the filename. You can rename or edit any entry afterwards.
          </p>
          <Button onClick={handleSubmit} disabled={files.length === 0 || uploadKb.isPending} className="w-full" data-testid="button-upload-submit">
            {uploadKb.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Upload &amp; Index {files.length > 0 ? `(${files.length})` : ""}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function FormsTab() {
  const { data: schemas } = useGetFormSchemas();
  const updateSchemas = useUpdateFormSchemas();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState<FormSchemas | null>(null);

  useEffect(() => {
    if (schemas && !form) setForm(schemas);
  }, [schemas, form]);

  if (!form) return null;

  const handleSave = () => {
    updateSchemas.mutate(
      { data: form },
      {
        onSuccess: (res) => {
          toast({ title: "Forms saved" });
          setForm(res);
          queryClient.invalidateQueries({ queryKey: getGetFormSchemasQueryKey() });
        },
        onError: (err) =>
          toast({
            variant: "destructive",
            title: "Save failed",
            description: err instanceof Error ? err.message : undefined,
          }),
      }
    );
  };

  const updateField = (key: "optIn" | "generation", idx: number, patch: Partial<FormField>) => {
    const arr = [...form[key]];
    arr[idx] = { ...arr[idx], ...patch };
    setForm({ ...form, [key]: arr });
  };
  const removeField = (key: "optIn" | "generation", idx: number) => {
    const arr = [...form[key]];
    arr.splice(idx, 1);
    setForm({ ...form, [key]: arr });
  };
  const moveField = (key: "optIn" | "generation", idx: number, dir: -1 | 1) => {
    const arr = [...form[key]];
    const j = idx + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[idx], arr[j]] = [arr[j], arr[idx]];
    setForm({ ...form, [key]: arr });
  };
  const addField = (key: "optIn" | "generation") => {
    const next: FormField = {
      id: `field_${Date.now()}`,
      label: "New field",
      type: "text",
      placeholder: "",
      required: false,
      order: form[key].length + 1,
    };
    setForm({ ...form, [key]: [...form[key], next] });
  };
  const updateOption = (key: "optIn" | "generation", idx: number, optIdx: number, patch: { label?: string; value?: string }) => {
    const arr = [...form[key]];
    const opts = [...(arr[idx].options ?? [])];
    opts[optIdx] = { ...opts[optIdx], ...patch };
    arr[idx] = { ...arr[idx], options: opts };
    setForm({ ...form, [key]: arr });
  };
  const removeOption = (key: "optIn" | "generation", idx: number, optIdx: number) => {
    const arr = [...form[key]];
    const opts = [...(arr[idx].options ?? [])];
    opts.splice(optIdx, 1);
    arr[idx] = { ...arr[idx], options: opts };
    setForm({ ...form, [key]: arr });
  };
  const addOption = (key: "optIn" | "generation", idx: number) => {
    const arr = [...form[key]];
    const opts = [...(arr[idx].options ?? []), { label: "Option", value: "option" }];
    arr[idx] = { ...arr[idx], options: opts };
    setForm({ ...form, [key]: arr });
  };

  const renderSection = (key: "optIn" | "generation", title: string, description: string) => (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <p className="text-sm text-muted-foreground">{description}</p>
      </CardHeader>
      <CardContent className="space-y-4">
        {form[key].length === 0 && (
          <p className="text-sm text-muted-foreground italic">No extra fields. Click "Add Field" below.</p>
        )}
        {form[key].map((f, i) => (
          <div key={i} className="border rounded-md p-4 space-y-3">
            <div className="flex items-center gap-2">
              <GripVertical className="h-4 w-4 text-zinc-400" />
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => moveField(key, i, -1)} disabled={i === 0}>
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => moveField(key, i, 1)} disabled={i === form[key].length - 1}>
                <ArrowDown className="h-4 w-4" />
              </Button>
              <span className="text-xs text-zinc-500 ml-2">#{i + 1}</span>
              <div className="ml-auto">
                <Button variant="ghost" size="icon" className="text-destructive h-7 w-7" onClick={() => removeField(key, i)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="grid md:grid-cols-3 gap-3">
              <div className="space-y-2">
                <Label>ID</Label>
                <Input value={f.id} onChange={(e) => updateField(key, i, { id: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Label</Label>
                <Input value={f.label} onChange={(e) => updateField(key, i, { label: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Type</Label>
                <Select value={f.type} onValueChange={(v) => updateField(key, i, { type: v as FormFieldType })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="text">Text</SelectItem>
                    <SelectItem value="textarea">Textarea</SelectItem>
                    <SelectItem value="email">Email</SelectItem>
                    <SelectItem value="tel">Phone</SelectItem>
                    <SelectItem value="select">Select</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Placeholder</Label>
                <Input value={f.placeholder ?? ""} onChange={(e) => updateField(key, i, { placeholder: e.target.value })} />
              </div>
              <div className="flex items-end gap-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={f.required}
                    onChange={(e) => updateField(key, i, { required: e.target.checked })}
                  />
                  Required
                </label>
              </div>
            </div>
            {f.type === "select" && (
              <div className="space-y-2 mt-2 border-t pt-3">
                <Label>Options</Label>
                {(f.options ?? []).map((o, oi) => (
                  <div key={oi} className="flex gap-2 items-center">
                    <Input placeholder="Label" value={o.label} onChange={(e) => updateOption(key, i, oi, { label: e.target.value })} />
                    <Input placeholder="Value" value={o.value} onChange={(e) => updateOption(key, i, oi, { value: e.target.value })} />
                    <Button variant="ghost" size="icon" className="text-destructive" onClick={() => removeOption(key, i, oi)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button variant="outline" size="sm" onClick={() => addOption(key, i)}>
                  <Plus className="h-3 w-3 mr-2" /> Add option
                </Button>
              </div>
            )}
          </div>
        ))}
        <Button variant="outline" onClick={() => addField(key)}>
          <Plus className="h-4 w-4 mr-2" /> Add Field
        </Button>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-xl font-bold">Form Builder</h2>
        <p className="text-sm text-muted-foreground">
          Add extra fields to your opt-in (landing) form and generation form. Standard fields like name, email, password, topic and platform are always shown.
        </p>
      </div>
      {renderSection("optIn", "Opt-In Form (Landing Page)", "Captured at signup and stored on the user record.")}
      {renderSection("generation", "Generation Form (App)", "Sent as additional context with each generation request.")}
      <div className="sticky bottom-6 flex justify-end">
        <Button size="lg" onClick={handleSave} disabled={updateSchemas.isPending} className="shadow-lg">
          {updateSchemas.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Publish Forms
        </Button>
      </div>
    </div>
  );
}
