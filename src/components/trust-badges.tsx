import {
  EVIDENCE_CATEGORY_META,
  EVIDENCE_STATUS_META,
  RISK_LEVEL_META,
} from "@/lib/integrity";
import type {
  EvidenceCategory,
  EvidenceStatus,
  RiskLevel,
  TrustStatus,
} from "@/lib/types";
import { cn } from "@/lib/format";

export function RiskBadge({
  level,
  size = "md",
}: {
  level: RiskLevel;
  size?: "sm" | "md";
}) {
  const meta = RISK_LEVEL_META[level];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full font-semibold ring-1",
        size === "sm" ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-[11px]",
        meta.className,
      )}
      title={meta.description}
    >
      <span className="size-1.5 rounded-full bg-current opacity-70" />
      {meta.label} risk
    </span>
  );
}

export function EvidenceStatusBadge({
  status,
  size = "md",
}: {
  status: EvidenceStatus;
  size?: "sm" | "md";
}) {
  const meta = EVIDENCE_STATUS_META[status];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-semibold ring-1",
        size === "sm" ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-[11px]",
        meta.className,
      )}
      title={meta.description}
    >
      {meta.label}
    </span>
  );
}

export function TrustStatusBadge({ status }: { status: TrustStatus }) {
  const meta = {
    provisional: {
      label: "Provisional",
      className: "bg-amber-50 text-amber-800 ring-amber-200",
      description:
        "Not enough activity yet. Missing data is never treated as dishonesty.",
    },
    established: {
      label: "Established",
      className: "bg-mint text-forest ring-forest/20",
      description: "Enough activity to calculate a stable score.",
    },
    insufficient_data: {
      label: "Insufficient data",
      className: "bg-ink/5 text-ink/60 ring-ink/10",
      description:
        "No activity yet. The score is a neutral placeholder until there is something to assess.",
    },
  }[status];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1",
        meta.className,
      )}
      title={meta.description}
    >
      {meta.label}
    </span>
  );
}

export function EvidenceCategoryLabel({
  category,
}: {
  category: EvidenceCategory;
}) {
  return <span>{EVIDENCE_CATEGORY_META[category].label}</span>;
}
