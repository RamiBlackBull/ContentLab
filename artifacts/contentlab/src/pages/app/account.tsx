import { useGetMe } from "@workspace/api-client-react";
import { Card, Chip, Skeleton } from "@heroui/react";
import { format } from "date-fns";
import { User as UserIcon, Mail, Briefcase, CalendarDays, Sparkles } from "lucide-react";

export default function Account() {
  const { data: me, isLoading } = useGetMe();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48" />
        <div className="grid md:grid-cols-2 gap-6">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      </div>
    );
  }
  if (!me) return null;

  const used = Math.min(me.quota.generationsToday, me.quota.dailyLimit);
  const pct = me.quota.dailyLimit > 0 ? Math.round((used / me.quota.dailyLimit) * 100) : 0;

  return (
    <div className="space-y-8 pb-12">
      <div>
        <h1
          className="text-2xl md:text-3xl font-semibold"
          style={{ color: "var(--foreground)" }}
        >
          Account
        </h1>
        <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>
          Manage your profile and subscription.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <Card>
          <Card.Header>
            <Card.Title className="text-base font-semibold">Profile</Card.Title>
          </Card.Header>
          <Card.Content className="space-y-4">
            <ProfileRow icon={UserIcon} label="Name">
              {me.user.firstName} {me.user.lastName}
            </ProfileRow>
            <ProfileRow icon={Mail} label="Email">
              {me.user.email}
            </ProfileRow>
            {me.user.businessName && (
              <ProfileRow icon={Briefcase} label="Business">
                {me.user.businessName}
              </ProfileRow>
            )}
          </Card.Content>
        </Card>

        <Card>
          <Card.Header className="flex items-center justify-between">
            <Card.Title className="text-base font-semibold">Subscription</Card.Title>
            {me.quota.hasSubscription ? (
              <Chip color="success" variant="soft" size="sm">
                <Sparkles className="h-3 w-3 mr-1" />
                Pro
              </Chip>
            ) : (
              <Chip variant="soft" size="sm">
                Free Trial
              </Chip>
            )}
          </Card.Header>
          <Card.Content className="space-y-5">
            {!me.quota.hasSubscription && (
              <>
                <Row label="Trial started">
                  {format(new Date(me.quota.trialStartedAt), "MMM d, yyyy")}
                </Row>
                <Row label="Days remaining">
                  <span data-testid="text-trial-days-left" className="font-medium">
                    {me.quota.trialDaysLeft}
                  </span>
                </Row>
              </>
            )}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span style={{ color: "var(--muted)" }}>Generations today</span>
                <span className="font-medium tabular-nums">
                  {me.quota.generationsToday} / {me.quota.dailyLimit}
                </span>
              </div>
              <div
                className="h-2 rounded-full overflow-hidden"
                style={{ background: "var(--default)" }}
              >
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${pct}%`,
                    background:
                      pct >= 100 ? "var(--danger)" : "var(--accent)",
                  }}
                />
              </div>
            </div>
          </Card.Content>
        </Card>
      </div>
    </div>
  );
}

function ProfileRow({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof UserIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <div
        className="h-9 w-9 rounded-md flex items-center justify-center shrink-0 mt-0.5"
        style={{ background: "var(--surface-secondary)", color: "var(--foreground)" }}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium uppercase tracking-wide" style={{ color: "var(--muted)" }}>
          {label}
        </p>
        <p className="text-sm font-medium mt-0.5 break-words">{children}</p>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span style={{ color: "var(--muted)" }}>{label}</span>
      <span className="font-medium">{children}</span>
    </div>
  );
}
