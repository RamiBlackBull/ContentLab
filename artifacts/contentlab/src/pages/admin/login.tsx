import { useState } from "react";
import { useLocation } from "wouter";
import { useAdminLogin } from "@workspace/api-client-react";
import { setAdminToken } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Loader2, ShieldCheck } from "lucide-react";

export default function AdminLogin() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const login = useAdminLogin();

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
      },
    );
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-950 px-6">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center text-center mb-8">
          <div className="h-12 w-12 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-4">
            <ShieldCheck className="h-6 w-6 text-zinc-200" />
          </div>
          <h1 className="font-serif text-3xl tracking-tight text-zinc-50">
            Admin Control Panel
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            ContentLab by BlackBull — internal access only.
          </p>
        </div>
        <form
          onSubmit={handleSubmit}
          className="space-y-5 bg-zinc-900 border border-zinc-800 rounded-2xl p-8"
          data-testid="form-admin-login"
        >
          <div className="space-y-2">
            <Label htmlFor="admin-email" className="text-zinc-200">
              Email
            </Label>
            <Input
              id="admin-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="bg-zinc-950 border-zinc-800 text-zinc-100"
              data-testid="input-admin-email"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-password" className="text-zinc-200">
              Password
            </Label>
            <Input
              id="admin-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="bg-zinc-950 border-zinc-800 text-zinc-100"
              data-testid="input-admin-password"
            />
          </div>
          <Button
            type="submit"
            className="w-full bg-zinc-100 text-zinc-950 hover:bg-white"
            disabled={login.isPending}
            data-testid="button-admin-login"
          >
            {login.isPending && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            )}
            Sign in
          </Button>
        </form>
      </div>
    </div>
  );
}
