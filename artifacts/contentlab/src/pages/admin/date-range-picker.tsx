import { useMemo, useState } from "react";
import {
  startOfDay,
  addDays,
  startOfMonth,
  startOfYear,
  subDays,
  subMonths,
  subYears,
  format,
  isValid,
} from "date-fns";
import { CalendarIcon, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import type { DateRange as DayPickerRange } from "react-day-picker";

export type RangePreset =
  | "today"
  | "yesterday"
  | "last7"
  | "last14"
  | "lastMonth"
  | "thisMonth"
  | "yearToDate"
  | "lastYear"
  | "maximum"
  | "custom";

export interface SelectedRange {
  preset: RangePreset;
  // Inclusive start / exclusive end as absolute instants. Null = all-time.
  start: Date | null;
  end: Date | null;
  // For custom ranges, the raw days the user picked (for re-display).
  customFrom?: Date;
  customTo?: Date;
}

const PRESET_LABELS: Record<RangePreset, string> = {
  today: "Today",
  yesterday: "Yesterday",
  last7: "Last 7 days",
  last14: "Last 14 days",
  lastMonth: "Last month",
  thisMonth: "This month",
  yearToDate: "Year to date",
  lastYear: "Last year",
  maximum: "Maximum",
  custom: "Custom",
};

const PRESET_ORDER: RangePreset[] = [
  "today",
  "yesterday",
  "last7",
  "last14",
  "lastMonth",
  "thisMonth",
  "yearToDate",
  "lastYear",
  "maximum",
];

// Compute absolute [start, end) instants for a preset, using the admin's local
// timezone so "Today" matches the day they actually see.
export function computePresetRange(preset: RangePreset, now: Date = new Date()): SelectedRange {
  const todayStart = startOfDay(now);
  switch (preset) {
    case "today":
      return { preset, start: todayStart, end: now };
    case "yesterday":
      return { preset, start: startOfDay(subDays(now, 1)), end: todayStart };
    case "last7":
      return { preset, start: startOfDay(subDays(now, 6)), end: now };
    case "last14":
      return { preset, start: startOfDay(subDays(now, 13)), end: now };
    case "lastMonth": {
      const lastMonth = subMonths(now, 1);
      return { preset, start: startOfMonth(lastMonth), end: startOfMonth(now) };
    }
    case "thisMonth":
      return { preset, start: startOfMonth(now), end: now };
    case "yearToDate":
      return { preset, start: startOfYear(now), end: now };
    case "lastYear": {
      const lastYear = subYears(now, 1);
      return { preset, start: startOfYear(lastYear), end: startOfYear(now) };
    }
    case "maximum":
      return { preset, start: null, end: null };
    case "custom":
      return { preset, start: null, end: null };
  }
}

export function rangeLabel(range: SelectedRange): string {
  if (range.preset === "custom" && range.customFrom && range.customTo) {
    return `${format(range.customFrom, "MMM d, yyyy")} – ${format(range.customTo, "MMM d, yyyy")}`;
  }
  return PRESET_LABELS[range.preset];
}

export function DateRangePicker({
  value,
  onChange,
}: {
  value: SelectedRange;
  onChange: (range: SelectedRange) => void;
}) {
  const [open, setOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState<DayPickerRange | undefined>(
    value.customFrom && value.customTo
      ? { from: value.customFrom, to: value.customTo }
      : undefined,
  );

  const handlePreset = (preset: RangePreset) => {
    onChange(computePresetRange(preset));
    setOpen(false);
  };

  const applyCustom = () => {
    if (customDraft?.from && customDraft?.to && isValid(customDraft.from) && isValid(customDraft.to)) {
      onChange({
        preset: "custom",
        start: startOfDay(customDraft.from),
        // End is exclusive: next-day local midnight so the full last day is included.
        end: startOfDay(addDays(customDraft.to, 1)),
        customFrom: customDraft.from,
        customTo: customDraft.to,
      });
      setOpen(false);
    }
  };

  const customValid = useMemo(
    () => Boolean(customDraft?.from && customDraft?.to),
    [customDraft],
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="gap-2 hover-elevate"
          data-testid="button-date-range"
        >
          <CalendarIcon className="h-4 w-4 text-zinc-500" />
          <span className="font-medium">{rangeLabel(value)}</span>
          <ChevronDown className="h-4 w-4 text-zinc-400" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-auto p-0">
        <div className="flex flex-col sm:flex-row">
          <div className="flex flex-col gap-0.5 border-b sm:border-b-0 sm:border-r p-2 min-w-[150px]">
            {PRESET_ORDER.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handlePreset(preset)}
                data-testid={`preset-${preset}`}
                className={cn(
                  "text-left text-sm rounded-md px-3 py-1.5 hover-elevate",
                  value.preset === preset
                    ? "bg-zinc-900 text-white font-medium"
                    : "text-zinc-700",
                )}
              >
                {PRESET_LABELS[preset]}
              </button>
            ))}
          </div>
          <div className="p-3">
            <p className="text-xs font-medium text-zinc-500 mb-2 px-1">Custom range</p>
            <Calendar
              mode="range"
              numberOfMonths={1}
              selected={customDraft}
              onSelect={setCustomDraft}
              disabled={{ after: new Date() }}
              autoFocus
            />
            <div className="flex items-center justify-between gap-2 mt-2 px-1">
              <span className="text-xs text-zinc-500">
                {customDraft?.from && customDraft?.to
                  ? `${format(customDraft.from, "MMM d")} – ${format(customDraft.to, "MMM d")}`
                  : "Pick a start and end date"}
              </span>
              <Button
                size="sm"
                onClick={applyCustom}
                disabled={!customValid}
                data-testid="button-apply-custom"
                className="hover-elevate"
              >
                Apply
              </Button>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
