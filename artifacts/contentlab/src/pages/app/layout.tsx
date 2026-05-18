import { ReactNode, useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { useGetMe, useLogout } from "@workspace/api-client-react";
import { removeToken } from "@/lib/auth";
import {
  Avatar,
  Button,
  Drawer,
  Spinner,
  Tooltip,
} from "@heroui/react";
import {
  PenTool,
  History as HistoryIcon,
  User as UserIcon,
  LogOut,
  BookOpen,
  Sparkles,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

type NavItem = {
  label: string;
  href: string;
  icon: typeof PenTool;
};

const NAV_ITEMS: NavItem[] = [
  { label: "Create", href: "/app", icon: PenTool },
  { label: "History", href: "/app/history", icon: HistoryIcon },
  { label: "Account", href: "/app/account", icon: UserIcon },
];

const COLLAPSED_KEY = "bb:sidebar:collapsed";

export default function AppLayout({ children }: { children: ReactNode }) {
  const [location, setLocation] = useLocation();
  const { data: me, isLoading } = useGetMe();
  const logout = useLogout();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(COLLAPSED_KEY) === "1";
  });
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0");
  }, [collapsed]);

  const handleSignOut = () => {
    logout.mutate(undefined, {
      onSettled: () => {
        removeToken();
        setLocation("/");
      },
    });
  };

  const adminBase =
    (import.meta.env.BASE_URL || "/").replace(/\/$/, "") + "/admin";

  const initials = me?.user
    ? `${(me.user.firstName?.[0] ?? "").toUpperCase()}${(me.user.lastName?.[0] ?? "").toUpperCase()}` || "U"
    : "U";

  const fullName = me?.user
    ? `${me.user.firstName ?? ""} ${me.user.lastName ?? ""}`.trim() || me.user.email
    : "";

  const quotaLabel = (() => {
    if (!me) return null;
    if (me.quota.hasSubscription) {
      return { tone: "pro", text: "Pro" } as const;
    }
    const left = Math.max(0, me.quota.dailyLimit - me.quota.generationsToday);
    return {
      tone: "trial",
      text: `${left} / ${me.quota.dailyLimit} today · ${me.quota.trialDaysLeft}d trial`,
    } as const;
  })();

  const sidebarContent = (
    <SidebarInner
      collapsed={collapsed}
      currentPath={location}
      onNavigate={() => setMobileOpen(false)}
      onToggleCollapse={() => setCollapsed((c) => !c)}
      onSignOut={handleSignOut}
      isSigningOut={logout.isPending}
      adminBase={adminBase}
    />
  );

  return (
    <div
      className="bb-theme min-h-screen flex"
      style={{ background: "var(--background)", color: "var(--foreground)" }}
    >
      {/* Desktop sidebar */}
      <aside
        className="hidden md:flex flex-col border-r shrink-0 transition-[width] duration-200 ease-out"
        style={{
          width: collapsed ? 72 : 264,
          borderColor: "var(--border)",
          background: "var(--surface)",
        }}
      >
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      <Drawer isOpen={mobileOpen} onOpenChange={setMobileOpen}>
        <Drawer.Backdrop />
        <Drawer.Content placement="left" className="w-72 max-w-[85vw] p-0">
          <Drawer.Dialog className="h-full p-0">
            <div
              className="bb-theme h-full flex flex-col"
              style={{
                background: "var(--surface)",
                color: "var(--foreground)",
              }}
            >
              <SidebarInner
                collapsed={false}
                currentPath={location}
                onNavigate={() => setMobileOpen(false)}
                onSignOut={handleSignOut}
                isSigningOut={logout.isPending}
                adminBase={adminBase}
              />
            </div>
          </Drawer.Dialog>
        </Drawer.Content>
      </Drawer>

      {/* Main column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header
          className="h-14 md:h-16 flex items-center justify-between gap-3 px-3 md:px-6 border-b shrink-0"
          style={{
            borderColor: "var(--border)",
            background: "var(--background)",
          }}
        >
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="md:hidden h-9 w-9 p-0"
              onPress={() => setMobileOpen(true)}
              aria-label="Open menu"
              data-testid="button-open-sidebar"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <div
              className="md:hidden flex items-center gap-2 font-semibold text-sm"
              style={{ color: "var(--foreground)" }}
            >
              <Sparkles className="h-4 w-4" />
              ContentLab
            </div>
          </div>

          <div className="flex items-center gap-3">
            {!isLoading && quotaLabel && (
              <span
                className="hidden sm:inline-flex items-center rounded-full px-3 py-1 text-xs font-medium"
                style={{
                  background:
                    quotaLabel.tone === "pro"
                      ? "var(--accent-soft)"
                      : "var(--default)",
                  color:
                    quotaLabel.tone === "pro"
                      ? "var(--accent)"
                      : "var(--foreground)",
                }}
                data-testid="text-quota"
              >
                {quotaLabel.text}
              </span>
            )}
            {!isLoading && me && (
              <div className="flex items-center gap-2">
                <div className="hidden sm:flex flex-col items-end leading-tight">
                  <span className="text-xs font-medium">{fullName}</span>
                  <span
                    className="text-[11px]"
                    style={{ color: "var(--muted)" }}
                  >
                    {me.user.email}
                  </span>
                </div>
                <Avatar size="sm">
                  <Avatar.Fallback>{initials}</Avatar.Fallback>
                </Avatar>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-6xl px-4 md:px-8 py-6 md:py-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

function SidebarInner({
  collapsed,
  currentPath,
  onNavigate,
  onToggleCollapse,
  onSignOut,
  isSigningOut,
  adminBase,
}: {
  collapsed: boolean;
  currentPath: string;
  onNavigate?: () => void;
  onToggleCollapse?: () => void;
  onSignOut: () => void;
  isSigningOut: boolean;
  adminBase: string;
}) {
  return (
    <div className="h-full flex flex-col">
      {/* Logo row */}
      <div
        className="h-14 md:h-16 flex items-center border-b shrink-0"
        style={{
          borderColor: "var(--border)",
          paddingLeft: collapsed ? 0 : 20,
          paddingRight: collapsed ? 0 : 12,
          justifyContent: collapsed ? "center" : "space-between",
        }}
      >
        <Link
          href="/app"
          onClick={onNavigate}
          className="flex items-center gap-2 font-semibold tracking-tight"
          style={{ color: "var(--foreground)" }}
          data-testid="link-logo"
        >
          <span
            className="inline-flex h-7 w-7 items-center justify-center rounded-md"
            style={{
              background:
                "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <Sparkles className="h-4 w-4" />
          </span>
          {!collapsed && (
            <span className="text-[15px]">ContentLab</span>
          )}
        </Link>
        {onToggleCollapse && !collapsed && (
          <Tooltip>
            <Tooltip.Trigger>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0"
                onPress={onToggleCollapse}
                aria-label="Collapse sidebar"
                data-testid="button-collapse-sidebar"
              >
                <PanelLeftClose className="h-4 w-4" />
              </Button>
            </Tooltip.Trigger>
            <Tooltip.Content>Collapse</Tooltip.Content>
          </Tooltip>
        )}
      </div>

      {/* Nav */}
      <nav
        className="flex-1 overflow-y-auto py-3"
        style={{ paddingLeft: collapsed ? 8 : 12, paddingRight: collapsed ? 8 : 12 }}
      >
        <ul className="space-y-1">
          {NAV_ITEMS.map((item) => (
            <NavRow
              key={item.href}
              item={item}
              active={currentPath === item.href}
              collapsed={collapsed}
              onNavigate={onNavigate}
            />
          ))}
        </ul>
      </nav>

      {/* Footer actions */}
      <div
        className="border-t shrink-0 py-3 space-y-1"
        style={{
          borderColor: "var(--border)",
          paddingLeft: collapsed ? 8 : 12,
          paddingRight: collapsed ? 8 : 12,
        }}
      >
        <FooterAction
          icon={BookOpen}
          label="Knowledge Center"
          href={adminBase}
          external
          collapsed={collapsed}
          testId="link-admin-console"
        />
        <FooterAction
          icon={LogOut}
          label="Sign out"
          collapsed={collapsed}
          onPress={onSignOut}
          loading={isSigningOut}
          testId="button-signout"
        />
        {onToggleCollapse && collapsed && (
          <Tooltip>
            <Tooltip.Trigger>
              <Button
                variant="ghost"
                size="sm"
                className="w-full h-9 p-0 flex items-center justify-center"
                onPress={onToggleCollapse}
                aria-label="Expand sidebar"
                data-testid="button-expand-sidebar"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </Button>
            </Tooltip.Trigger>
            <Tooltip.Content>Expand</Tooltip.Content>
          </Tooltip>
        )}
      </div>
    </div>
  );
}

function NavRow({
  item,
  active,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const inner = (
    <Link
      href={item.href}
      onClick={onNavigate}
      data-testid={`nav-${item.href.replace(/\//g, "-")}`}
      className="flex items-center gap-3 rounded-lg text-sm font-medium transition-colors"
      style={{
        height: 38,
        padding: collapsed ? "0" : "0 12px",
        justifyContent: collapsed ? "center" : "flex-start",
        background: active
          ? "var(--accent-soft)"
          : "transparent",
        color: active ? "var(--accent)" : "var(--foreground)",
      }}
      onMouseEnter={(e) => {
        if (!active)
          (e.currentTarget as HTMLAnchorElement).style.background =
            "var(--default)";
      }}
      onMouseLeave={(e) => {
        if (!active)
          (e.currentTarget as HTMLAnchorElement).style.background = "transparent";
      }}
    >
      <Icon className="h-[18px] w-[18px] shrink-0" />
      {!collapsed ? <span>{item.label}</span> : <span className="sr-only">{item.label}</span>}
    </Link>
  );

  return (
    <li>
      {collapsed ? (
        <Tooltip>
          <Tooltip.Trigger>{inner}</Tooltip.Trigger>
          <Tooltip.Content>{item.label}</Tooltip.Content>
        </Tooltip>
      ) : (
        inner
      )}
    </li>
  );
}

function FooterAction({
  icon: Icon,
  label,
  href,
  external,
  collapsed,
  onPress,
  loading,
  testId,
}: {
  icon: typeof PenTool;
  label: string;
  href?: string;
  external?: boolean;
  collapsed: boolean;
  onPress?: () => void;
  loading?: boolean;
  testId?: string;
}) {
  const body = (
    <span
      className="flex items-center gap-3 w-full rounded-lg text-sm font-medium"
      style={{
        height: 38,
        padding: collapsed ? "0" : "0 12px",
        justifyContent: collapsed ? "center" : "flex-start",
        color: "var(--muted)",
      }}
    >
      {loading ? (
        <Spinner className="h-[18px] w-[18px]" />
      ) : (
        <Icon className="h-[18px] w-[18px] shrink-0" />
      )}
      {!collapsed ? <span>{label}</span> : <span className="sr-only">{label}</span>}
    </span>
  );

  const wrap = (child: React.ReactNode) =>
    collapsed ? (
      <Tooltip>
        <Tooltip.Trigger>{child}</Tooltip.Trigger>
        <Tooltip.Content>{label}</Tooltip.Content>
      </Tooltip>
    ) : (
      child
    );

  if (href) {
    return wrap(
      <a
        href={href}
        target={external ? "_blank" : undefined}
        rel={external ? "noreferrer" : undefined}
        data-testid={testId}
        className="block rounded-lg hover:bg-[var(--default)]"
      >
        {body}
      </a>,
    );
  }
  return wrap(
    <button
      type="button"
      onClick={onPress}
      disabled={loading}
      data-testid={testId}
      className="block w-full rounded-lg hover:bg-[var(--default)] disabled:opacity-60"
    >
      {body}
    </button>,
  );
}
