import { useEffect, useId, useState } from "react";
import { useLocation, Link } from "wouter";
import {
  useSignupTrial,
  useGetPublicFormSchemas,
  FormField as FormFieldSchema,
} from "@workspace/api-client-react";
import { getToken, setToken } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import {
  Button,
  Input,
  TextArea,
  Card,
  CardHeader,
  CardContent,
  CardTitle,
  CardDescription,
  Spinner,
} from "@heroui/react";
import { Sparkles } from "lucide-react";

export default function StartTrial() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { data: schemas } = useGetPublicFormSchemas();
  const signup = useSignupTrial();
  const isAuthed = Boolean(getToken());

  const preview =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("preview") === "1";

  useEffect(() => {
    if (isAuthed && !preview) setLocation("/app");
  }, [isAuthed, preview, setLocation]);

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    businessName: "",
    about: "",
    password: "",
  });
  const [extras, setExtras] = useState<Record<string, string>>({});

  const optInFields = (schemas?.optIn ?? [])
    .slice()
    .sort((a, b) => a.order - b.order);

  const setField = (name: keyof typeof formData, value: string) =>
    setFormData((prev) => ({ ...prev, [name]: value }));
  const setExtra = (id: string, value: string) =>
    setExtras((prev) => ({ ...prev, [id]: value }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    for (const f of optInFields) {
      if (f.required && !(extras[f.id] ?? "").trim()) {
        toast({
          variant: "destructive",
          title: `${f.label} is required`,
        });
        return;
      }
    }
    signup.mutate(
      {
        data: {
          firstName: formData.firstName,
          lastName: formData.lastName,
          email: formData.email,
          phone: formData.phone,
          businessName: formData.businessName || null,
          about: formData.about || null,
          password: formData.password,
          formData: Object.keys(extras).length ? extras : undefined,
        },
      },
      {
        onSuccess: (res) => {
          setToken(res.token);
          setLocation("/app");
        },
        onError: (err) => {
          toast({
            variant: "destructive",
            title: "Signup failed",
            description:
              (err instanceof Error ? err.message : null) ||
              "Please check your information.",
          });
        },
      }
    );
  };

  const dark =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("dark") === "1";

  return (
    <div
      className={`bb-theme ${dark ? "dark" : ""} min-h-screen`}
      style={{ background: "var(--background)" }}
    >
      <div className="mx-auto w-full max-w-xl px-4 py-10 sm:py-16">
        <div className="flex items-center justify-center gap-2 mb-6">
          <Sparkles className="h-5 w-5" />
          <span className="font-semibold text-lg">ContentLab by BlackBull</span>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Start your 7-day trial</CardTitle>
            <CardDescription>
              Two generations per day, free for a week. No card required.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <LabeledInput
                  label="First name"
                  required
                  autoComplete="given-name"
                  value={formData.firstName}
                  onChange={(v) => setField("firstName", v)}
                  testId="input-firstname"
                />
                <LabeledInput
                  label="Last name"
                  required
                  autoComplete="family-name"
                  value={formData.lastName}
                  onChange={(v) => setField("lastName", v)}
                  testId="input-lastname"
                />
              </div>
              <LabeledInput
                label="Email"
                type="email"
                autoComplete="email"
                required
                value={formData.email}
                onChange={(v) => setField("email", v)}
                testId="input-email"
              />
              <LabeledInput
                label="Phone"
                type="tel"
                autoComplete="tel"
                required
                value={formData.phone}
                onChange={(v) => setField("phone", v)}
                testId="input-phone"
              />
              <LabeledInput
                label="Business (optional)"
                autoComplete="organization"
                value={formData.businessName}
                onChange={(v) => setField("businessName", v)}
                testId="input-business"
              />
              <LabeledTextArea
                label="About you (optional)"
                rows={2}
                value={formData.about}
                onChange={(v) => setField("about", v)}
                testId="input-about"
              />

              {optInFields.map((f) => (
                <DynamicField
                  key={f.id}
                  field={f}
                  value={extras[f.id] ?? ""}
                  onChange={(v) => setExtra(f.id, v)}
                />
              ))}

              <LabeledInput
                label="Password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={formData.password}
                onChange={(v) => setField("password", v)}
                testId="input-password"
              />

              <div className="pt-2 space-y-3">
                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  isDisabled={signup.isPending}
                  data-testid="button-signup"
                >
                  {signup.isPending && <Spinner className="mr-2 h-4 w-4" />}
                  Start trial
                </Button>
                <p className="text-sm text-center" style={{ color: "var(--muted)" }}>
                  Already have an account?{" "}
                  <Link href="/login" className="underline">
                    Sign in
                  </Link>
                </p>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function LabeledInput({
  label,
  value,
  onChange,
  type = "text",
  required,
  minLength,
  autoComplete,
  testId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  required?: boolean;
  minLength?: number;
  autoComplete?: string;
  testId?: string;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium block">
        {label}
      </label>
      <Input
        id={id}
        type={type}
        required={required}
        minLength={minLength}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
      />
    </div>
  );
}

function LabeledTextArea({
  label,
  value,
  onChange,
  rows = 2,
  required,
  placeholder,
  testId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  required?: boolean;
  placeholder?: string;
  testId?: string;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium block">
        {label}
      </label>
      <TextArea
        id={id}
        rows={rows}
        required={required}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
      />
    </div>
  );
}

function DynamicField({
  field,
  value,
  onChange,
}: {
  field: FormFieldSchema;
  value: string;
  onChange: (v: string) => void;
}) {
  const controlId = `extra-${field.id}`;
  const label = (
    <label htmlFor={controlId} className="text-sm font-medium block">
      {field.label}
      {field.required ? " *" : ""}
    </label>
  );

  if (field.type === "select") {
    return (
      <div className="space-y-1.5">
        {label}
        <select
          id={controlId}
          required={field.required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={`select-extra-${field.id}`}
          className="w-full rounded-md border px-3 py-2 text-sm outline-none focus:ring-2"
          style={{
            background: "var(--field-background)",
            color: "var(--field-foreground)",
            borderColor: "var(--field-border)",
          }}
        >
          <option value="">{field.placeholder ?? "Select..."}</option>
          {(field.options ?? []).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    );
  }
  if (field.type === "textarea") {
    return (
      <div className="space-y-1.5">
        {label}
        <TextArea
          id={controlId}
          rows={2}
          required={field.required}
          placeholder={field.placeholder ?? ""}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={`input-extra-${field.id}`}
        />
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      {label}
      <Input
        id={controlId}
        type={
          field.type === "email" ? "email" : field.type === "tel" ? "tel" : "text"
        }
        required={field.required}
        placeholder={field.placeholder ?? ""}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={`input-extra-${field.id}`}
      />
    </div>
  );
}
