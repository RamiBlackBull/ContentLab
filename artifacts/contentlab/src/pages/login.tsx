import { useEffect, useRef, useState } from "react";
import { useLocation, Link } from "wouter";
import { useLogin, useSsoMarketplace } from "@workspace/api-client-react";
import { getToken, setToken } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

export default function Login() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const login = useLogin();
  const sso = useSsoMarketplace();
  const isAuthed = Boolean(getToken());
  const ssoTried = useRef(false);

  useEffect(() => {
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
        // No marketplace session - fall through to manual login.
      },
    });
  }, [isAuthed, setLocation, sso]);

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

  return (
    <div className="min-h-screen bg-cream flex flex-col justify-center px-6 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="text-center mb-6">
          <h1 className="font-serif text-3xl font-bold text-ink">
            Welcome back
          </h1>
          <p className="text-sm text-ink/60 mt-1">
            Sign in to continue creating.
          </p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  data-testid="input-email"
                />
              </div>
              <div>
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  data-testid="input-password"
                />
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={login.isPending}
                data-testid="button-login"
              >
                {login.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Sign in
              </Button>
            </form>
            <div className="mt-4 text-sm text-center text-ink/60">
              New here?{" "}
              <Link href="/" className="text-ink underline">
                Start a trial
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
