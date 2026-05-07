import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import { useAdminLogin, useAdminSsoMarketplace } from "@workspace/api-client-react";
import { getAdminToken, setAdminToken } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

export default function AdminLogin() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const login = useAdminLogin();
  const sso = useAdminSsoMarketplace();
  const isAuthed = Boolean(getAdminToken());
  const ssoTried = useRef(false);

  useEffect(() => {
    if (isAuthed) {
      setLocation("/admin");
      return;
    }
    if (ssoTried.current) return;
    ssoTried.current = true;
    sso.mutate(undefined, {
      onSuccess: (res) => {
        setAdminToken(res.token);
        setLocation("/admin");
      },
      onError: () => {
        // No marketplace admin session — fall through to manual login.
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
          setAdminToken(res.token);
          setLocation("/admin");
        },
        onError: (err) => {
          toast({
            variant: "destructive",
            title: "Admin login failed",
            description:
              (err instanceof Error ? err.message : null) ||
              "Please check your credentials.",
          });
        },
      }
    );
  };

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col justify-center px-6 py-12">
      <div className="mx-auto w-full max-w-md">
        <div className="text-center mb-6">
          <h1 className="font-serif text-3xl font-bold text-white">
            Admin Control Panel
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Restricted access
          </p>
        </div>
        <Card className="bg-zinc-900 border-zinc-800 text-zinc-100">
          <CardHeader>
            <CardTitle>Admin sign in</CardTitle>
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
                  className="bg-zinc-800 border-zinc-700 text-white"
                  data-testid="input-admin-email"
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
                  className="bg-zinc-800 border-zinc-700 text-white"
                  data-testid="input-admin-password"
                />
              </div>
              <Button
                type="submit"
                className="w-full"
                disabled={login.isPending}
                data-testid="button-admin-login"
              >
                {login.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Sign in
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
