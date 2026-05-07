import { useGetMe } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";

export default function Account() {
  const { data: me, isLoading } = useGetMe();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48" />
        <Card>
          <CardContent className="p-6 space-y-4">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!me) return null;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-serif font-bold text-foreground">Account Settings</h1>
        <p className="text-muted-foreground mt-2">Manage your profile and subscription.</p>
      </div>

      <div className="grid md:grid-cols-2 gap-8">
        <Card>
          <CardHeader>
            <CardTitle>Profile Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Name</p>
              <p className="text-base font-medium">{me.user.firstName} {me.user.lastName}</p>
            </div>
            <div>
              <p className="text-sm font-medium text-muted-foreground">Email</p>
              <p className="text-base font-medium">{me.user.email}</p>
            </div>
            {me.user.businessName && (
              <div>
                <p className="text-sm font-medium text-muted-foreground">Business</p>
                <p className="text-base font-medium">{me.user.businessName}</p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Subscription Status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-muted-foreground">Plan</p>
              {me.quota.hasSubscription ? (
                <Badge variant="default">Pro Active</Badge>
              ) : (
                <Badge variant="secondary">Free Trial</Badge>
              )}
            </div>
            {!me.quota.hasSubscription && (
              <>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-muted-foreground">Trial Started</p>
                  <p className="text-base font-medium">{format(new Date(me.quota.trialStartedAt), "MMM d, yyyy")}</p>
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-medium text-muted-foreground">Days Remaining</p>
                  <p className="text-base font-medium" data-testid="text-trial-days-left">{me.quota.trialDaysLeft}</p>
                </div>
              </>
            )}
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-muted-foreground">Generations Today</p>
              <p className="text-base font-medium">{me.quota.generationsToday} / {me.quota.dailyLimit}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
