import Link from "next/link";
import { cn } from "@/lib/format";

/**
 * Official Proofly brand assets from Proofly_Logo_Kit/.
 * The vector wordmark is used in the header, footer, auth and dashboard.
 * The icon-only mark is used where the wordmark would be too small.
 */
export function Logo({
  className = "",
  showWordmark = true,
  tone = "dark",
  size = "md",
}: {
  className?: string;
  showWordmark?: boolean;
  tone?: "dark" | "light";
  size?: "sm" | "md" | "lg";
}) {
  const wordmark = tone === "light" ? "/brand/proofly-logo-on-dark.svg" : "/brand/proofly-logo.svg";
  const mark = tone === "light" ? "/brand/proofly-icon-white.svg" : "/brand/proofly-icon.svg";
  const heights = { sm: "h-6", md: "h-8", lg: "h-10" } as const;
  // Intrinsic sizes (the wordmark is 1713 × 607.48) stop layout shift while loading.
  const wordmarkSizes = {
    sm: { width: 68, height: 24 },
    md: { width: 90, height: 32 },
    lg: { width: 113, height: 40 },
  } as const;
  const markSizes = { sm: 28, md: 36, lg: 48 } as const;
  const dimensions = showWordmark
    ? wordmarkSizes[size]
    : { width: markSizes[size], height: markSizes[size] };

  return (
    <span className={cn("inline-flex items-center", className)}>
      {/* Official asset: no recolouring, distortion or generated replacement. */}
      <img
        src={showWordmark ? wordmark : mark}
        alt="Proofly"
        width={dimensions.width}
        height={dimensions.height}
        className={cn(
          "w-auto",
          showWordmark ? heights[size] : size === "lg" ? "size-12" : size === "sm" ? "size-7" : "size-9",
        )}
      />
    </span>
  );
}

export function LogoLink({ tone = "dark" }: { tone?: "dark" | "light" }) {
  return (
    <Link href="/" aria-label="Proofly home" className="shrink-0">
      <Logo tone={tone} />
    </Link>
  );
}
