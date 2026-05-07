import { ReactNode } from "react";
import { Redirect } from "wouter";
import { getAdminToken } from "@/lib/auth";
import { useAdminMe } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";

export function RequireAdmin({ children }: { children: ReactNode }) {
  const token = getAdminToken();

  if (!token) {
    return <Redirect to="/admin/login" />;
  }

  const { data: me, isLoading } = useAdminMe();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-background">
        <div className="flex flex-col items-center space-y-4">
          <Skeleton className="h-12 w-12 rounded-full" />
          <Skeleton className="h-4 w-48" />
        </div>
      </div>
    );
  }

  if (!me) {
    return <Redirect to="/admin/login" />;
  }

  return <>{children}</>;
}
