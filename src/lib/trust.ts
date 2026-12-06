import type {
  DimensionStatus,
  EvidenceRecord,
  Investigation,
  Profile,
  Reaction,
  Review,
  ScoreAdjustmentRecord,
  Tier,
  TrustAdjustment,
  TrustBreakdown,
  TrustDimension,
  TrustDimensionKey,
  TrustRequirement,
  TrustStatus,
} from "./types";

/**
 * Proofly Trust Intelligence Engine (v2).
 *
 * The score is 0–100 and combines five configurable dimensions:
 *
 *   Identity Integrity   20%  account age, human check, profile completeness
 *   Evidence Strength    25%  evidence coverage, verification quality, variety
 *   Review Reliability   20%  depth, rating spread, healthy cadence
 *   Community Integrity  20%  helpful signal, voter breadth, reciprocity health
 *   Platform Compliance  15%  disclosure, evidence acceptance, clean record
 *
 * Rules that keep the score honest:
 *   - Missing data never means dishonesty. Low-confidence accounts are marked
 *     provisional and their raw score is pulled toward the neutral midpoint.
 *   - Risk indicators from the anti-manipulation engine do NOT lower the score.
 *     Only confirmed violations and verified moderator adjustments do.
 *   - Manual adjustments are capped at ±10 and always carry a reason + audit row.
 *
 * The SQL mirror lives in supabase/migrations/0005_trust_intelligence.sql.
 */

export const TRUST_WEIGHTS: Record<TrustDimensionKey, number> = {
  identity: 0.2,
  evidence: 0.25,
  reliability: 0.2,
  community: 0.2,
  compliance: 0.15,
};

export const TRUST_DIMENSION_META: Record<
  TrustDimensionKey,
  { label: string; shortLabel: string; description: string }
> = {
  identity: {
    label: "Identity Integrity",
    shortLabel: "Identity",
    description:
      "How established and verifiable the account is. A new account is not a dishonest account.",
  },
  evidence: {
    label: "Evidence Strength",
    shortLabel: "Evidence",
    description:
      "How much of your review history carries checkable evidence, and how much of it a moderator has verified.",
  },
  reliability: {
    label: "Review Reliability",
    shortLabel: "Reliability",
    description:
      "Whether reviews are detailed, varied and written over a believable timeline rather than in one burst.",
  },
  community: {
    label: "Community Integrity",
    shortLabel: "Community",
    description:
      "How the community responds to your reviews. Helpful votes help; suspicious votes are a signal, never proof.",
  },
  compliance: {
    label: "Platform Compliance",
    shortLabel: "Compliance",
    description:
      "Disclosure of links and free products, evidence acceptance, and confirmed policy violations.",
  },
};

export const TIER_ORDER: Tier[] = [
  "new",
  "contributor",
  "trusted",
  "verified",
  "exceptional",
];

const DAY_MS = 24 * 60 * 60 * 1000;

const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));

function daysBetween(a: Date, b: Date) {
  return Math.max(0, (a.getTime() - b.getTime()) / DAY_MS);
}

export function tierRank(tier: Tier): number {
  return TIER_ORDER.indexOf(tier);
}

interface TierInput {
  score: number;
  reviewCount: number;
  accountAgeDays: number;
  humanApproved?: boolean;
  verifiedEvidenceCount?: number;
  violations?: number;
}

