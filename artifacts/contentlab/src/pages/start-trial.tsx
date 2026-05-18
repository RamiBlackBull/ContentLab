import { useEffect, useId, useState } from "react";
import { useLocation, Link } from "wouter";
import { useSignupTrial } from "@workspace/api-client-react";
import { getToken, setToken } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import {
  Button,
  Input,
  Card,
  CardHeader,
  CardContent,
  CardTitle,
  CardDescription,
  Spinner,
} from "@heroui/react";
import { Sparkles, Eye, EyeOff } from "lucide-react";

const US_STATES: { code: string; name: string }[] = [
  { code: "AL", name: "Alabama" }, { code: "AK", name: "Alaska" },
  { code: "AZ", name: "Arizona" }, { code: "AR", name: "Arkansas" },
  { code: "CA", name: "California" }, { code: "CO", name: "Colorado" },
  { code: "CT", name: "Connecticut" }, { code: "DE", name: "Delaware" },
  { code: "DC", name: "District of Columbia" }, { code: "FL", name: "Florida" },
  { code: "GA", name: "Georgia" }, { code: "HI", name: "Hawaii" },
  { code: "ID", name: "Idaho" }, { code: "IL", name: "Illinois" },
  { code: "IN", name: "Indiana" }, { code: "IA", name: "Iowa" },
  { code: "KS", name: "Kansas" }, { code: "KY", name: "Kentucky" },
  { code: "LA", name: "Louisiana" }, { code: "ME", name: "Maine" },
  { code: "MD", name: "Maryland" }, { code: "MA", name: "Massachusetts" },
  { code: "MI", name: "Michigan" }, { code: "MN", name: "Minnesota" },
  { code: "MS", name: "Mississippi" }, { code: "MO", name: "Missouri" },
  { code: "MT", name: "Montana" }, { code: "NE", name: "Nebraska" },
  { code: "NV", name: "Nevada" }, { code: "NH", name: "New Hampshire" },
  { code: "NJ", name: "New Jersey" }, { code: "NM", name: "New Mexico" },
  { code: "NY", name: "New York" }, { code: "NC", name: "North Carolina" },
  { code: "ND", name: "North Dakota" }, { code: "OH", name: "Ohio" },
  { code: "OK", name: "Oklahoma" }, { code: "OR", name: "Oregon" },
  { code: "PA", name: "Pennsylvania" }, { code: "RI", name: "Rhode Island" },
  { code: "SC", name: "South Carolina" }, { code: "SD", name: "South Dakota" },
  { code: "TN", name: "Tennessee" }, { code: "TX", name: "Texas" },
  { code: "UT", name: "Utah" }, { code: "VT", name: "Vermont" },
  { code: "VA", name: "Virginia" }, { code: "WA", name: "Washington" },
  { code: "WV", name: "West Virginia" }, { code: "WI", name: "Wisconsin" },
  { code: "WY", name: "Wyoming" },
];

