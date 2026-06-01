import { ReactNode, useEffect, useState, type MouseEvent as ReactMouseEvent } from "react";
import { Link, useLocation } from "wouter";
import { useGetMe, useLogout, useAdminBridge } from "@workspace/api-client-react";
import { removeToken, setAdminToken, removeAdminToken } from "@/lib/auth";
import {
  Avatar,
  Button,
  Drawer,
  Spinner,
  Tooltip,
} from "@heroui/react";
import {
  PenTool,
  Briefcase,
  History as HistoryIcon,
  User as UserIcon,
  LogOut,
  Sparkles,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  AlertTriangle,
  CheckCircle2,
  Shield,
} from "lucide-react";
import {
  UnsavedChangesProvider,
  useUnsavedChanges,
} from "@/lib/unsaved-changes";
import { useToast } from "@/hooks/use-toast";

type NavItem = {
  label: string;
  href: string;
  icon: typeof PenTool;
};

const NAV_ITEMS: NavItem[] = [
  { label: "Create", href: "/", icon: PenTool },
  { label: "Content Profile", href: "/content-profile", icon: Briefcase },
  { label: "History", href: "/history", icon: HistoryIcon },
  { label: "Account", href: "/account", icon: UserIcon },
];

const COLLAPSED_KEY = "bb:sidebar:collapsed";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <UnsavedChangesProvider>
      <AppLayoutInner>{children}</AppLayoutInner>
    </UnsavedChangesProvider>
  );
}

function AppLayoutInner({ children }: { children: ReactNode }) {
  const [location, setLocation] = useLocation();
  const { data: me, isLoading } = useGetMe();
  const logout = useLogout();
  const adminBridge = useAdminBridge();
  const { toast } = useToast();

  const handleOpenAdmin = () => {
    const go = () => {
      adminBridge.mutate(undefined, {
        onSuccess: (res) => {
          setAdminToken(res.token);
          window.location.assign(
            `${import.meta.env.BASE_URL.replace(/\/$/, "")}/admin`,
          );
        },
        onError: () => {
          toast({
            variant: "destructive",
            title: "Couldn't open the admin dashboard",
          });
        },
      });
    };
    if (!requestNavigate(go)) {
      go();
    }
  };
  const {
    requestNavigate,
    pending,
    saveAndProceed,
    discardAndProceed,
    cancel,
  } = useUnsavedChanges();
  const [isSaving, setIsSaving] = useState(false);

  const handleSaveAndProceed = async () => {
    setIsSaving(true);
    const ok = await saveAndProceed();
    setIsSaving(false);
    if (ok) {
      toast({
        variant: "success",
        title: "Changes made and saved",
      });
    }
  };

  const makeNavClickHandler = (href: string, after?: () => void) => {
    return (e: ReactMouseEvent<HTMLAnchorElement>) => {
      if (requestNavigate(() => setLocation(href))) {
        e.preventDefault();
      }
      after?.();
    };
  };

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
    const doSignOut = () => {
      logout.mutate(undefined, {
        onSettled: () => {
          removeToken();
          removeAdminToken();
          setLocation("~/");
        },
      });
    };
    if (!requestNavigate(doSignOut)) {
      doSignOut();
    }
  };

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

  const isSuperAdmin = !!me?.user?.isSuperAdmin;

  const sidebarContent = (
    <SidebarInner
      collapsed={collapsed}
      currentPath={location}
      onNavigate={() => setMobileOpen(false)}
      onToggleCollapse={() => setCollapsed((c) => !c)}
      onSignOut={handleSignOut}
      isSigningOut={logout.isPending}
      makeNavClickHandler={makeNavClickHandler}
      isSuperAdmin={isSuperAdmin}
      onOpenAdmin={handleOpenAdmin}
      isOpeningAdmin={adminBridge.isPending}
    />
  );

  return (
    <div
      className="bb-theme h-screen flex overflow-hidden"
      style={{ background: "var(--background)", color: "var(--foreground)" }}
    >
      {/* Desktop sidebar + outside collapse tab */}
      <div className="hidden md:block relative shrink-0">
        <aside
          className="h-full flex flex-col border-r transition-[width] duration-200 ease-out"
          style={{
            width: collapsed ? 76 : 216,
            borderColor: "var(--border)",
            background: "var(--surface)",
          }}
        >
          {sidebarContent}
        </aside>
        {/* Floating collapse/expand tab on the outside right edge */}
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          data-testid={collapsed ? "button-expand-sidebar" : "button-collapse-sidebar"}
          className="absolute top-20 -right-3 z-20 h-7 w-7 rounded-full border flex items-center justify-center shadow-sm transition-colors"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border)",
            color: "var(--muted)",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = "var(--default)";
            e.currentTarget.style.color = "var(--foreground)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = "var(--surface)";
            e.currentTarget.style.color = "var(--muted)";
          }}
        >
          {collapsed ? (
            <PanelLeftOpen className="h-3.5 w-3.5" />
          ) : (
            <PanelLeftClose className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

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
                makeNavClickHandler={makeNavClickHandler}
                isSuperAdmin={isSuperAdmin}
                onOpenAdmin={handleOpenAdmin}
                isOpeningAdmin={adminBridge.isPending}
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

      <UnsavedChangesModal
        open={pending !== null}
        isSaving={isSaving}
        onSave={handleSaveAndProceed}
        onDiscard={discardAndProceed}
        onCancel={cancel}
      />
    </div>
  );
}