export function tierRequirements(input: {
  reviewCount: number;
  accountAgeDays: number;
  humanApproved?: boolean;
  verifiedEvidenceCount?: number;
  violations?: number;
}): Record<Tier, TrustRequirement[]> {
  const reviewCount = input.reviewCount;
  const age = input.accountAgeDays;
  const verified = input.verifiedEvidenceCount ?? 0;
  const violations = input.violations ?? 0;
  const human = Boolean(input.humanApproved);

  const req = (
    label: string,
    met: boolean,
    detail: string,
  ): TrustRequirement => ({ label, met, detail });

  return {
    new: [req("Create an account", true, "Every account starts here.")],
    contributor: [
      req("Approved reviews", reviewCount >= 3, `${reviewCount} of 3`),
      req("Account age", age >= 7, `${Math.round(age)} of 7 days`),
      req("Trust score", reviewCount > 0, "A score is calculated from activity."),
    ],
    trusted: [
      req("Approved reviews", reviewCount >= 6, `${reviewCount} of 6`),
      req("Account age", age >= 30, `${Math.round(age)} of 30 days`),
      req("Verified evidence", verified >= 1, `${verified} of 1 item`),
    ],
    verified: [
      req("Approved reviews", reviewCount >= 10, `${reviewCount} of 10`),
      req("Account age", age >= 60, `${Math.round(age)} of 60 days`),
      req("Verified evidence", verified >= 3, `${verified} of 3 items`),
      req("Human check", human, human ? "Complete" : "Not yet reviewed"),
    ],
    exceptional: [
      req("Approved reviews", reviewCount >= 20, `${reviewCount} of 20`),
      req("Account age", age >= 180, `${Math.round(age)} of 180 days`),
      req("Verified evidence", verified >= 8, `${verified} of 8 items`),
      req("Clean record", violations === 0, `${violations} confirmed violations`),
      req("Human check", human, human ? "Complete" : "Not yet reviewed"),
    ],
  };
}

export function deriveTier(
  score: number,
  reviewCount: number,
  accountAgeDays: number,
  humanApproved = false,
  verifiedEvidenceCount = 0,
  violations = 0,
): Tier {
  if (
    score >= 90 &&
    reviewCount >= 20 &&
    accountAgeDays >= 180 &&
    verifiedEvidenceCount >= 8 &&
    violations === 0 &&
    humanApproved
  ) {
    return "exceptional";
  }
  if (
    score >= 75 &&
    reviewCount >= 10 &&
    accountAgeDays >= 60 &&
    verifiedEvidenceCount >= 3 &&
    humanApproved
  ) {
    return "verified";
  }
  if (
    score >= 55 &&
    reviewCount >= 6 &&
    accountAgeDays >= 30 &&
    verifiedEvidenceCount >= 1
  ) {
    return "trusted";
  }
  if (score >= 30 && reviewCount >= 3 && accountAgeDays >= 7) {
    return "contributor";
  }
  return "new";
}

function dimensionStatus(score: number, dataPoints: number): DimensionStatus {
  if (dataPoints === 0) return "insufficient";
  if (score >= 75) return "strong";
  if (score >= 50) return "fair";
  return "limited";
}

function makeDimension(args: {
  key: TrustDimensionKey;
  score: number;
  explanation: string;
  signals: string[];
  dataPoints: number;
}): TrustDimension {
  const meta = TRUST_DIMENSION_META[args.key];
  const score = Math.round(clamp(args.score, 0, 100));
  return {
    key: args.key,
    label: meta.label,
    shortLabel: meta.shortLabel,
    weight: TRUST_WEIGHTS[args.key],
    score,
    explanation: args.explanation,
    signals: args.signals,
    status: dimensionStatus(score, args.dataPoints),
    dataPoints: args.dataPoints,
  };
}

type TrustProfile = Pick<
  Profile,
  "joinedAt" | "humanApproved" | "handle"
> & {
  bio?: string;
  avatarUrl?: string | null;
};

type TrustReview = Pick<
  Review,
  | "id"
  | "rating"
  | "media"
  | "durationUsed"
  | "productUrl"
  | "disclosure"
  | "status"
  | "body"
  | "title"
  | "createdAt"
  | "pricePaid"
  | "deliveryDays"
  | "deliveryCondition"
>;

type TrustEvidence = Pick<
  EvidenceRecord,
  "status" | "category" | "reviewId" | "createdAt"
>;

type TrustInvestigation = Pick<
  Investigation,
  "status" | "outcome" | "riskLevel"
>;

type TrustAdjustmentRecord = Pick<
  ScoreAdjustmentRecord,
  "id" | "points" | "reason" | "createdAt"
>;

export interface ComputeTrustArgs {
  profile: TrustProfile;
  reviews: TrustReview[];
  reactions: Pick<Reaction, "type" | "userId" | "createdAt">[];
  evidence?: TrustEvidence[];
  investigations?: TrustInvestigation[];
  manualAdjustments?: TrustAdjustmentRecord[];
  violations?: number;
  now?: Date;
}

