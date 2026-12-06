import type {
  EvidenceCategory,
  EvidenceStatus,
  RiskLevel,
  RiskSignal,
  RiskSignalType,
  VerificationSource,
} from "./types";

/**
 * Evidence and anti-manipulation helpers.
 *
 * These functions are deliberately conservative: a risk signal is an internal
 * indicator that opens an investigation. It is never proof, never a public
 * label, and never an automatic ban or score penalty.
 */

export const EVIDENCE_CATEGORY_META: Record<
  EvidenceCategory,
  { label: string; description: string; publicLabel: string }
> = {
  receipt: {
    label: "Receipt",
    description: "A shop or in-store receipt showing the purchase.",
    publicLabel: "Receipt checked",
  },
  order_confirmation: {
    label: "Order confirmation",
    description: "The order email or order number from the shop.",
    publicLabel: "Order confirmation checked",
  },
  delivery_confirmation: {
    label: "Delivery confirmation",
    description: "A delivery note, waybill or tracking confirmation.",
    publicLabel: "Delivery confirmation checked",
  },
  transaction_reference: {
    label: "Transaction reference",
    description: "A bank or payment reference. Never share full card details.",
    publicLabel: "Transaction reference checked",
  },
  product_photo: {
    label: "Product photo",
    description: "A photo of the product you received, in your own setting.",
    publicLabel: "Product photo checked",
  },
  service_document: {
    label: "Service document",
    description: "A booking, invoice or service record for a service review.",
    publicLabel: "Service document checked",
  },
  other: {
    label: "Other evidence",
    description: "Anything else that supports the experience. Explain it in the notes.",
    publicLabel: "Supporting evidence checked",
  },
};

export const EVIDENCE_STATUS_META: Record<
  EvidenceStatus,
  { label: string; className: string; description: string }
> = {
  submitted: {
    label: "Submitted",
    className: "bg-ink/5 text-ink/65 ring-ink/10",
    description: "Received and waiting to be picked up by a moderator.",
  },
  under_review: {
    label: "Under review",
    className: "bg-amber-50 text-amber-800 ring-amber-200",
    description: "A moderator is checking the evidence now.",
  },
  verified: {
    label: "Verified",
    className: "bg-mint text-forest ring-forest/20",
    description: "A moderator checked this item. It is not a guarantee of the whole review.",
  },
  rejected: {
    label: "Rejected",
    className: "bg-rose-50 text-rose-700 ring-rose-200",
    description: "The item could not be used. This is not, by itself, a dishonesty finding.",
  },
  needs_info: {
    label: "More information needed",
    className: "bg-violet-50 text-violet-700 ring-violet-200",
    description: "A moderator needs a clearer or safer version of this evidence.",
  },
};

export const VERIFICATION_SOURCE_META: Record<
  VerificationSource,
  { label: string; description: string }
> = {
  manual_moderator: {
    label: "Moderator check",
    description: "A named moderator reviewed the evidence against the review.",
  },
  provider_interface: {
    label: "Provider interface",
    description:
      "Reserved for an external verification provider. No provider is connected in this build.",
  },
  self_reported: {
    label: "Self-reported",
    description: "The reviewer supplied this without independent verification.",
  },
  system_check: {
    label: "Automated check",
    description:
      "A local consistency check. This is not independent verification of the purchase.",
  },
};

export const RISK_LEVEL_META: Record<
  RiskLevel,
  { label: string; className: string; description: string }
> = {
  low: {
    label: "Low",
    className: "bg-ink/5 text-ink/60 ring-ink/10",
    description: "Weak signal. Keep an eye on it; no action needed.",
  },
  medium: {
    label: "Medium",
    className: "bg-amber-50 text-amber-800 ring-amber-200",
    description: "A pattern worth investigating. Not proof of manipulation.",
  },
  high: {
    label: "High",
    className: "bg-orange-50 text-orange-800 ring-orange-200",
    description: "Several signals together. A moderator should investigate.",
  },
  critical: {
    label: "Critical",
    className: "bg-rose-50 text-rose-700 ring-rose-200",
    description:
      "A strong pattern. Investigate urgently; still not an automatic penalty.",
  },
};

export const RISK_SIGNAL_META: Record<
  RiskSignalType,
  { label: string; description: string }
