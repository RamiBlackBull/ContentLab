import { ArrowDown, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

export function DeltaBadge({
  current,
  previous,
  show,
  className,
}: {
  current: number;
  previous: number;
  show: boolean;
  className?: string;
}) {
  if (!show) return null;

  // No prior-period baseline: avoid a misleading percentage.
  if (previous === 0) {
    return (
      <span
        className={cn("inline-flex items-center gap-1 text-xs text-zinc-400", className)}
        data-testid="delta-neutral"
      >
        &ndash;
      </span>
    );
  }

  const pct = ((current - previous) / previous) * 100;
  const up = pct >= 0;
  const rounded = Math.abs(Math.round(pct * 10) / 10);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-medium tabular-nums",
        up ? "text-emerald-600" : "text-red-600",
        className,
      )}
      data-testid={up ? "delta-up" : "delta-down"}
    >
      {up ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
      {rounded}%
    </span>
  );
}
