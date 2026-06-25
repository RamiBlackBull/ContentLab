import { useEffect, useMemo, useState } from "react";
import {
  useGetContentProfile,
  useUpdateContentProfile,
  getGetContentProfileQueryKey,
  ContentProfile,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { TONE_OPTIONS, DEFAULT_TONE } from "@workspace/content-options";
import { Alert, Button, Card, Skeleton, Spinner } from "@heroui/react";
import { useToast } from "@/hooks/use-toast";
import { useRegisterUnsavedChanges } from "@/lib/unsaved-changes";
import {
  Briefcase,
  Plus,
  Trash2,
  Link2,
  Save,
  Info,
  CheckCircle2,
} from "lucide-react";

type Link = { label?: string; url: string };

const EMPTY: ContentProfile = {
  businessName: "",
  description: "",
  services: [],
  serviceAreas: "",
  audience: "",
  links: [],
};

export default function ContentProfilePage() {
  const { data, isLoading, isError, refetch } = useGetContentProfile();
  const update = useUpdateContentProfile();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [form, setForm] = useState<ContentProfile>(EMPTY);
  const [baseline, setBaseline] = useState<ContentProfile>(EMPTY);
  const [serviceDraft, setServiceDraft] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [linkUrl, setLinkUrl] = useState("");

  useEffect(() => {
    if (data) {
      const next: ContentProfile = {
        businessName: data.businessName ?? "",
        description: data.description ?? "",
        services: data.services ?? [],
        serviceAreas: data.serviceAreas ?? "",
        audience: data.audience ?? "",
        links: data.links ?? [],
        toneOfVoice: data.toneOfVoice ?? undefined,
      };
      setForm(next);
      setBaseline(next);
    }
  }, [data]);

  const isDirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(baseline),
    [form, baseline],
  );

  const isEmpty =
    !form.businessName &&
    !form.description &&
    form.services.length === 0 &&
    !form.serviceAreas &&
    !form.audience &&
    form.links.length === 0;

  const update_ = <K extends keyof ContentProfile>(key: K, value: ContentProfile[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const addService = () => {
    const v = serviceDraft.trim();
    if (!v) return;
    setForm((p) => ({ ...p, services: [...p.services, v] }));
    setServiceDraft("");
  };

  const removeService = (idx: number) =>
    setForm((p) => ({ ...p, services: p.services.filter((_, i) => i !== idx) }));

  const updateServiceAt = (idx: number, value: string) =>
    setForm((p) => ({
      ...p,
      services: p.services.map((s, i) => (i === idx ? value : s)),
    }));

  const addLink = () => {
    const url = linkUrl.trim();
    if (!url) return;
    try {
      new URL(url);
    } catch {
      toast({
        variant: "destructive",
        title: "Invalid link",
        description: "Please include the full URL, like https://example.com.",
      });
      return;
    }
    const link: Link = { url };
    if (linkLabel.trim()) link.label = linkLabel.trim();
    setForm((p) => ({ ...p, links: [...p.links, link] }));
    setLinkLabel("");
    setLinkUrl("");
  };

  const removeLink = (idx: number) =>
    setForm((p) => ({ ...p, links: p.links.filter((_, i) => i !== idx) }));

  const saveProfile = async (opts?: { silent?: boolean }): Promise<ContentProfile> => {
    // Validate any URLs that ended up in the list.
    for (const l of form.links) {
      try {
        new URL(l.url);
      } catch {
        toast({
          variant: "destructive",
          title: "Invalid link",
          description: `"${l.url}" is not a valid URL.`,
        });
        throw new Error("Invalid link");
      }
    }
    try {
      const res = await update.mutateAsync({ data: form });
      setForm(res);
      setBaseline(res);
      queryClient.invalidateQueries({ queryKey: getGetContentProfileQueryKey() });
      if (!opts?.silent) {
        toast({
          title: "Profile saved",
          description: "Future generations will use this context.",
        });
      }
      return res;
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Save failed",
        description: (err instanceof Error ? err.message : null) || "An error occurred.",
      });
      throw err;
    }
  };

  const handleSave = () => {
    void saveProfile().catch(() => {
      /* error already surfaced via toast */
    });
  };

  useRegisterUnsavedChanges(isDirty, async () => {
    // The nav guard shows its own green success toast; suppress this page's default toast.
    await saveProfile({ silent: true });
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="space-y-4 max-w-2xl">
        <Alert status="danger">
          <Alert.Indicator>
            <Info className="h-5 w-5" />
          </Alert.Indicator>
          <Alert.Content>
            <Alert.Title>Could not load your profile</Alert.Title>
            <Alert.Description>
              Something went wrong fetching your Content Profile. Please try again.
            </Alert.Description>
          </Alert.Content>
        </Alert>
        <Button
          type="button"
          className="!rounded-md"
          variant="primary"
          onPress={() => refetch()}
          data-testid="button-retry-profile"
        >
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12 max-w-3xl">
      {/* Header */}
      <div>
        <h1
          className="text-2xl md:text-3xl font-semibold tracking-tight flex items-center gap-2"
          style={{ color: "var(--foreground)" }}
        >
          <Briefcase className="h-6 w-6" />
          Content Profile
        </h1>
        <p className="text-sm mt-1.5" style={{ color: "var(--muted)" }}>
          Teach the AI about your business once, and every hook, script, and ad copy will be grounded in your real services, audience, and locations.
        </p>
      </div>

      {isEmpty && (
        <Alert status="accent">
          <Alert.Indicator>
            <Info className="h-5 w-5" />
          </Alert.Indicator>
          <Alert.Content>
            <Alert.Title>Empty profile</Alert.Title>
            <Alert.Description>
              The more you fill in, the more specific your generations get. Nothing is required.
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}

      {/* Business basics */}
      <Card>
        <Card.Header>
          <Card.Title className="text-base font-semibold">Business basics</Card.Title>
        </Card.Header>
        <Card.Content className="space-y-4">
          <div>
            <FieldLabel>Business name</FieldLabel>
            <input
              type="text"
              placeholder="e.g. BlackBull Cleaning Co."
              data-testid="input-business-name"
              value={form.businessName}
              onChange={(e) => update_("businessName", e.target.value)}
              className="w-full rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 transition"
              style={fieldStyle}
            />
          </div>
          <div>
            <FieldLabel>What the business does</FieldLabel>
            <textarea
              rows={4}
              placeholder="A short description of your company, what you do, and what makes you different."
              data-testid="input-description"
              value={form.description}
              onChange={(e) => update_("description", e.target.value)}
              className="w-full rounded-md border px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 transition resize-y"
              style={fieldStyle}
            />
          </div>
        </Card.Content>
      </Card>

      {/* Brand voice */}
      <Card>
        <Card.Header>
          <Card.Title className="text-base font-semibold">Brand voice</Card.Title>
        </Card.Header>
        <Card.Content className="space-y-3">
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            The default tone of voice for everything you generate. You can still override it per generation on the Create tab.
          </p>
          <div>
            <FieldLabel>Tone of voice</FieldLabel>
            <select
              value={form.toneOfVoice ?? DEFAULT_TONE}
              onChange={(e) =>
                update_("toneOfVoice", e.target.value as ContentProfile["toneOfVoice"])
              }
              data-testid="select-tone-of-voice"
              className="w-full rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 transition"
              style={fieldStyle}
            >
              {TONE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </Card.Content>
      </Card>

      {/* Services */}
      <Card>
        <Card.Header>
          <Card.Title className="text-base font-semibold">Services offered</Card.Title>
        </Card.Header>
        <Card.Content className="space-y-3">
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            Add every service you sell. Example: gutter cleaning, pressure washing, window cleaning.
          </p>

          {form.services.length > 0 && (
            <ul className="space-y-2">
              {form.services.map((svc, idx) => (
                <li key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={svc}
                    onChange={(e) => updateServiceAt(idx, e.target.value)}
                    data-testid={`input-service-${idx}`}
                    className="flex-1 rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 transition"
                    style={fieldStyle}
                  />
                  <Button
                    type="button"
          className="!rounded-md"
                    variant="ghost"
                    size="sm"
                    onPress={() => removeService(idx)}
                    aria-label={`Remove ${svc}`}
                    data-testid={`button-remove-service-${idx}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center gap-2">
            <input
              type="text"
              placeholder="Add a service and press Add"
              value={serviceDraft}
              onChange={(e) => setServiceDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addService();
                }
              }}
              data-testid="input-new-service"
              className="flex-1 rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 transition"
              style={fieldStyle}
            />
            <Button
              type="button"
          className="!rounded-md"
              variant="secondary"
              size="sm"
              onPress={addService}
              data-testid="button-add-service"
            >
              <Plus className="h-4 w-4 mr-1" />
              Add
            </Button>
          </div>
        </Card.Content>
      </Card>

      {/* Areas & audience */}
      <Card>
        <Card.Header>
          <Card.Title className="text-base font-semibold">Where and who you serve</Card.Title>
        </Card.Header>
        <Card.Content className="space-y-4">
          <div>
            <FieldLabel>Service areas</FieldLabel>
            <textarea
              rows={2}
              placeholder="Cities, regions, or radius you work in. e.g. Greater Toronto Area, within 50 km of Mississauga."
              data-testid="input-service-areas"
              value={form.serviceAreas}
              onChange={(e) => update_("serviceAreas", e.target.value)}
              className="w-full rounded-md border px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 transition resize-y"
              style={fieldStyle}
            />
          </div>
          <div>
            <FieldLabel>Who you serve (your customer avatar)</FieldLabel>
            <textarea
              rows={3}
              placeholder="Describe your ideal customer. e.g. Homeowners 35 to 65 with single-family detached homes, busy professionals who outsource exterior maintenance."
              data-testid="input-audience"
              value={form.audience}
              onChange={(e) => update_("audience", e.target.value)}
              className="w-full rounded-md border px-3 py-2 text-sm leading-relaxed focus:outline-none focus:ring-2 transition resize-y"
              style={fieldStyle}
            />
          </div>
        </Card.Content>
      </Card>

      {/* Reference links */}
      <Card>
        <Card.Header>
          <Card.Title className="text-base font-semibold">Reference links</Card.Title>
        </Card.Header>
        <Card.Content className="space-y-3">
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            Landing pages, service pages, About pages, anything that describes your business. The AI is told these exist so it can match the tone and offer you already use.
          </p>

          {form.links.length > 0 && (
            <ul className="space-y-2">
              {form.links.map((l, idx) => (
                <li
                  key={idx}
                  className="flex items-center gap-2 rounded-md border px-3 py-2"
                  style={{ borderColor: "var(--border)", background: "var(--surface-secondary)" }}
                >
                  <Link2 className="h-4 w-4 shrink-0" style={{ color: "var(--muted)" }} />
                  <div className="min-w-0 flex-1">
                    {l.label && (
                      <div className="text-xs font-medium truncate" style={{ color: "var(--foreground)" }}>
                        {l.label}
                      </div>
                    )}
                    <div className="text-xs truncate" style={{ color: "var(--muted)" }}>
                      {l.url}
                    </div>
                  </div>
                  <Button
                    type="button"
          className="!rounded-md"
                    variant="ghost"
                    size="sm"
                    onPress={() => removeLink(idx)}
                    aria-label="Remove link"
                    data-testid={`button-remove-link-${idx}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div className="grid sm:grid-cols-[1fr_2fr_auto] gap-2">
            <input
              type="text"
              placeholder="Label (optional)"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              data-testid="input-new-link-label"
              className="rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 transition"
              style={fieldStyle}
            />
            <input
              type="url"
              placeholder="https://example.com"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addLink();
                }
              }}
              data-testid="input-new-link-url"
              className="rounded-md border px-3 py-2 text-sm focus:outline-none focus:ring-2 transition"
              style={fieldStyle}
            />
            <Button
              type="button"
          className="!rounded-md"
              variant="secondary"
              size="sm"
              onPress={addLink}
              data-testid="button-add-link"
            >
              <Plus className="h-4 w-4 mr-1" />
              Add link
            </Button>
          </div>
        </Card.Content>
      </Card>

      {/* Save */}
      <div className="flex items-center justify-end gap-3 sticky bottom-0 py-3" style={{ background: "var(--background)" }}>
        {update.isSuccess && !update.isPending && (
          <span className="text-xs inline-flex items-center gap-1" style={{ color: "var(--muted)" }}>
            <CheckCircle2 className="h-3.5 w-3.5" />
            Saved
          </span>
        )}
        <Button
          type="button"
          className="!rounded-md"
          variant="primary"
          onPress={handleSave}
          isDisabled={update.isPending}
          data-testid="button-save-profile"
        >
          {update.isPending ? (
            <Spinner className="h-4 w-4 mr-1.5" />
          ) : (
            <Save className="h-4 w-4 mr-1.5" />
          )}
          Save profile
        </Button>
      </div>
    </div>
  );
}

const fieldStyle = {
  background: "var(--field-background)",
  color: "var(--foreground)",
  borderColor: "var(--border)",
};

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label
      className="block text-xs font-medium mb-1.5"
      style={{ color: "var(--foreground)" }}
    >
      {children}
    </label>
  );
}
