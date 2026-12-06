import type { Tier } from "@/lib/types";
import { TIER_COPY } from "@/lib/trust";
import { cn } from "@/lib/format";
import { ShieldIcon } from "./icons";

export function TrustBadge({
  tier,
  size = "md",
  showIcon = true,
  className = "",
}: {
  tier: Tier;
  size?: "sm" | "md";
  showIcon?: boolean;
  className?: string;
}) {
  const meta = TIER_COPY[tier];

  return (
    <span
      title={meta.description}
      className={cn(
        "pill",
        meta.className,
        size === "sm" && "px-2 py-0.5 text-[10px]",
        className,
      )}
    >
      {showIcon && (tier === "trusted" || tier === "verified") ? (
        <ShieldIcon className={size === "sm" ? "size-3" : "size-3.5"} />
      ) : null}
      {meta.label}
    </span>
  );
}
