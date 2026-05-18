import { useId } from "react";
import { Input, Label } from "@heroui/react";

export function FloatingField({
  label,
  value,
  onChange,
  type = "text",
  autoComplete,
  minLength,
  testId,
  trailing,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  autoComplete?: string;
  minLength?: number;
  testId?: string;
  trailing?: React.ReactNode;
}) {
  const id = useId();
  const filled = value.length > 0;
  return (
    <div className="relative w-full">
      <Input
        id={id}
        type={type}
        autoComplete={autoComplete}
        required
        minLength={minLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        data-testid={testId}
        placeholder=" "
        className={`peer block w-full h-14 rounded-lg pt-5 pb-1.5 px-3.5 ${
          trailing ? "pr-11" : ""
        } text-[15px]`}
      />
      <Label
        htmlFor={id}
        className={`pointer-events-none absolute left-3.5 transition-all ${
          filled
            ? "top-1.5 text-[11px]"
            : "top-1/2 -translate-y-1/2 text-[15px]"
        } peer-focus:top-1.5 peer-focus:-translate-y-0 peer-focus:text-[11px]`}
        style={{ color: "var(--muted)" }}
      >
        {label}
      </Label>
      {trailing && (
        <div className="absolute right-2 top-1/2 -translate-y-1/2">
          {trailing}
        </div>
      )}
    </div>
  );
}