> = {
  related_accounts: {
    label: "Related accounts",
    description:
      "Accounts that look connected by join date and shared review targets. Shared origin is a heuristic, not proof.",
  },
  coordinated_voting: {
    label: "Coordinated voting",
    description:
      "Several reactions landing on the same content in a short window, or the same voters appearing together repeatedly.",
  },
  unusual_frequency: {
    label: "Unusual frequency",
    description:
      "A burst of reviews or votes in a short period. Some people are simply fast; context matters.",
  },
  duplicate_content: {
    label: "Duplicate content",
    description:
      "Review text that closely matches another account's review. Templates and copied text are a signal.",
  },
  suspicious_interactions: {
    label: "Suspicious interactions",
    description:
      "Repeated reciprocal reactions between the same accounts. Reciprocal support is not automatically wrong.",
  },
  repeated_promotion: {
    label: "Repeated promotion",
    description:
      "The same link, shop or code appearing across several reviews. Regular shoppers can also do this.",
  },
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function maskReference(value: string) {
  const clean = value.trim();
  if (!clean) return "No reference supplied";
  if (clean.length <= 4) return "••••";
  if (clean.length <= 8) return `${clean.slice(0, 2)}••••${clean.slice(-1)}`;
  return `${clean.slice(0, 4)}••••${clean.slice(-3)}`;
}

export function deriveRiskLevel(totalWeight: number): RiskLevel {
  if (totalWeight >= 75) return "critical";
  if (totalWeight >= 50) return "high";
  if (totalWeight >= 25) return "medium";
  return "low";
}

function normalise(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function trigrams(text: string) {
  const clean = normalise(text);
  const padded = `  ${clean}  `;
  const set = new Set<string>();
  for (let index = 0; index < padded.length - 2; index += 1) {
    set.add(padded.slice(index, index + 3));
  }
  return set;
}

export function textSimilarity(a: string, b: string) {
  const left = trigrams(a);
  const right = trigrams(b);
  if (left.size === 0 || right.size === 0) return 0;
  let intersection = 0;
  for (const value of left) {
    if (right.has(value)) intersection += 1;
  }
  return (2 * intersection) / (left.size + right.size);
}

export interface DetectionProfile {
  id: string;
  displayName: string;
  handle: string;
  joinedAt: string;
  bio?: string;
  avatarUrl?: string | null;
}

export interface DetectionReview {
  id: string;
  userId: string;
  productId: string;
  productUrl: string | null;
  title: string;
  body: string;
  status: string;
  createdAt: string;
}

export interface DetectionReaction {
  id: string;
  reviewId: string;
  userId: string;
  type: "helpful" | "suspicious";
  createdAt?: string;
}

export interface DetectionCode {
  id: string;
  ownerId: string | null;
  shopId: string;
  productId: string | null;
  code: string;
  createdAt: string;
}

export interface DetectedSubject {
  subjectId: string;
  riskLevel: RiskLevel;
  summary: string;
  signals: RiskSignal[];
}

export interface DetectionInput {
  profiles: DetectionProfile[];
  reviews: DetectionReview[];
  reactions: DetectionReaction[];
  codes?: DetectionCode[];
  now?: Date;
}

function signal(
  type: RiskSignalType,
  detail: string,
  weight: number,
  evidenceRefs: string[],
  createdAt: string,
): RiskSignal {
  const meta = RISK_SIGNAL_META[type];
  return {
    id: `${type}-${evidenceRefs.slice(0, 2).join("-") || createdAt}`,
    type,
    label: meta.label,
    detail,
    weight,
    evidenceRefs,
    createdAt,
  };
}

/**
 * Heuristic detector. Every returned subject should open (or refresh) an
 * internal investigation. Nothing here changes a public score or removes
 * content automatically.
 */
export function detectRiskSignals(input: DetectionInput): DetectedSubject[] {
  const profiles = new Map(input.profiles.map((profile) => [profile.id, profile]));
  const reviews = input.reviews.filter((review) => review.status !== "removed");
  const reviewsByUser = new Map<string, DetectionReview[]>();
  for (const review of reviews) {
    if (!reviewsByUser.has(review.userId)) reviewsByUser.set(review.userId, []);
    reviewsByUser.get(review.userId)!.push(review);
  }

  const signalsByUser = new Map<string, RiskSignal[]>();
  const add = (userId: string, riskSignal: RiskSignal) => {
    if (!profiles.has(userId)) return;
    if (!signalsByUser.has(userId)) signalsByUser.set(userId, []);
    const list = signalsByUser.get(userId)!;
    if (!list.some((existing) => existing.id === riskSignal.id)) {
      list.push(riskSignal);
    }
  };

  // 1. Unusual review frequency: 4+ reviews in any rolling 24-hour window.
  for (const [userId, userReviews] of reviewsByUser) {
    const sorted = [...userReviews].sort(
      (a, b) => +new Date(a.createdAt) - +new Date(b.createdAt),
    );
    for (let start = 0; start < sorted.length; start += 1) {
      const windowEnd = +new Date(sorted[start].createdAt) + DAY_MS;
      const burst = sorted.filter((review) => {
        const time = +new Date(review.createdAt);
        return time >= +new Date(sorted[start].createdAt) && time <= windowEnd;
      });
      if (burst.length >= 4) {
        add(
          userId,
          signal(
            "unusual_frequency",
            `${burst.length} reviews were posted within 24 hours.`,
            30,
            burst.map((review) => review.id),
            burst[0].createdAt,
          ),
        );
        break;
      }
    }
  }

  // 2. Duplicate or near-duplicate review text across different accounts.
  const published = reviews.filter((review) => review.body.trim().length >= 80);
  for (let i = 0; i < published.length; i += 1) {
    for (let j = i + 1; j < published.length; j += 1) {
      const left = published[i];
      const right = published[j];
      if (left.userId === right.userId) continue;
      const similarity = textSimilarity(left.body, right.body);
      if (similarity >= 0.72) {
        const detail = `Review text is ${Math.round(similarity * 100)}% similar to another account's review.`;
        add(
          left.userId,
          signal("duplicate_content", detail, 30, [left.id, right.id], left.createdAt),
        );
        add(
          right.userId,
          signal("duplicate_content", detail, 30, [right.id, left.id], right.createdAt),
        );
      }
    }
  }

  // 3. Coordinated voting: 3+ reactions on one review inside an hour.
  const reactionsByReview = new Map<string, DetectionReaction[]>();
  for (const reaction of input.reactions) {
    if (!reaction.createdAt) continue;
    if (!reactionsByReview.has(reaction.reviewId)) {
      reactionsByReview.set(reaction.reviewId, []);
    }
    reactionsByReview.get(reaction.reviewId)!.push(reaction);
  }
  for (const [, reactionList] of reactionsByReview) {
    const sorted = [...reactionList].sort(
      (a, b) => +new Date(a.createdAt!) - +new Date(b.createdAt!),
    );
    for (let start = 0; start < sorted.length; start += 1) {
      const startTime = +new Date(sorted[start].createdAt!);
      const cluster = sorted.filter((reaction) => {
        const time = +new Date(reaction.createdAt!);
        return time >= startTime && time <= startTime + 60 * 60 * 1000;
      });
      if (cluster.length >= 3) {
        const review = reviews.find((item) => item.id === sorted[start].reviewId);
        if (!review) continue;
        for (const reaction of cluster) {
          add(
            reaction.userId,
            signal(
              "coordinated_voting",
              `${cluster.length} reactions landed on one review within an hour.`,
              20,
              [review.id],
              reaction.createdAt!,
            ),
          );
        }
        break;
      }
    }
  }

  // 4. Related accounts: joined within 3 days and reviewed the same product.
  for (let i = 0; i < input.profiles.length; i += 1) {
    for (let j = i + 1; j < input.profiles.length; j += 1) {
      const left = input.profiles[i];
      const right = input.profiles[j];
      const joinGap =
        Math.abs(+new Date(left.joinedAt) - +new Date(right.joinedAt)) / DAY_MS;
      if (joinGap > 3) continue;
      const leftProducts = new Set(
        (reviewsByUser.get(left.id) ?? []).map((review) => review.productId),
      );
      const shared = (reviewsByUser.get(right.id) ?? []).filter((review) =>
        leftProducts.has(review.productId),
      );
      if (shared.length > 0) {
        const detail = `Joined within ${Math.max(1, Math.round(joinGap))} day(s) and reviewed the same product.`;
        add(left.id, signal("related_accounts", detail, 25, shared.map((review) => review.id), left.joinedAt));
        add(right.id, signal("related_accounts", detail, 25, shared.map((review) => review.id), right.joinedAt));
      }
    }
  }

  // 5. Suspicious reciprocal interactions.
  const reactionTargets = new Map<string, Set<string>>();
  for (const reaction of input.reactions) {
    const review = reviews.find((item) => item.id === reaction.reviewId);
    if (!review) continue;
    const key = reaction.userId;
    if (!reactionTargets.has(key)) reactionTargets.set(key, new Set());
    reactionTargets.get(key)!.add(review.userId);
  }
  for (const [actor, targets] of reactionTargets) {
    for (const target of targets) {
      if (actor === target) continue;
      const reverse = reactionTargets.get(target);
      if (reverse?.has(actor)) {
        const count =
          input.reactions.filter((reaction) => {
            const review = reviews.find((item) => item.id === reaction.reviewId);
            return reaction.userId === actor && review?.userId === target;
          }).length +
          input.reactions.filter((reaction) => {
            const review = reviews.find((item) => item.id === reaction.reviewId);
            return reaction.userId === target && review?.userId === actor;
          }).length;
        if (count >= 4) {
          add(
            actor,
            signal(
              "suspicious_interactions",
              `Repeated reciprocal reactions with another account (${count} interactions).`,
              20,
              [`pair:${[actor, target].sort().join(":")}`],
              new Date(0).toISOString(),
            ),
          );
        }
      }
    }
  }

  // 6. Repeated promotion: the same link domain in 3+ reviews, or a repeated code.
  for (const [userId, userReviews] of reviewsByUser) {
    const domains = new Map<string, DetectionReview[]>();
    for (const review of userReviews) {
      if (!review.productUrl) continue;
      try {
        const domain = new URL(review.productUrl).hostname.replace(/^www\./, "");
        if (!domains.has(domain)) domains.set(domain, []);
        domains.get(domain)!.push(review);
      } catch {
        // Ignore malformed URLs; the review form validates them.
      }
    }
    for (const [domain, linked] of domains) {
      if (linked.length >= 3) {
        add(
          userId,
          signal(
            "repeated_promotion",
            `The same shop link (${domain}) appears in ${linked.length} reviews.`,
            15,
            linked.map((review) => review.id),
            linked[0].createdAt,
          ),
        );
      }
    }
  }

  if (input.codes) {
    const codesByOwner = new Map<string, DetectionCode[]>();
    for (const code of input.codes) {
      if (!code.ownerId) continue;
      if (!codesByOwner.has(code.ownerId)) codesByOwner.set(code.ownerId, []);
      codesByOwner.get(code.ownerId)!.push(code);
    }
    for (const [ownerId, ownerCodes] of codesByOwner) {
      const byText = new Map<string, DetectionCode[]>();
      for (const code of ownerCodes) {
        const key = code.code.trim().toLowerCase();
        if (!byText.has(key)) byText.set(key, []);
        byText.get(key)!.push(code);
      }
      for (const [text, repeated] of byText) {
        if (repeated.length >= 3) {
          add(
            ownerId,
            signal(
              "repeated_promotion",
              `The code "${text.toUpperCase()}" was posted ${repeated.length} times.`,
              15,
              repeated.map((code) => code.id),
              repeated[0].createdAt,
            ),
          );
        }
      }
    }
  }

  const results: DetectedSubject[] = [];
  for (const [subjectId, signals] of signalsByUser) {
    const total = Math.min(
      100,
      signals.reduce((sum, item) => sum + item.weight, 0),
    );
    const riskLevel = deriveRiskLevel(total);
    const summary =
      signals.length === 1
        ? `${signals[0].label}: ${signals[0].detail}`
        : `${signals.length} signals detected. Highest-weight: ${signals
            .slice()
            .sort((a, b) => b.weight - a.weight)[0]
            .label.toLowerCase()}.`;
    results.push({
      subjectId,
      riskLevel,
      summary,
      signals: signals.sort((a, b) => b.weight - a.weight),
    });
  }

  return results.sort((a, b) => {
    const order: Record<RiskLevel, number> = {
      critical: 4,
      high: 3,
      medium: 2,
      low: 1,
    };
    return order[b.riskLevel] - order[a.riskLevel];
  });
}

export function evidenceProgress(items: Array<{ status: EvidenceStatus }>) {
  const total = items.length;
  const verified = items.filter((item) => item.status === "verified").length;
  const pending = items.filter(
    (item) => item.status === "submitted" || item.status === "under_review",
  ).length;
  return {
    total,
    verified,
    pending,
    percent: total === 0 ? 0 : Math.round((verified / total) * 100),
  };
}

export function isRiskLevel(value: string): value is RiskLevel {
  return ["low", "medium", "high", "critical"].includes(value);
}
