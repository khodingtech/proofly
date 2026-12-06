import type { Outcome } from "@/lib/types";
import { OUTCOME_META, cn } from "@/lib/format";

export function OutcomePill({
  outcome,
  size = "md",
  className = "",
}: {
  outcome: Outcome;
  size?: "sm" | "md";
  className?: string;
}) {
  const meta = OUTCOME_META[outcome];

  return (
    <span
      className={cn(
        "pill",
        meta.className,
        size === "sm" && "px-2 py-0.5 text-[10px]",
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", meta.dot)} />
      {size === "sm" ? meta.short : meta.label}
    </span>
  );
}