export default function StartTrial() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const signup = useSignupTrial();
  const isAuthed = Boolean(getToken());

  const preview =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("preview") === "1";
  const dark =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("dark") === "1";

  useEffect(() => {
    if (isAuthed && !preview) setLocation("/app");
  }, [isAuthed, preview, setLocation]);

  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    state: "",
    password: "",
    confirm: "",
  });
  const [showPw, setShowPw] = useState(false);

  const set = (k: keyof typeof form, v: string) =>
    setForm((p) => ({ ...p, [k]: v }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.state) {
      toast({ variant: "destructive", title: "Please select your state" });
      return;
    }
    if (form.password.length < 8) {
      toast({
        variant: "destructive",
        title: "Password must be at least 8 characters",
      });
      return;
    }
    if (form.password !== form.confirm) {
      toast({ variant: "destructive", title: "Passwords do not match" });
      return;
    }
    signup.mutate(
      {
        data: {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          state: form.state,
          password: form.password,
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
              "Please check your information and try again.",
          });
        },
      }
    );
  };

  return (
    <div
      className={`bb-theme ${dark ? "dark" : ""} min-h-screen flex flex-col`}
      style={{ background: "var(--background)", color: "var(--foreground)" }}
    >
      <header className="px-5 pt-6 pb-2 flex items-center justify-center gap-2">
        <Sparkles className="h-5 w-5" />
        <span className="font-semibold">ContentLab</span>
        <span className="text-sm" style={{ color: "var(--muted)" }}>
          by BlackBull
        </span>
      </header>

      <main className="flex-1 w-full max-w-md mx-auto px-5 py-6">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-semibold tracking-tight">
            Start your free trial
          </h1>
          <p className="mt-1.5 text-sm" style={{ color: "var(--muted)" }}>
            7 days free. 2 generations per day. No card required.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Create your account</CardTitle>
            <CardDescription>Takes less than a minute.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Field
                  label="First name"
                  autoComplete="given-name"
                  value={form.firstName}
                  onChange={(v) => set("firstName", v)}
                  required
                  testId="input-firstname"
                />
                <Field
                  label="Last name"
                  autoComplete="family-name"
                  value={form.lastName}
                  onChange={(v) => set("lastName", v)}
                  required
                  testId="input-lastname"
                />
              </div>

              <Field
                label="Email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(v) => set("email", v)}
                required
                testId="input-email"
              />

              <div className="grid grid-cols-2 gap-3">
                <Field
                  label="Phone"
                  type="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(v) => set("phone", v)}
                  required
                  testId="input-phone"
                />
                <SelectField
                  label="State"
                  autoComplete="address-level1"
                  value={form.state}
                  onChange={(v) => set("state", v)}
                  required
                  testId="select-state"
                  placeholder="Select"
                  options={US_STATES.map((s) => ({
                    value: s.code,
                    label: s.name,
                  }))}
                />
              </div>

              <PasswordField
                label="Create password"
                autoComplete="new-password"
                value={form.password}
                onChange={(v) => set("password", v)}
                visible={showPw}
                onToggleVisible={() => setShowPw((s) => !s)}
                hint="At least 8 characters"
                testId="input-password"
              />

              <PasswordField
                label="Confirm password"
                autoComplete="new-password"
                value={form.confirm}
                onChange={(v) => set("confirm", v)}
                visible={showPw}
                onToggleVisible={() => setShowPw((s) => !s)}
                testId="input-confirm-password"
              />

              <Button
                type="submit"
                variant="primary"
                className="w-full mt-2"
                isDisabled={signup.isPending}
                data-testid="button-signup"
              >
                {signup.isPending && <Spinner className="mr-2 h-4 w-4" />}
                Start my free trial
              </Button>

              <p
                className="text-xs text-center"
                style={{ color: "var(--muted)" }}
              >
                By continuing you agree to our Terms and Privacy Policy.
              </p>
            </form>
          </CardContent>
        </Card>

        <p
          className="mt-6 text-sm text-center"
          style={{ color: "var(--muted)" }}
        >
          Already have an account?{" "}
          <Link href="/login" className="underline" style={{ color: "var(--foreground)" }}>
            Sign in
          </Link>
        </p>
      </main>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  autoComplete,
  required,
  testId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  autoComplete?: string;
  required?: boolean;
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
        autoComplete={autoComplete}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
      />
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  placeholder,
  autoComplete,
  required,
  testId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  testId?: string;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium block">
        {label}
      </label>
      <select
        id={id}
        autoComplete={autoComplete}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
        className="w-full h-10 rounded-md border px-3 text-sm outline-none focus:ring-2"
        style={{
          background: "var(--field-background)",
          color: "var(--field-foreground)",
          borderColor: "var(--field-border)",
        }}
      >
        <option value="">{placeholder ?? "Select"}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function PasswordField({
  label,
  value,
  onChange,
  visible,
  onToggleVisible,
  autoComplete,
  hint,
  testId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  visible: boolean;
  onToggleVisible: () => void;
  autoComplete?: string;
  hint?: string;
  testId?: string;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium block">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          minLength={8}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={testId}
          className="pr-10"
        />
        <button
          type="button"
          onClick={onToggleVisible}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded hover:opacity-70"
          style={{ color: "var(--muted)" }}
          data-testid="button-toggle-password"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {hint && (
        <p className="text-xs" style={{ color: "var(--muted)" }}>
          {hint}
        </p>
      )}
    </div>
  );
}
