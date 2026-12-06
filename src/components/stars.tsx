import { cn } from "@/lib/format";
import { StarIcon } from "./icons";

export function Stars({
  rating,
  size = "md",
  showValue = false,
  className = "",
}: {
  rating: number;
  size?: "sm" | "md" | "lg";
  showValue?: boolean;
  className?: string;
}) {
  const iconSize =
    size === "sm" ? "size-3.5" : size === "lg" ? "size-5" : "size-4";

  return (
    <span
      className={cn("inline-flex items-center gap-1", className)}
      aria-label={`${rating} out of 5 stars`}
    >
      <span className="inline-flex items-center gap-0.5 text-amber-500">
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= Math.round(rating);
          return (
            <StarIcon
              key={star}
              aria-hidden="true"
              className={cn(iconSize, filled ? "fill-current" : "fill-none")}
              strokeWidth={filled ? 0 : 1.4}
            />
          );
        })}
      </span>
      {showValue ? (
        <span className="text-xs font-semibold text-ink/60">
          {rating.toFixed(1)}
        </span>
      ) : null}
    </span>
  );
}
