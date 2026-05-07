import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useGetMe, useLogout } from "@workspace/api-client-react";
import { removeToken } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { PenTool, History, User, LogOut, Loader2 } from "lucide-react";

export default function AppLayout({ children }: { children: ReactNode }) {
  const [location, setLocation] = useLocation();
  const { data: me, isLoading } = useGetMe();
  const logout = useLogout();

  const handleSignOut = () => {
    logout.mutate(undefined, {
      onSettled: () => {
        removeToken();
        setLocation("/");
      }
    });
  };

  const navItems = [
    { label: "New Generation", href: "/app", icon: PenTool },
    { label: "History", href: "/app/history", icon: History },
    { label: "Account", href: "/app/account", icon: User },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className="w-full md:w-64 bg-card border-r border-border shrink-0 flex flex-col">
        <div className="h-16 flex items-center px-6 border-b border-border">
          <span className="font-serif font-bold text-xl">BlackBull</span>
        </div>
        <nav className="flex-1 py-6 px-4 space-y-2">
          {navItems.map((item) => {
            const isActive = location === item.href;
            return (
              <Link key={item.href} href={item.href}>
                <Button
                  variant={isActive ? "secondary" : "ghost"}
                  className="w-full justify-start"
                >
                  <item.icon className="mr-3 h-5 w-5" />
                  {item.label}
                </Button>
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-border">
          <Button
            variant="ghost"
            className="w-full justify-start text-muted-foreground"
            onClick={handleSignOut}
            disabled={logout.isPending}
          >
            {logout.isPending ? <Loader2 className="mr-3 h-5 w-5 animate-spin" /> : <LogOut className="mr-3 h-5 w-5" />}
            Sign Out
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 flex items-center justify-end px-8 border-b border-border bg-background shrink-0">
          {!isLoading && me && (
            <div className="flex items-center space-x-4 text-sm">
              {me.quota.hasSubscription ? (
                <span className="text-primary font-medium">Pro</span>
              ) : (
                <span className="text-muted-foreground">
                  Trial: {me.quota.trialDaysLeft} days left
                </span>
              )}
              <div className="h-4 w-px bg-border"></div>
              <span className="text-muted-foreground">
                Usage: <span className="font-medium text-foreground">{me.quota.generationsToday}</span> / {me.quota.dailyLimit}
              </span>
            </div>
          )}
        </header>
        <main className="flex-1 overflow-y-auto p-4 md:p-8">
          <div className="max-w-6xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
