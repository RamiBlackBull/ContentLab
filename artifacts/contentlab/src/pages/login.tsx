import { useEffect, useRef, useState } from "react";
import { useLocation, Link } from "wouter";
import { useLogin, useSsoMarketplace } from "@workspace/api-client-react";
import { getToken, setToken } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";
import {
  Button,
  Input,
  Label,
  Card,
  CardHeader,
  CardContent,
  CardTitle,
  CardDescription,
  Spinner,
} from "@heroui/react";
import { Sparkles } from "lucide-react";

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

  const dark =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("dark") === "1";

  return (
    <div
      className={`bb-theme ${dark ? "dark" : ""} min-h-screen flex flex-col justify-center`}
      style={{ background: "var(--background)" }}
    >
      <div className="mx-auto w-full max-w-md px-4 py-12">
        <div className="flex items-center justify-center gap-2 mb-6">
          <Sparkles className="h-5 w-5" />
          <span className="font-semibold text-lg">ContentLab by BlackBull</span>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Welcome back</CardTitle>
            <CardDescription>Sign in to continue creating.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="login-email" className="text-sm font-medium block">
                  Email
                </Label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  data-testid="input-email"
                />
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor="login-password"
                  className="text-sm font-medium block"
                >
                  Password
                </Label>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  data-testid="input-password"
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                className="w-full"
                isDisabled={login.isPending}
                data-testid="button-login"
              >
                {login.isPending && <Spinner className="mr-2 h-4 w-4" />}
                Sign in
              </Button>
            </form>
            <p
              className="mt-4 text-sm text-center"
              style={{ color: "var(--muted)" }}
            >
              New here?{" "}
              <Link
                href={preview ? "/start-trial?preview=1" : "/start-trial"}
                className="underline"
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
