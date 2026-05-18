import { useEffect, useId, useState } from "react";
import { useLocation, Link } from "wouter";
import { useSignupTrial } from "@workspace/api-client-react";
import { getToken, setToken } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Button, Spinner } from "@heroui/react";
import { Sparkles, Eye, EyeOff, ChevronDown } from "lucide-react";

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

const fieldClass =
  "w-full h-11 rounded-lg border px-3.5 text-[15px] outline-none transition focus:ring-2 focus:ring-offset-0";
const fieldStyle: React.CSSProperties = {
  background: "var(--field-background)",
  color: "var(--field-foreground)",
  borderColor: "var(--field-border)",
};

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
  const [showConfirm, setShowConfirm] = useState(false);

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
      className={`bb-theme ${dark ? "dark" : ""} min-h-screen`}
      style={{ background: "var(--background)", color: "var(--foreground)" }}
    >
      <div className="w-full max-w-[440px] mx-auto px-6 py-10">
        <div className="flex items-center justify-center gap-2 mb-8">
          <Sparkles className="h-5 w-5" />
          <span className="font-semibold">ContentLab</span>
          <span className="text-sm" style={{ color: "var(--muted)" }}>
            by BlackBull
          </span>
        </div>

        <div className="text-center mb-7">
          <h1 className="text-[26px] leading-tight font-semibold tracking-tight">
            Start your free trial
          </h1>
          <p
            className="mt-2 text-sm"
            style={{ color: "var(--muted)" }}
          >
            7 days free, 2 generations per day. No credit card required.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <Field
            label="First name"
            autoComplete="given-name"
            value={form.firstName}
            onChange={(v) => set("firstName", v)}
            testId="input-firstname"
          />
          <Field
            label="Last name"
            autoComplete="family-name"
            value={form.lastName}
            onChange={(v) => set("lastName", v)}
            testId="input-lastname"
          />
          <Field
            label="Email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(v) => set("email", v)}
            testId="input-email"
          />
          <Field
            label="Phone"
            type="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={(v) => set("phone", v)}
            testId="input-phone"
          />
          <SelectField
            label="State"
            autoComplete="address-level1"
            value={form.state}
            onChange={(v) => set("state", v)}
            placeholder="Select your state"
            options={US_STATES.map((s) => ({ value: s.code, label: s.name }))}
            testId="select-state"
          />
          <PasswordField
            label="Create password"
            autoComplete="new-password"
            value={form.password}
            onChange={(v) => set("password", v)}
            visible={showPw}
            onToggleVisible={() => setShowPw((s) => !s)}
            hint="Use at least 8 characters."
            testId="input-password"
          />
          <PasswordField
            label="Confirm password"
            autoComplete="new-password"
            value={form.confirm}
            onChange={(v) => set("confirm", v)}
            visible={showConfirm}
            onToggleVisible={() => setShowConfirm((s) => !s)}
            testId="input-confirm-password"
          />

          <Button
            type="submit"
            variant="primary"
            className="w-full h-11 mt-2 text-[15px] font-medium"
            isDisabled={signup.isPending}
            data-testid="button-signup"
          >
            {signup.isPending && <Spinner className="mr-2 h-4 w-4" />}
            Start my free trial
          </Button>

          <p
            className="text-xs text-center leading-relaxed"
            style={{ color: "var(--muted)" }}
          >
            By continuing you agree to our Terms of Service and Privacy Policy.
          </p>
        </form>

        <p
          className="mt-8 text-sm text-center"
          style={{ color: "var(--muted)" }}
        >
          Already have an account?{" "}
          <Link
            href="/login"
            className="underline font-medium"
            style={{ color: "var(--foreground)" }}
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  autoComplete,
  testId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  autoComplete?: string;
  testId?: string;
}) {
  const id = useId();
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium block">
        {label}
      </label>
      <input
        id={id}
        type={type}
        autoComplete={autoComplete}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
        className={fieldClass}
        style={fieldStyle}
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
  testId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  autoComplete?: string;
  testId?: string;
}) {
  const id = useId();
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium block">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          autoComplete={autoComplete}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={testId}
          className={`${fieldClass} appearance-none pr-10`}
          style={fieldStyle}
        >
          <option value="" disabled>
            {placeholder ?? "Select"}
          </option>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 pointer-events-none"
          style={{ color: "var(--muted)" }}
        />
      </div>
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
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium block">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          minLength={8}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={testId}
          className={`${fieldClass} pr-11`}
          style={fieldStyle}
        />
        <button
          type="button"
          onClick={onToggleVisible}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-md hover:opacity-70"
          style={{ color: "var(--muted)" }}
          data-testid={`button-toggle-${testId}`}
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