export function computeTrust(args: ComputeTrustArgs): TrustBreakdown {
  const now = args.now ?? new Date();
  const reviews = args.reviews.filter((review) => review.status !== "removed");
  const reviewCount = reviews.length;
  const reviewIds = new Set(reviews.map((review) => review.id));
  const evidence = (args.evidence ?? []).filter((item) =>
    reviewIds.has(item.reviewId),
  );
  const reactions = args.reactions;
  const helpful = reactions.filter((reaction) => reaction.type === "helpful").length;
  const suspicious = reactions.filter(
    (reaction) => reaction.type === "suspicious",
  ).length;
  const violations = Math.max(0, args.violations ?? 0);

  const accountAgeDays = Math.max(
    0,
    daysBetween(now, new Date(args.profile.joinedAt)),
  );

  const profileFields = [
    Boolean(args.profile.handle?.trim()),
    Boolean(args.profile.bio && args.profile.bio.trim().length >= 20),
    Boolean(args.profile.avatarUrl),
  ];
  const profileCompleteness =
    profileFields.filter(Boolean).length / profileFields.length;

  // --- Identity Integrity --------------------------------------------------
  const ageSignal = clamp(accountAgeDays / 90);
  const humanSignal = args.profile.humanApproved ? 1 : 0.35;
  const identityScore =
    100 * (0.45 * ageSignal + 0.35 * humanSignal + 0.2 * profileCompleteness);

  const identitySignals: string[] = [
    `Account age: ${Math.round(accountAgeDays)} day${Math.round(accountAgeDays) === 1 ? "" : "s"}`,
    args.profile.humanApproved
      ? "Human identity check completed"
      : "Human identity check not completed yet",
    profileCompleteness === 1
      ? "Profile is complete"
      : "Profile is partially complete",
  ];

  // --- Evidence Strength ---------------------------------------------------
  const selfReportedReviews = reviews.filter(
    (review) =>
      review.media.length > 0 || Boolean(review.durationUsed?.trim()),
  ).length;
  const reviewsWithEvidence = new Set(
    evidence.map((item) => item.reviewId),
  ).size;
  const evidenceCoverage =
    reviewCount === 0
      ? 0
      : Math.max(reviewsWithEvidence, selfReportedReviews) / reviewCount;

  const verifiedEvidenceCount = evidence.filter(
    (item) => item.status === "verified",
  ).length;
  const pendingEvidenceCount = evidence.filter(
    (item) => item.status === "submitted" || item.status === "under_review",
  ).length;
  const rejectedEvidenceCount = evidence.filter(
    (item) => item.status === "rejected",
  ).length;

  const evidenceQuality =
    evidence.length === 0
      ? selfReportedReviews > 0
        ? 0.35
        : 0
      : evidence.reduce((sum, item) => {
          switch (item.status) {
            case "verified":
              return sum + 1;
            case "under_review":
              return sum + 0.5;
            case "submitted":
              return sum + 0.35;
            case "needs_info":
              return sum + 0.3;
            case "rejected":
              return sum + 0;
          }
        }, 0) / evidence.length;

  const categories = new Set(evidence.map((item) => item.category));
  const categoryVariety = clamp(categories.size / 4);
  const evidenceScore =
    100 *
    (0.45 * evidenceCoverage +
      0.35 * evidenceQuality +
      0.2 * categoryVariety);

  const evidenceSignals: string[] = [
    `${reviewsWithEvidence} of ${reviewCount} review${reviewCount === 1 ? "" : "s"} carry submitted evidence`,
    `${verifiedEvidenceCount} verified · ${pendingEvidenceCount} awaiting review${
      rejectedEvidenceCount > 0 ? ` · ${rejectedEvidenceCount} rejected` : ""
    }`,
    categories.size > 0
      ? `${categories.size} evidence categor${categories.size === 1 ? "y" : "ies"} used`
      : "No evidence categories used yet",
  ];

  // --- Review Reliability --------------------------------------------------
  const averageDepth =
    reviewCount === 0
      ? 0
      : reviews.reduce((sum, review) => {
          const length = clamp(review.body.trim().length / 600);
          const structured = [
            review.durationUsed,
            review.pricePaid,
            review.deliveryDays,
            review.deliveryCondition,
            review.productUrl,
          ].filter((value) => value !== null && value !== undefined && value !== "")
            .length;
          return sum + length * 0.6 + clamp(structured / 5) * 0.4;
        }, 0) / reviewCount;

  const distinctRatings = new Set(reviews.map((review) => review.rating)).size;
  let consistency = 0.5;
  if (reviewCount >= 3) {
    consistency =
      distinctRatings <= 1
        ? 0.25
        : distinctRatings === 2
          ? 0.6
          : distinctRatings === 3
            ? 0.8
            : 1;
  } else if (reviewCount > 0) {
    consistency = distinctRatings >= 2 ? 0.6 : 0.4;
  }

  let cadence = 0.5;
  if (reviewCount >= 2) {
    const dates = reviews
      .map((review) => new Date(review.createdAt).getTime())
      .sort((a, b) => a - b);
    const spanDays = (dates[dates.length - 1] - dates[0]) / DAY_MS;
    const averageGap = spanDays / Math.max(reviewCount - 1, 1);
    cadence = clamp(averageGap / 7);
  }
  const reliabilityScore =
    100 * (0.45 * averageDepth + 0.35 * consistency + 0.2 * cadence);

  const reliabilitySignals: string[] = [
    `Average review depth: ${Math.round(averageDepth * 100)}%`,
    `${distinctRatings} distinct rating${distinctRatings === 1 ? "" : "s"} across ${reviewCount} review${reviewCount === 1 ? "" : "s"}`,
    cadence >= 0.5
      ? "Reviews are spread over a believable timeline"
      : "Reviews were posted close together — context matters",
  ];

  // --- Community Integrity -------------------------------------------------
  const uniqueVoters = new Set(reactions.map((reaction) => reaction.userId)).size;
  const helpfulShare = (helpful + 5) / (helpful + suspicious + 10);
  const voterBreadth = clamp(uniqueVoters / 10);

  // Reciprocal-pair analysis lives in the anti-manipulation engine. Confirmed
  // findings only reach this dimension through a moderator outcome, never as an
  // automatic penalty.
  const reciprocalShare = 0;
  const communityScore =
    100 * (0.65 * helpfulShare + 0.2 * voterBreadth + 0.15 * (1 - reciprocalShare));

  const communitySignals: string[] = [
    `${helpful} helpful · ${suspicious} suspicious reaction${suspicious === 1 ? "" : "s"}`,
    `${uniqueVoters} distinct community member${uniqueVoters === 1 ? "" : "s"} engaged`,
    suspicious > 0
      ? "Suspicious reactions are treated as a signal, not proof of wrongdoing"
      : "No suspicious reactions recorded",
  ];

  // --- Platform Compliance -------------------------------------------------
  const linkReviews = reviews.filter((review) => Boolean(review.productUrl));
  const disclosure =
    linkReviews.length === 0
      ? 1
      : linkReviews.filter((review) => review.disclosure).length /
        linkReviews.length;

  const evidenceAcceptance =
    evidence.length === 0
      ? 0.75
      : evidence.filter((item) => item.status !== "rejected").length /
        evidence.length;

  const cleanRecord = clamp(1 - violations * 0.25);
  const complianceScore =
    100 * (0.5 * disclosure + 0.3 * evidenceAcceptance + 0.2 * cleanRecord);

  const complianceSignals: string[] = [
    linkReviews.length === 0
      ? "No affiliate/product links to disclose"
      : `${Math.round(disclosure * 100)}% of linked reviews disclose the relationship`,
    evidence.length === 0
      ? "No evidence decisions recorded"
      : `${Math.round(evidenceAcceptance * 100)}% of evidence items were not rejected`,
    violations === 0
      ? "No confirmed policy violations"
      : `${violations} confirmed policy violation${violations === 1 ? "" : "s"}`,
  ];

  // --- Confidence and overall ---------------------------------------------
  const dataConfidence =
    0.35 * clamp(reviewCount / 8) +
    0.25 * clamp(evidence.length / 4) +
    0.15 * clamp((helpful + suspicious) / 15) +
    0.15 * clamp(accountAgeDays / 60) +
    0.1 * profileCompleteness;
  const confidence = Math.round(clamp(dataConfidence, 0, 1) * 100);

  const status: TrustStatus =
    reviewCount === 0 && evidence.length === 0 && reactions.length === 0
      ? "insufficient_data"
      : confidence < 45 || reviewCount < 3
        ? "provisional"
        : "established";

  const dimensions: TrustDimension[] = [
    makeDimension({
      key: "identity",
      score: identityScore,
      explanation:
        "Based on account age, whether a human check is complete, and profile completeness.",
      signals: identitySignals,
      dataPoints: accountAgeDays > 0 ? 3 : 0,
    }),
    makeDimension({
      key: "evidence",
      score: evidenceScore,
      explanation:
        "Self-reported photos and durations count for a little. Moderator-verified evidence counts for more.",
      signals: evidenceSignals,
      dataPoints: reviewCount + evidence.length,
    }),
    makeDimension({
      key: "reliability",
      score: reliabilityScore,
      explanation:
        "Looks at detail, the spread of ratings, and whether reviews were written over a believable timeline.",
      signals: reliabilitySignals,
      dataPoints: reviewCount,
    }),
    makeDimension({
      key: "community",
      score: communityScore,
      explanation:
        "Helpful reactions raise this dimension. Suspicious reactions lower it slightly, but never act as proof on their own.",
      signals: communitySignals,
      dataPoints: helpful + suspicious,
    }),
    makeDimension({
      key: "compliance",
      score: complianceScore,
      explanation:
        "Disclosure, evidence acceptance and confirmed violations. Open investigations do not lower this score.",
      signals: complianceSignals,
      dataPoints: reviewCount + evidence.length,
    }),
  ];

  const rawScore = dimensions.reduce(
    (sum, dimension) => sum + dimension.score * dimension.weight,
    0,
  );

  const manualAdjustment = Math.max(
    -10,
    Math.min(
      10,
      (args.manualAdjustments ?? []).reduce(
        (sum, adjustment) => sum + adjustment.points,
        0,
      ),
    ),
  );

  // Provisional scores are pulled toward 50 so missing data never reads as
  // dishonesty. Established accounts keep their full calculated score.
  const priorWeight = Math.max(0, 1 - confidence / 100) * 0.6;
  const blended = rawScore * (1 - priorWeight) + 50 * priorWeight;
  const total = Math.max(
    0,
    Math.min(100, Math.round(blended + manualAdjustment)),
  );

  const tier = deriveTier(
    total,
    reviewCount,
    accountAgeDays,
    args.profile.humanApproved,
    verifiedEvidenceCount,
    violations,
  );

  const requirements = tierRequirements({
    reviewCount,
    accountAgeDays,
    humanApproved: args.profile.humanApproved,
    verifiedEvidenceCount,
    violations,
  });
  const nextTierKey = TIER_ORDER[tierRank(tier) + 1] as Tier | undefined;
  const nextTier = nextTierKey
    ? {
        tier: nextTierKey,
        label: TIER_COPY[nextTierKey].label,
        requirements: requirements[nextTierKey],
      }
    : null;

  const adjustments = buildAdjustments({
    reviewCount,
    helpful,
    suspicious,
    verifiedEvidenceCount,
    rejectedEvidenceCount,
    evidenceCoverage,
    disclosure,
    humanApproved: Boolean(args.profile.humanApproved),
    violations,
    manualAdjustments: args.manualAdjustments ?? [],
  });

  const positivePoints = adjustments
    .filter((adjustment) => adjustment.points > 0)
    .reduce((sum, adjustment) => sum + adjustment.points, 0);
  const negativePoints = adjustments
    .filter((adjustment) => adjustment.points < 0)
    .reduce((sum, adjustment) => sum + adjustment.points, 0);

  const summary =
    status === "insufficient_data"
      ? "Not enough activity yet. Your score is provisional and will build as you review and submit evidence."
      : status === "provisional"
        ? "Provisional score. It is deliberately pulled toward the neutral midpoint until there is enough evidence to judge."
        : total >= 75
          ? "Established trust profile with strong evidence and community signals."
          : total >= 50
            ? "Established profile. More verified evidence and consistent reviews will raise the score."
            : "Established profile with limited signals. The recommendations below show the fastest honest improvements.";

  return {
    total,
    tier,
    status,
    confidence,
    summary,
    dimensions,
    adjustments,
    positivePoints,
    negativePoints,
    manualAdjustment,
    recommendations: buildRecommendations({
      status,
      reviewCount,
      evidenceCount: evidence.length,
      verifiedEvidenceCount,
      disclosure,
      suspicious,
      helpful,
      nextTier,
      violations,
    }),
    nextTier,
    violations,
    verifiedEvidenceCount,
    pendingEvidenceCount,
    rejectedEvidenceCount,
    // Legacy fields
    helpfulness: helpful / (helpful + suspicious + 10),
    evidence: evidenceCoverage,
    volume: Math.min(reviewCount / 10, 1),
    age: clamp(accountAgeDays / 90),
    consistency,
    disclosure,
    penalty: Math.max(0, -negativePoints),
    reviewCount,
    evidenceCount: Math.max(reviewsWithEvidence, selfReportedReviews),
    helpful,
    suspicious,
    accountAgeDays: Math.round(accountAgeDays),
  };
}

