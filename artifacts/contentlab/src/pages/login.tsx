import { useEffect, useRef, useState } from "react";
import { useLocation, Link } from "wouter";
import { useLogin, useSsoMarketplace } from "@workspace/api-client-react";
import { getToken, setToken } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import {
  Button,
  Card,
  CardHeader,
  CardContent,
  CardTitle,
  CardDescription,
  Spinner,
} from "@heroui/react";
import { Sparkles, Eye, EyeOff } from "lucide-react";
import { FloatingField } from "@/components/floating-field";

export default function Login() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const login = useLogin();
  const sso = useSsoMarketplace();
  const isAuthed = Boolean(getToken());
  const ssoTried = useRef(false);

  const preview =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("preview") === "1";
  const dark =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("dark") === "1";

  useEffect(() => {
    if (preview) return;
    if (isAuthed) {
      setLocation("/app");
      return;
    }
    if (ssoTried.current) return;
    ssoTried.current = true;
    sso.mutate(undefined, {
      onSuccess: (res) => {
        setToken(res.token);
        setLocation("/app");
      },
      onError: () => {
        // No marketplace session, fall through to manual login.
      },
    });
  }, [isAuthed, preview, setLocation, sso]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    login.mutate(
      { data: { email, password } },
      {
        onSuccess: (res) => {
          setToken(res.token);
          setLocation("/app");
        },
        onError: (err) => {
          toast({
            variant: "destructive",
            title: "Login failed",
            description:
              (err instanceof Error ? err.message : null) ||
              "Please check your credentials and try again.",
          });
        },
      }
    );
  };

  return (
    <div
      className={`bb-theme ${dark ? "dark" : ""} min-h-screen flex flex-col justify-center`}
      style={{ background: "var(--background)", color: "var(--foreground)" }}
    >
      <div className="w-full max-w-[420px] mx-auto px-6 py-10">
        <div className="flex items-center justify-center gap-2 mb-6">
          <Sparkles className="h-4 w-4" />
          <span className="font-semibold text-sm">ContentLab</span>
          <span className="text-xs" style={{ color: "var(--muted)" }}>
            by BlackBull
          </span>
        </div>

        <Card className="w-full">
          <CardHeader className="text-center items-center">
            <CardTitle>Welcome back</CardTitle>
            <CardDescription>Sign in to continue creating.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-3">
              <FloatingField
                label="Email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={setEmail}
                testId="input-email"
              />
              <FloatingField
                label="Password"
                type={showPw ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={setPassword}
                testId="input-password"
                trailing={
                  <button
                    type="button"
                    onClick={() => setShowPw((s) => !s)}
                    aria-label={showPw ? "Hide password" : "Show password"}
                    className="p-2 rounded-md hover:opacity-70"
                    style={{ color: "var(--muted)" }}
                    data-testid="button-toggle-password"
                  >
                    {showPw ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                }
              />
              <Button
                type="submit"
                variant="primary"
                className="w-full h-11 mt-2 rounded-lg text-[15px] font-medium"
                isDisabled={login.isPending}
                data-testid="button-login"
              >
                {login.isPending && <Spinner className="mr-2 h-4 w-4" />}
                Sign in
              </Button>
            </form>
            <p
              className="mt-5 text-sm text-center"
              style={{ color: "var(--muted)" }}
            >
              New here?{" "}
              <Link
                href={preview ? "/start-trial?preview=1" : "/start-trial"}
                className="underline font-medium"
                style={{ color: "var(--foreground)" }}
              >
                Start a trial
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
