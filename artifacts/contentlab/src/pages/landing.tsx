import { useState } from "react";
import { Link, useLocation } from "wouter";
import {
  useGetLanding,
  useSignupTrial,
} from "@workspace/api-client-react";
import { setToken } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Sparkles, ArrowRight } from "lucide-react";

export default function Landing() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { data: landing, isLoading } = useGetLanding();
  const signup = useSignupTrial();

  const [isOpen, setIsOpen] = useState(false);
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    businessName: "",
    about: "",
    password: "",
  });

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
        },
      },
      {
        onSuccess: (res) => {
          setToken(res.token);
          setIsOpen(false);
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

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream">
        <Loader2 className="h-8 w-8 animate-spin text-ink" />
      </div>
    );
  }

  const c = landing;

  return (
    <div className="min-h-screen bg-cream text-ink">
      <header className="px-6 py-5 flex items-center justify-between max-w-6xl mx-auto">
        <div className="flex items-center gap-2 font-serif text-xl font-bold">
          <Sparkles className="h-5 w-5" />
          {c?.brand ?? "ContentLab"}
        </div>
        <nav className="flex items-center gap-3">
          <Link href="/login">
            <Button variant="ghost" data-testid="link-signin">
              Sign in
            </Button>
          </Link>
          <Button
            onClick={() => setIsOpen(true)}
            data-testid="button-cta-header"
          >
            {c?.ctaPrimary ?? "Start free trial"}
          </Button>
        </nav>
      </header>

      <section className="max-w-4xl mx-auto px-6 pt-16 pb-20 text-center">
        <p className="text-sm uppercase tracking-widest text-ink/60 mb-4">
          {c?.tagline}
        </p>
        <h1 className="font-serif text-5xl md:text-6xl font-bold leading-tight tracking-tight mb-6">
          {c?.headline}
        </h1>
        <p className="text-lg text-ink/70 max-w-2xl mx-auto mb-8">
          {c?.subheadline}
        </p>
        <div className="flex items-center justify-center gap-3">
          <Button
            size="lg"
            onClick={() => setIsOpen(true)}
            data-testid="button-cta-hero"
          >
            {c?.ctaPrimary ?? "Start free trial"}
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
          <Link href="/login">
            <Button size="lg" variant="outline" data-testid="link-secondary">
              {c?.ctaSecondary ?? "Sign in"}
            </Button>
          </Link>
        </div>
        {c?.socialProofStat && (
          <p className="mt-8 text-sm text-ink/60">{c.socialProofStat}</p>
        )}
      </section>

      {c && c.bullets.length > 0 && (
        <section className="max-w-5xl mx-auto px-6 pb-20 grid md:grid-cols-3 gap-8">
          {c.bullets.map((b, i) => (
            <div key={i} className="text-left">
              <h3 className="font-serif text-xl font-semibold mb-2">
                {b.title}
              </h3>
              <p className="text-ink/70 text-sm leading-relaxed">{b.body}</p>
            </div>
          ))}
        </section>
      )}

      {c && c.testimonials.length > 0 && (
        <section className="bg-white border-y border-ink/10">
          <div className="max-w-5xl mx-auto px-6 py-16 grid md:grid-cols-3 gap-8">
            {c.testimonials.map((t, i) => (
              <figure key={i}>
                <blockquote className="text-ink/80 italic mb-3">
                  "{t.quote}"
                </blockquote>
                <figcaption className="text-sm text-ink/60">
                  <span className="font-semibold text-ink">{t.author}</span>
                  {t.role && <span> — {t.role}</span>}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      <footer className="max-w-5xl mx-auto px-6 py-10 text-center text-sm text-ink/50">
        {c?.footerNote}
      </footer>

      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Start your 7-day trial</DialogTitle>
            <DialogDescription>
              Two generations per day, free for a week.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="firstName">First name</Label>
                <Input
                  id="firstName"
                  name="firstName"
                  required
                  value={formData.firstName}
                  onChange={handleChange}
                  data-testid="input-firstname"
                />
              </div>
              <div>
                <Label htmlFor="lastName">Last name</Label>
                <Input
                  id="lastName"
                  name="lastName"
                  required
                  value={formData.lastName}
                  onChange={handleChange}
                  data-testid="input-lastname"
                />
              </div>
            </div>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                required
                value={formData.email}
                onChange={handleChange}
                data-testid="input-email"
              />
            </div>
            <div>
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                name="phone"
                required
                value={formData.phone}
                onChange={handleChange}
                data-testid="input-phone"
              />
            </div>
            <div>
              <Label htmlFor="businessName">Business (optional)</Label>
              <Input
                id="businessName"
                name="businessName"
                value={formData.businessName}
                onChange={handleChange}
                data-testid="input-business"
              />
            </div>
            <div>
              <Label htmlFor="about">About you (optional)</Label>
              <Textarea
                id="about"
                name="about"
                rows={2}
                value={formData.about}
                onChange={handleChange}
                data-testid="input-about"
              />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input
                id="password"
                name="password"
                type="password"
                required
                minLength={8}
                value={formData.password}
                onChange={handleChange}
                data-testid="input-password"
              />
            </div>
            <DialogFooter>
              <Button
                type="submit"
                disabled={signup.isPending}
                data-testid="button-signup"
              >
                {signup.isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Start trial
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