function buildAdjustments(args: {
  reviewCount: number;
  helpful: number;
  suspicious: number;
  verifiedEvidenceCount: number;
  rejectedEvidenceCount: number;
  evidenceCoverage: number;
  disclosure: number;
  humanApproved: boolean;
  violations: number;
  manualAdjustments: TrustAdjustmentRecord[];
}): TrustAdjustment[] {
  const adjustments: TrustAdjustment[] = [];

  if (args.reviewCount > 0) {
    adjustments.push({
      id: "calc-reviews",
      label: "Approved review history",
      points: Math.min(20, args.reviewCount * 2),
      reason: `${args.reviewCount} approved review${args.reviewCount === 1 ? "" : "s"} contribute to reliability and evidence coverage.`,
      kind: "positive",
      dimension: "reliability",
      source: "calculated",
    });
  }
  if (args.evidenceCoverage > 0) {
    adjustments.push({
      id: "calc-evidence-coverage",
      label: "Evidence coverage",
      points: Math.round(args.evidenceCoverage * 10),
      reason: `${Math.round(args.evidenceCoverage * 100)}% of reviews carry evidence.`,
      kind: "positive",
      dimension: "evidence",
      source: "calculated",
    });
  }
  if (args.verifiedEvidenceCount > 0) {
    adjustments.push({
      id: "calc-verified-evidence",
      label: "Verified evidence",
      points: Math.min(15, args.verifiedEvidenceCount * 5),
      reason: `${args.verifiedEvidenceCount} evidence item${args.verifiedEvidenceCount === 1 ? " was" : "s were"} checked by a moderator.`,
      kind: "positive",
      dimension: "evidence",
      source: "calculated",
    });
  }
  if (args.helpful > 0) {
    adjustments.push({
      id: "calc-community",
      label: "Helpful community signal",
      points: Math.min(10, Math.round((args.helpful / (args.helpful + args.suspicious + 10)) * 10)),
      reason: `${args.helpful} helpful reaction${args.helpful === 1 ? "" : "s"} from other members.`,
      kind: "positive",
      dimension: "community",
      source: "calculated",
    });
  }
  if (args.humanApproved) {
    adjustments.push({
      id: "calc-human-check",
      label: "Human identity check",
      points: 5,
      reason: "A moderator has completed the identity check for this account.",
      kind: "positive",
      dimension: "identity",
      source: "calculated",
    });
  }
  if (args.disclosure >= 1) {
    adjustments.push({
      id: "calc-disclosure",
      label: "Disclosure compliance",
      points: 5,
      reason: "All linked reviews disclose the relationship.",
      kind: "positive",
      dimension: "compliance",
      source: "calculated",
    });
  }
  if (args.violations > 0) {
    adjustments.push({
      id: "calc-violations",
      label: "Confirmed policy violations",
      points: -15 * args.violations,
      reason: `${args.violations} confirmed violation${args.violations === 1 ? "" : "s"} in the last 180 days.`,
      kind: "negative",
      dimension: "compliance",
      source: "calculated",
    });
  }
  if (args.rejectedEvidenceCount > 0) {
    adjustments.push({
      id: "calc-rejected-evidence",
      label: "Rejected evidence",
      points: -Math.min(6, args.rejectedEvidenceCount * 2),
      reason: `${args.rejectedEvidenceCount} evidence item${args.rejectedEvidenceCount === 1 ? " was" : "s were"} rejected. Rejected evidence is not treated as dishonesty by itself.`,
      kind: "negative",
      dimension: "evidence",
      source: "calculated",
    });
  }
  for (const manual of args.manualAdjustments) {
    adjustments.push({
      id: `manual-${manual.id}`,
      label: manual.points >= 0 ? "Moderator adjustment" : "Moderator adjustment",
      points: manual.points,
      reason: manual.reason,
      kind: manual.points > 0 ? "positive" : manual.points < 0 ? "negative" : "neutral",
      source: "manual",
      createdAt: manual.createdAt,
    });
  }

  return adjustments;
}

