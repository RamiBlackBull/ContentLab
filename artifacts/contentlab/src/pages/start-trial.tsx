import { useEffect, useId, useState } from "react";
import { useLocation, Link } from "wouter";
import { useSignupTrial } from "@workspace/api-client-react";
import { getToken, setToken } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import { Button, Spinner } from "@heroui/react";
import { Sparkles, Eye, EyeOff } from "lucide-react";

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
    password: "",
    confirm: "",
  });
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const set = (k: keyof typeof form, v: string) =>
    setForm((p) => ({ ...p, [k]: v }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
          state: "",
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
      <div className="w-full max-w-[420px] mx-auto px-6 py-6 flex-1 flex flex-col">
        <div className="flex items-center justify-center gap-2 mb-5">
          <Sparkles className="h-4 w-4" />
          <span className="font-semibold text-sm">ContentLab</span>
          <span className="text-xs" style={{ color: "var(--muted)" }}>
            by BlackBull
          </span>
        </div>

        <div className="text-center mb-5">
          <h1 className="text-[22px] leading-tight font-semibold tracking-tight">
            Start your free trial
          </h1>
          <p className="mt-1.5 text-sm" style={{ color: "var(--muted)" }}>
            7 days free, 2 generations per day. No card required.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <FloatingField
            label="First name"
            autoComplete="given-name"
            value={form.firstName}
            onChange={(v) => set("firstName", v)}
            testId="input-firstname"
          />
          <FloatingField
            label="Last name"
            autoComplete="family-name"
            value={form.lastName}
            onChange={(v) => set("lastName", v)}
            testId="input-lastname"
          />
          <FloatingField
            label="Email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(v) => set("email", v)}
            testId="input-email"
          />
          <FloatingField
            label="Phone"
            type="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={(v) => set("phone", v)}
            testId="input-phone"
          />
          <FloatingField
            label="Create password"
            type={showPw ? "text" : "password"}
            autoComplete="new-password"
            value={form.password}
            onChange={(v) => set("password", v)}
            minLength={8}
            testId="input-password"
            trailing={
              <PasswordToggle visible={showPw} onClick={() => setShowPw((s) => !s)} />
            }
          />
          <FloatingField
            label="Confirm password"
            type={showConfirm ? "text" : "password"}
            autoComplete="new-password"
            value={form.confirm}
            onChange={(v) => set("confirm", v)}
            minLength={8}
            testId="input-confirm-password"
            trailing={
              <PasswordToggle
                visible={showConfirm}
                onClick={() => setShowConfirm((s) => !s)}
              />
            }
          />

          <Button
            type="submit"
            variant="primary"
            className="w-full h-11 mt-1 text-[15px] font-medium"
            isDisabled={signup.isPending}
            data-testid="button-signup"
          >
            {signup.isPending && <Spinner className="mr-2 h-4 w-4" />}
            Start my free trial
          </Button>
        </form>

        <div className="mt-4 text-center">
          <p className="text-xs" style={{ color: "var(--muted)" }}>
            By continuing you agree to our Terms and Privacy Policy.
          </p>
          <p className="mt-3 text-sm" style={{ color: "var(--muted)" }}>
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
    </div>
  );
}

function FloatingField({
  label,
  value,
  onChange,
  type = "text",
  autoComplete,
  minLength,
  testId,
  trailing,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  autoComplete?: string;
  minLength?: number;
  testId?: string;
  trailing?: React.ReactNode;
}) {
  const id = useId();
  const filled = value.length > 0;
  return (
    <div className="relative">
      <input
        id={id}
        type={type}
        autoComplete={autoComplete}
        required
        minLength={minLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
        placeholder=" "
        className={`peer w-full h-14 rounded-lg border px-3.5 pt-5 pb-1.5 ${
          trailing ? "pr-11" : ""
        } text-[15px] outline-none transition focus:ring-2 focus:ring-offset-0`}
        style={{
          background: "var(--field-background)",
          color: "var(--field-foreground)",
          borderColor: "var(--field-border)",
        }}
      />
      <label
        htmlFor={id}
        className={`pointer-events-none absolute left-3.5 transition-all
          ${
            filled
              ? "top-1.5 text-[11px]"
              : "top-1/2 -translate-y-1/2 text-[15px]"
          }
          peer-focus:top-1.5 peer-focus:-translate-y-0 peer-focus:text-[11px]`}
        style={{ color: "var(--muted)" }}
      >
        {label}
      </label>
      {trailing && (
        <div className="absolute right-2 top-1/2 -translate-y-1/2">
          {trailing}
        </div>
      )}
    </div>
  );
}

function PasswordToggle({
  visible,
  onClick,
}: {
  visible: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={visible ? "Hide password" : "Show password"}
      className="p-2 rounded-md hover:opacity-70"
      style={{ color: "var(--muted)" }}
      data-testid="button-toggle-password"
    >
      {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
    </button>
  );
}