function UnsavedChangesModal({
  open,
  isSaving,
  onSave,
  onDiscard,
  onCancel,
}: {
  open: boolean;
  isSaving: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onCancel: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSaving) onCancel();
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, isSaving, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Unsaved changes"
    >
      <div
        className="absolute inset-0 bg-black/50"
        onClick={() => {
          if (!isSaving) onCancel();
        }}
        data-testid="modal-backdrop"
      />
      <div
        className="relative z-10 rounded-lg border shadow-2xl"
        style={{
          width: "min(320px, calc(100vw - 32px))",
          minHeight: 0,
          padding: 16,
          background: "var(--background)",
          color: "var(--foreground)",
          borderColor: "var(--border)",
        }}
      >
        <h2 style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.2, margin: 0 }}>
          Unsaved changes
        </h2>
        <p
          style={{
            fontSize: 12,
            lineHeight: 1.35,
            margin: "4px 0 0 0",
            color: "var(--muted)",
          }}
        >
          Save your changes before leaving this page?
        </p>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 }}>
          <button
            type="button"
            onClick={onDiscard}
            disabled={isSaving}
            data-testid="button-discard-changes"
            className="hover-elevate"
            style={{
              height: 30,
              padding: "0 10px",
              fontSize: 12,
              fontWeight: 500,
              borderRadius: 6,
              border: "1px solid var(--border)",
              background: "transparent",
              color: "var(--foreground)",
              cursor: isSaving ? "not-allowed" : "pointer",
              opacity: isSaving ? 0.6 : 1,
            }}
          >
            Discard
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={isSaving}
            data-testid="button-save-now"
            className="hover-elevate"
            style={{
              height: 30,
              padding: "0 12px",
              fontSize: 12,
              fontWeight: 600,
              borderRadius: 6,
              border: "1px solid var(--foreground)",
              background: "var(--foreground)",
              color: "var(--background)",
              cursor: isSaving ? "not-allowed" : "pointer",
              opacity: isSaving ? 0.6 : 1,
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            {isSaving ? (
              <>
                <Spinner className="h-3 w-3" />
                Saving…
              </>
            ) : (
              "Save now"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function SidebarInner({
  collapsed,
  currentPath,
  onNavigate,
  onToggleCollapse: _onToggleCollapse,
  onSignOut,
  isSigningOut,
  makeNavClickHandler,
  isSuperAdmin,
  onOpenAdmin,
  isOpeningAdmin,
}: {
  collapsed: boolean;
  currentPath: string;
  onNavigate?: () => void;
  onToggleCollapse?: () => void;
  onSignOut: () => void;
  isSigningOut: boolean;
  makeNavClickHandler: (
    href: string,
    after?: () => void,
  ) => (e: ReactMouseEvent<HTMLAnchorElement>) => void;
  isSuperAdmin: boolean;
  onOpenAdmin: () => void;
  isOpeningAdmin: boolean;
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
          justifyContent: collapsed ? "center" : "flex-start",
        }}
      >
        <Link
          href="/"
          onClick={makeNavClickHandler("/", onNavigate)}
          className="flex items-center gap-2 font-semibold tracking-tight"
          style={{ color: "var(--foreground)" }}
          data-testid="link-logo"
        >
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-md shrink-0"
            style={{
              background: "var(--foreground)",
              color: "var(--background)",
            }}
          >
            <Sparkles className="h-4 w-4" />
          </span>
          {!collapsed && <span className="text-[15px]">ContentLab</span>}
        </Link>
      </div>

      {/* Nav */}
      <nav
        className="flex-1 overflow-y-auto py-3"
        style={{ paddingLeft: collapsed ? 18 : 12, paddingRight: collapsed ? 18 : 12 }}
      >
        <ul className="space-y-1.5">
          {NAV_ITEMS.map((item) => (
            <NavRow
              key={item.href}
              item={item}
              active={currentPath === item.href}
              collapsed={collapsed}
              onClick={makeNavClickHandler(item.href, onNavigate)}
            />
          ))}
        </ul>
      </nav>

      {/* Footer actions */}
      <div
        className="border-t shrink-0 py-3 flex flex-col gap-1.5"
        style={{
          borderColor: "var(--border)",
          paddingLeft: collapsed ? 18 : 12,
          paddingRight: collapsed ? 18 : 12,
        }}
      >
        {isSuperAdmin && (
          <FooterAction
            icon={Shield}
            label="Admin dashboard"
            collapsed={collapsed}
            onPress={onOpenAdmin}
            loading={isOpeningAdmin}
            testId="button-open-admin"
          />
        )}
        <FooterAction
          icon={LogOut}
          label="Sign out"
          collapsed={collapsed}
          onPress={onSignOut}
          loading={isSigningOut}
          testId="button-signout"
        />
      </div>
    </div>
  );
}

function NavRow({
  item,
  active,
  collapsed,
  onClick,
}: {
  item: NavItem;
  active: boolean;
  collapsed: boolean;
  onClick?: (e: ReactMouseEvent<HTMLAnchorElement>) => void;
}) {
  const Icon = item.icon;
  const inner = (
    <Link
      href={item.href}
      onClick={onClick}
      data-testid={`nav-${item.href.replace(/\//g, "-")}`}
      className="flex items-center gap-3 rounded-lg text-sm font-medium transition-colors"
      style={{
        height: 40,
        width: collapsed ? 40 : "auto",
        margin: collapsed ? "0 auto" : undefined,
        padding: collapsed ? "0" : "0 12px",
        justifyContent: collapsed ? "center" : "flex-start",
        background: active ? "var(--foreground)" : "transparent",
        color: active ? "var(--background)" : "var(--foreground)",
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
    <li className={collapsed ? "flex justify-center" : ""}>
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
      className="flex items-center gap-3 rounded-lg text-sm font-medium transition-colors"
      style={{
        height: 40,
        width: collapsed ? 40 : "100%",
        margin: collapsed ? "0 auto" : undefined,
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
      <div className="block w-full">
        <Tooltip>
          <Tooltip.Trigger>{child}</Tooltip.Trigger>
          <Tooltip.Content>{label}</Tooltip.Content>
        </Tooltip>
      </div>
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
        className="block rounded-lg"
        style={{ width: collapsed ? 40 : "100%", margin: collapsed ? "0 auto" : undefined }}
        onMouseEnter={(e) => {
          (e.currentTarget as HTMLAnchorElement).style.background = "var(--default)";
        }}
        onMouseLeave={(e) => {
          (e.currentTarget as HTMLAnchorElement).style.background = "transparent";
        }}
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
      className="block rounded-lg disabled:opacity-60"
      style={{ width: collapsed ? 40 : "100%", margin: collapsed ? "0 auto" : undefined }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = "var(--default)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.background = "transparent";
      }}
    >
      {body}
    </button>,
  );
}