function buildRecommendations(args: {
  status: TrustStatus;
  reviewCount: number;
  evidenceCount: number;
  verifiedEvidenceCount: number;
  disclosure: number;
  suspicious: number;
  helpful: number;
  nextTier: TrustBreakdown["nextTier"];
  violations: number;
}): string[] {
  const recommendations: string[] = [];

  if (args.status === "insufficient_data") {
    recommendations.push(
      "Post your first review. Until then the score is provisional, not a negative judgement.",
    );
  }
  if (args.reviewCount > 0 && args.evidenceCount === 0) {
    recommendations.push(
      "Add a receipt, order confirmation or product photo to one of your reviews.",
    );
  }
  if (args.evidenceCount > 0 && args.verifiedEvidenceCount === 0) {
    recommendations.push(
      "Your evidence is waiting for review. A moderator will check it; verification is never automatic.",
    );
  }
  if (args.disclosure < 1) {
    recommendations.push(
      "Disclose affiliate links and free products on every linked review.",
    );
  }
  if (args.suspicious > args.helpful && args.suspicious >= 3) {
    recommendations.push(
      "Suspicious reactions are a signal, not proof. Add context and evidence to your most questioned review.",
    );
  }
  if (args.violations > 0) {
    recommendations.push(
      "A confirmed violation is on record. Keep a clean record for 180 days to restore compliance.",
    );
  }
  if (args.nextTier) {
    const unmet = args.nextTier.requirements.filter(
      (requirement) => !requirement.met,
    );
    if (unmet.length > 0) {
      recommendations.push(
        `Next tier (${args.nextTier.label}): ${unmet
          .map((requirement) => `${requirement.label.toLowerCase()} — ${requirement.detail}`)
          .join("; ")}.`,
      );
    }
  }
  if (recommendations.length === 0) {
    recommendations.push(
      "Keep doing what you are doing: detailed reviews, honest disclosure and evidence when you can.",
    );
  }

  return recommendations.slice(0, 5);
}

export const TIER_COPY: Record<
  Tier,
  { label: string; description: string; className: string }
> = {
  new: {
    label: "Newcomer",
    description:
      "Just joined. The score is provisional until there is enough activity to judge.",
    className: "bg-ink/5 text-ink/70 ring-ink/10",
  },
  contributor: {
    label: "Contributor",
    description:
      "3+ approved reviews, a week-old account and a score of 30+. Can share codes.",
    className: "bg-sand text-ink ring-ink/15",
  },
  trusted: {
    label: "Trusted Contributor",
    description:
      "6+ reviews, 30+ days and at least one verified evidence item.",
    className: "bg-mint text-forest ring-forest/20",
  },
  verified: {
    label: "Verified Contributor",
    description:
      "10+ reviews, 3+ verified evidence items, 60+ days and a human check.",
    className: "bg-forest text-white ring-forest",
  },
  exceptional: {
    label: "Exceptional Contributor",
    description:
      "20+ reviews, 8+ verified evidence items, 180+ days, no confirmed violations.",
    className: "bg-ink text-cream ring-ink",
  },
};
