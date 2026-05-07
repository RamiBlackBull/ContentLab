import { useState } from "react";
import { Link, useLocation } from "wouter";
import { motion } from "framer-motion";
import { useLogin } from "@workspace/api-client-react";
import { setToken } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

export default function Login() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const login = useLogin();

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
      },
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="px-6 sm:px-10 py-6 flex items-center justify-between">
        <Link href="/" className="font-serif text-xl tracking-tight">
          BlackBull
        </Link>
        <Link
          href="/"
          className="text-sm text-muted-foreground hover:text-foreground transition"
          data-testid="link-back-to-landing"
        >
          Back to home
        </Link>
      </header>
      <main className="flex-1 flex items-center justify-center px-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-md"
        >
          <div className="text-center mb-8">
            <h1 className="font-serif text-3xl sm:text-4xl tracking-tight">
              Welcome back
            </h1>
            <p className="mt-2 text-muted-foreground">
              Sign in to your ContentLab workspace.
            </p>
          </div>
          <form
            onSubmit={handleSubmit}
            className="space-y-5 bg-card border rounded-2xl p-8 shadow-sm"
            data-testid="form-login"
          >
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                data-testid="input-email"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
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
            <p className="text-sm text-muted-foreground text-center">
              No account yet?{" "}
              <Link
                href="/"
                className="text-foreground underline underline-offset-4"
                data-testid="link-signup"
              >
                Start your free trial
              </Link>
            </p>
          </form>
        </motion.div>
      </main>
    </div>
  );
}
