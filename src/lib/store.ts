import seedJson from "../../seed/demo-data.json";
import { computeTrust, tierRank } from "./trust";
import { validateEvidenceFileMeta } from "./evidence";
import {
  deriveRiskLevel,
  detectRiskSignals,
  EVIDENCE_STATUS_META,
  RISK_SIGNAL_META,
} from "./integrity";
import type {
  AccountBehaviour,
  Appeal,
  AppealStatus,
  AppealView,
  AuditEvent,
  Badge,
  Brand,
  Code,
  CodeVote,
  CodeWithStats,
  Comment,
  CommentView,
  DashboardData,
  EvidenceCategory,
  EvidenceRecord,
  EvidenceStatus,
  EvidenceView,
  Investigation,
  InvestigationStatus,
  InvestigationView,
  ManipulationAlert,
  Media,
  ModerationData,
  NewEvidenceInput,
  NewReviewInput,
  Outcome,
  Profile,
  Product,
  Reaction,
  ReactionType,
  Report,
  ReportStatus,
  Review,
  ReviewCard,
  ReviewDetail,
  ReviewQuery,
  RiskLevel,
  ScoreAdjustmentRecord,
  ScoreSnapshot,
  Shop,
  VerificationSource,
} from "./types";

/**
 * In-memory demo data store.
 *
 * The scaffold runs against this seeded store when Supabase env vars are absent,
 * so the product can be clicked through without any setup. Every mutation lives
 * in this file, behind the same function signatures the Supabase adapter
 * (src/lib/db-supabase.ts) implements. The demo store resets when the dev
 * server restarts.
 */

type SeedData = {
  profiles: Array<
    Omit<Profile, "trustScore" | "tier"> & {
      trustScore?: number;
      tier?: Profile["tier"];
    }
  >;
  shops: Shop[];
  brands: Brand[];
  products: Product[];
  reviews: Array<
    Omit<
      Review,
      | "media"
      | "helpfulCount"
      | "suspiciousCount"
      | "commentCount"
    > & { media: string[] }
  >;
  comments: Comment[];
  reactions: Array<Omit<Reaction, "id"> & { id?: string }>;
  codes: Code[];
  codeVotes: Array<Omit<CodeVote, "id"> & { id?: string }>;
  reports: Report[];
  audit: AuditEvent[];
};

const seed = seedJson as unknown as SeedData;

interface Store {
  profiles: Profile[];
  shops: Shop[];
  brands: Brand[];
  products: Product[];
  reviews: Review[];
  comments: Comment[];
  reactions: Reaction[];
  codes: Code[];
  codeVotes: CodeVote[];
  reports: Report[];
  audit: AuditEvent[];
  evidence: EvidenceRecord[];
  investigations: Investigation[];
  appeals: Appeal[];
  scoreAdjustments: ScoreAdjustmentRecord[];
  scoreHistory: ScoreSnapshot[];
  violations: Record<string, number>;
}

const globalForStore = globalThis as unknown as {
  __prooflyStore?: Store;
};

function nextId(prefix: string) {
  return `${prefix}-${globalThis.crypto.randomUUID().slice(0, 8)}`;
}

function initialise(): Store {
  const profiles: Profile[] = seed.profiles.map((profile) => ({
    ...profile,
    trustScore: profile.trustScore ?? 0,
    tier: profile.tier ?? "new",
  }));

  const reviews: Review[] = seed.reviews.map((review) => ({
    ...review,
    media: review.media.map(
      (url, index): Media => ({
        id: `${review.id}-m${index + 1}`,
        reviewId: review.id,
        type: url.endsWith(".mp4") ? "video" : "image",
        url,
      }),
    ),
    helpfulCount: 0,
    suspiciousCount: 0,
    commentCount: 0,
  }));

  const reactions: Reaction[] = seed.reactions.map((reaction, index) => {
    const review = reviews.find((item) => item.id === reaction.reviewId);
    const base = review ? new Date(review.createdAt).getTime() : Date.now();
    return {
      id: reaction.id ?? `x${index + 1}`,
      reviewId: reaction.reviewId,
      userId: reaction.userId,
      type: reaction.type,
      // Seed reactions are spread out so the demo does not manufacture a
      // coordinated-voting signal that never happened.
      createdAt: new Date(base + index * 5 * 60 * 60 * 1000).toISOString(),
    };
  });

  const store: Store = {
    profiles,
    shops: seed.shops,
    brands: seed.brands,
    products: seed.products,
    reviews,
    comments: seed.comments,
    reactions,
    codes: seed.codes,
    codeVotes: seed.codeVotes.map((vote, index) => ({
      id: vote.id ?? `v${index + 1}`,
      codeId: vote.codeId,
      userId: vote.userId,
      worked: vote.worked,
      createdAt: vote.createdAt,
    })),
    reports: seed.reports,
    audit: seed.audit,
    evidence: [],
    investigations: [],
    appeals: [],
    scoreAdjustments: [],
    scoreHistory: [],
    violations: {},
  };

  seedPhaseTwo(store);
  refreshDerived(store);
  seedScoreHistory(store);
  return store;
}

function evidenceAudit(
  id: string,
  actorId: string,
  action: string,
  note: string,
  createdAt: string,
): EvidenceRecord["audit"][number] {
  return { id, actorId, action, note, createdAt };
}

function seedPhaseTwo(store: Store) {
  const now = new Date().toISOString();
  const make = (input: {
    id: string;
    userId: string;
    reviewId: string;
    category: EvidenceCategory;
    title: string;
    reference: string;
    notes: string;
    status: EvidenceStatus;
    verificationSource: VerificationSource;
    verifiedBy?: string | null;
    verifiedAt?: string | null;
    createdAt: string;
  }): EvidenceRecord => ({
    ...input,
    fileName: null,
    verifiedBy: input.verifiedBy ?? null,
    verifiedAt: input.verifiedAt ?? null,
    updatedAt: input.verifiedAt ?? input.createdAt,
    audit: [
      evidenceAudit(
        `${input.id}-a1`,
        input.userId,
        "evidence.submitted",
        "Evidence submitted by the reviewer.",
        input.createdAt,
      ),
      ...(input.status === "verified"
        ? [
            evidenceAudit(
              `${input.id}-a2`,
              input.verifiedBy ?? "u1",
              "evidence.verified",
              "A moderator checked this item against the review.",
              input.verifiedAt ?? input.createdAt,
            ),
          ]
        : []),
      ...(input.status === "rejected"
        ? [
            evidenceAudit(
              `${input.id}-a3`,
              "u1",
              "evidence.rejected",
              "The reference could not be matched to the review.",
              input.verifiedAt ?? input.createdAt,
            ),
          ]
        : []),
      ...(input.status === "needs_info"
        ? [
            evidenceAudit(
              `${input.id}-a4`,
              "u1",
              "evidence.needs_info",
              "A clearer order reference was requested.",
              input.verifiedAt ?? input.createdAt,
            ),
          ]
        : []),
    ],
  });

  store.evidence = [
    make({
      id: "ev1",
      userId: "u2",
      reviewId: "r1",
      category: "receipt",
      title: "Takealot order receipt",
      reference: "TAKEALOT-ORD-884120",
      notes: "Order number and product line match the review.",
      status: "verified",
      verificationSource: "manual_moderator",
      verifiedBy: "u1",
      verifiedAt: "2026-11-28T09:15:00.000Z",
      createdAt: "2026-11-27T19:00:00.000Z",
    }),
    make({
      id: "ev2",
      userId: "u2",
      reviewId: "r5",
      category: "product_photo",
      title: "Photo of the earbuds in the case",
      reference: "private-photo-earbuds-case",
      notes: "Photo shows the same colourway and case as the review.",
      status: "verified",
      verificationSource: "manual_moderator",
      verifiedBy: "u1",
      verifiedAt: "2026-10-03T11:20:00.000Z",
      createdAt: "2026-10-02T18:40:00.000Z",
    }),
    make({
      id: "ev3",
      userId: "u2",
      reviewId: "r6",
      category: "order_confirmation",
      title: "Power bank order confirmation",
      reference: "ORD-5521-90",
      notes: "Order confirmation shows the 20,000mAh model.",
      status: "verified",
      verificationSource: "manual_moderator",
      verifiedBy: "u1",
      verifiedAt: "2026-09-18T08:10:00.000Z",
      createdAt: "2026-09-17T16:05:00.000Z",
    }),
    make({
      id: "ev4",
      userId: "u2",
      reviewId: "r2",
      category: "delivery_confirmation",
      title: "Courier delivery note",
      reference: "COURIER-77219",
      notes: "Waiting for a moderator to compare the delivery date.",
      status: "under_review",
      verificationSource: "self_reported",
      createdAt: "2026-11-30T07:30:00.000Z",
    }),
    make({
      id: "ev5",
      userId: "u1",
      reviewId: "r11",
      category: "product_photo",
      title: "Bottle and dropper photo",
      reference: "private-photo-minoxidil",
      notes: "Photo taken after eight weeks of use.",
      status: "verified",
      verificationSource: "manual_moderator",
      verifiedBy: "u1",
      verifiedAt: "2026-08-12T10:00:00.000Z",
      createdAt: "2026-08-11T17:20:00.000Z",
    }),
    make({
      id: "ev6",
      userId: "u1",
      reviewId: "r12",
      category: "service_document",
      title: "Clinic skincare plan",
      reference: "CLINIC-PLAN-3391",
      notes: "Service document supports the treatment timeline.",
      status: "under_review",
      verificationSource: "self_reported",
      createdAt: "2026-11-20T12:15:00.000Z",
    }),
    make({
      id: "ev7",
      userId: "u4",
      reviewId: "r15",
      category: "delivery_confirmation",
      title: "Delivery confirmation for the hair oil",
      reference: "DEL-44120",
      notes: "Matches the delivery date in the review.",
      status: "verified",
      verificationSource: "manual_moderator",
      verifiedBy: "u1",
      verifiedAt: "2026-09-02T09:45:00.000Z",
      createdAt: "2026-09-01T15:30:00.000Z",
    }),
    make({
      id: "ev8",
      userId: "u3",
      reviewId: "r19",
      category: "receipt",
      title: "Receipt photo",
      reference: "SHOP-8821",
      notes: "The photo is blurry; a clearer version was requested.",
      status: "needs_info",
      verificationSource: "self_reported",
      verifiedAt: "2026-11-25T13:00:00.000Z",
      createdAt: "2026-11-24T18:00:00.000Z",
    }),
    make({
      id: "ev9",
      userId: "u5",
      reviewId: "r21",
      category: "transaction_reference",
      title: "Payment reference",
      reference: "PAY-9982-XX",
      notes: "The reference does not match the order shown in the review.",
      status: "rejected",
      verificationSource: "self_reported",
      verifiedAt: "2026-10-15T09:00:00.000Z",
      createdAt: "2026-10-14T20:10:00.000Z",
    }),
    make({
      id: "ev10",
      userId: "u6",
      reviewId: "r23",
      category: "order_confirmation",
      title: "Watch order confirmation",
      reference: "ORD-77120",
      notes: "Submitted, waiting for a moderator.",
      status: "submitted",
      verificationSource: "self_reported",
      createdAt: "2026-11-23T08:20:00.000Z",
    }),
  ];

  store.investigations = [
    {
      id: "inv1",
      subjectId: "u2",
      riskLevel: "medium",
      status: "reviewing",
      summary:
        "Repeated promotion signal: the same shop link appears across several reviews. No finding yet.",
      signals: [
        {
          id: "seed-repeated-promotion-u2",
          type: "repeated_promotion",
          label: RISK_SIGNAL_META.repeated_promotion.label,
          detail:
            "The same shop link (takealot.com) appears in several reviews by this account.",
          weight: 15,
          evidenceRefs: ["r1", "r2", "r3"],
          createdAt: "2026-11-28T10:00:00.000Z",
        },
      ],
      notes: [
        {
          id: "inv1-n1",
          actorId: "u1",
          note: "Checking whether this is normal shopping behaviour or promotional repetition. No action taken.",
          createdAt: "2026-11-28T10:05:00.000Z",
        },
      ],
      assignedTo: "u1",
      outcome: null,
      appealId: null,
      createdAt: "2026-11-28T10:00:00.000Z",
      updatedAt: "2026-11-28T10:05:00.000Z",
    },
    {
      id: "inv2",
      subjectId: "u5",
      riskLevel: "high",
      status: "open",
      summary:
        "Unusual frequency and suspicious interactions detected. These are indicators, not proof.",
      signals: [
        {
          id: "seed-frequency-u5",
          type: "unusual_frequency",
          label: RISK_SIGNAL_META.unusual_frequency.label,
          detail: "Three reviews and several votes landed within one day.",
          weight: 30,
          evidenceRefs: ["r21", "r22"],
          createdAt: "2026-10-14T19:00:00.000Z",
        },
        {
          id: "seed-interactions-u5",
          type: "suspicious_interactions",
          label: RISK_SIGNAL_META.suspicious_interactions.label,
          detail: "Repeated reciprocal reactions with another account.",
          weight: 20,
          evidenceRefs: ["pair:u3:u5"],
          createdAt: "2026-10-14T19:00:00.000Z",
        },
      ],
      notes: [],
      assignedTo: null,
      outcome: null,
      appealId: "ap1",
      createdAt: "2026-10-14T19:00:00.000Z",
      updatedAt: "2026-10-15T09:00:00.000Z",
    },
    {
      id: "inv3",
      subjectId: "u3",
      riskLevel: "low",
      status: "resolved",
      summary:
        "Related-account heuristic reviewed. No shared origin or coordinated activity found.",
      signals: [
        {
          id: "seed-related-u3",
          type: "related_accounts",
          label: RISK_SIGNAL_META.related_accounts.label,
          detail: "Joined around the same time as another account that reviewed one shared product.",
          weight: 25,
          evidenceRefs: ["r19"],
          createdAt: "2026-11-01T08:00:00.000Z",
        },
      ],
      notes: [
        {
          id: "inv3-n1",
          actorId: "u1",
          note: "Reviewed account history and review text. No connection found. Closed with no action.",
          createdAt: "2026-11-02T09:30:00.000Z",
        },
      ],
      assignedTo: "u1",
      outcome: "No manipulation found",
      appealId: null,
      createdAt: "2026-11-01T08:00:00.000Z",
      updatedAt: "2026-11-02T09:30:00.000Z",
    },
  ];

  store.appeals = [
    {
      id: "ap1",
      investigationId: "inv2",
      userId: "u5",
      message:
        "The two reviews are for different products I bought in the same week. I can send the order confirmations. I did not coordinate with anyone.",
      status: "open",
      response: null,
      moderatorId: null,
      createdAt: "2026-10-15T10:00:00.000Z",
      resolvedAt: null,
    },
    {
      id: "ap2",
      investigationId: "inv1",
      userId: "u2",
      message:
        "I shop at Takealot often, which is why the same link appears. Happy to provide receipts for each order.",
      status: "upheld",
      response:
        "Appeal reviewed. The pattern is consistent with regular shopping; no penalty applied. Keep submitting evidence with reviews.",
      moderatorId: "u1",
      createdAt: "2026-11-29T08:00:00.000Z",
      resolvedAt: "2026-11-29T12:00:00.000Z",
    },
  ];

  const moderator = store.profiles.find((profile) => profile.id === "u1")!;
  const u3 = store.profiles.find((profile) => profile.id === "u3")!;
  const u5 = store.profiles.find((profile) => profile.id === "u5")!;

  store.scoreAdjustments = [
    {
      id: "adj1",
      userId: "u3",
      user: u3,
      moderatorId: "u1",
      moderator,
      points: 2,
      reason:
        "Verified receipt added after a clearer copy was supplied. Positive adjustment for evidence cooperation.",
      scoreBefore: 0,
      scoreAfter: 0,
      createdAt: "2026-11-26T11:00:00.000Z",
    },
    {
      id: "adj2",
      userId: "u5",
      user: u5,
      moderatorId: "u1",
      moderator,
      points: -3,
      reason:
        "Confirmed duplicate review text across two accounts. Corrective adjustment applied; appeal remains open.",
      scoreBefore: 0,
      scoreAfter: 0,
      createdAt: "2026-10-16T09:00:00.000Z",
    },
  ];

  store.audit = [
    ...store.audit,
    {
      id: "a-phase2-1",
      actorId: "u1",
      action: "evidence.verified",
      targetType: "evidence",
      targetId: "ev1",
      note: "Order number matched the review. Marked verified.",
      createdAt: "2026-11-28T09:15:00.000Z",
    },
    {
      id: "a-phase2-2",
      actorId: "u1",
      action: "investigation.opened",
      targetType: "investigation",
      targetId: "inv2",
      note: "Unusual frequency and reciprocal interactions detected. No automatic action taken.",
      createdAt: "2026-10-14T19:00:00.000Z",
    },
    {
      id: "a-phase2-3",
      actorId: "u1",
      action: "appeal.received",
      targetType: "appeal",
      targetId: "ap1",
      note: "Reviewer appealed the open investigation.",
      createdAt: "2026-10-15T10:00:00.000Z",
    },
    {
      id: "a-phase2-4",
      actorId: "u1",
      action: "score.adjusted",
      targetType: "user",
      targetId: "u5",
      note: "−3 manual adjustment. Reason: confirmed duplicate review text. Appeal open.",
      createdAt: "2026-10-16T09:00:00.000Z",
    },
    {
      id: "a-phase2-5",
      actorId: "u1",
      action: "investigation.resolved",
      targetType: "investigation",
      targetId: "inv3",
      note: "No manipulation found. Closed with no action.",
      createdAt: "2026-11-02T09:30:00.000Z",
    },
  ];
}

function seedScoreHistory(store: Store) {
  const now = Date.now();
  const points = [60, 30, 7];
  const history: ScoreSnapshot[] = [];
  for (const profile of store.profiles) {
    const current = profile.trustScore;
    const past = [
      Math.max(0, current - 9),
      Math.max(0, current - 4),
      current,
    ];
    points.forEach((daysAgo, index) => {
      history.push({
        id: `snap-${profile.id}-${index + 1}`,
        userId: profile.id,
        score: past[index],
        tier: profile.tier,
        status:
          profile.tier === "new" ? "provisional" : "established",
        reason:
          index === points.length - 1
            ? "Current calculated score"
            : "Historical snapshot after review activity",
        kind: index === points.length - 1 ? "calculated" : "event",
        delta: index === 0 ? past[index] : past[index] - past[index - 1],
        createdAt: new Date(now - daysAgo * 24 * 60 * 60 * 1000).toISOString(),
      });
    });
  }
  store.scoreHistory = history;
}

function refreshDerived(store: Store) {
  for (const review of store.reviews) {
    const reactions = store.reactions.filter((r) => r.reviewId === review.id);
    review.helpfulCount = reactions.filter((r) => r.type === "helpful").length;
    review.suspiciousCount = reactions.filter(
      (r) => r.type === "suspicious",
    ).length;
    review.commentCount = store.comments.filter(
      (c) => c.reviewId === review.id && c.status === "published",
    ).length;
  }

  refreshInvestigations(store);

  for (const profile of store.profiles) {
    recomputeProfile(store, profile);
  }
}

function refreshInvestigations(store: Store) {
  const detected = detectRiskSignals({
    profiles: store.profiles,
    reviews: store.reviews,
    reactions: store.reactions,
    codes: store.codes.map((code) => ({
      id: code.id,
      ownerId: code.ownerId,
      shopId: code.shopId,
      productId: code.productId,
      code: code.code,
      createdAt: code.createdAt,
    })),
  });

  for (const result of detected) {
    const open = store.investigations.find(
      (investigation) =>
        investigation.subjectId === result.subjectId &&
        (investigation.status === "open" ||
          investigation.status === "reviewing"),
    );
    if (open) {
      for (const signal of result.signals) {
        if (!open.signals.some((existing) => existing.id === signal.id)) {
          open.signals.push(signal);
        }
      }
      open.riskLevel = deriveRiskLevel(
        Math.min(
          100,
          open.signals.reduce((sum, signal) => sum + signal.weight, 0),
        ),
      );
      open.summary = result.summary;
      open.updatedAt = new Date().toISOString();
    } else {
      store.investigations.push({
        id: nextId("inv"),
        subjectId: result.subjectId,
        riskLevel: result.riskLevel,
        status: "open",
        summary: result.summary,
        signals: result.signals,
        notes: [],
        assignedTo: null,
        outcome: null,
        appealId: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
  }
}

function recomputeProfile(store: Store, profile: Profile) {
  const reviews = store.reviews.filter((r) => r.userId === profile.id);
  const reviewIds = new Set(reviews.map((r) => r.id));
  const reactions = store.reactions.filter((r) => reviewIds.has(r.reviewId));
  const evidence = store.evidence.filter((item) => item.userId === profile.id);
  const investigations = store.investigations.filter(
    (investigation) => investigation.subjectId === profile.id,
  );
  const manualAdjustments = store.scoreAdjustments.filter(
    (adjustment) => adjustment.userId === profile.id,
  );
  const breakdown = computeTrust({
    profile,
    reviews,
    reactions,
    evidence,
    investigations,
    manualAdjustments,
    violations: store.violations[profile.id] ?? 0,
  });
  profile.trustScore = breakdown.total;
  profile.tier = breakdown.tier;
}

function recordScoreSnapshot(
  store: Store,
  profile: Profile,
  reason: string,
  kind: ScoreSnapshot["kind"] = "calculated",
) {
  const previous = [...store.scoreHistory]
    .filter((snapshot) => snapshot.userId === profile.id)
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))[0];
  const delta = previous ? profile.trustScore - previous.score : profile.trustScore;
  if (previous && previous.score === profile.trustScore && previous.reason === reason) {
    return;
  }
  store.scoreHistory.push({
    id: nextId("snap"),
    userId: profile.id,
    score: profile.trustScore,
    tier: profile.tier,
    status:
      profile.tier === "new" ? "provisional" : "established",
    reason,
    kind,
    delta,
    createdAt: new Date().toISOString(),
  });
}


export function getStore() {
  if (!globalForStore.__prooflyStore) {
    globalForStore.__prooflyStore = initialise();
  }
  return globalForStore.__prooflyStore;
}

function profileById(store: Store, id: string): Profile {
  return store.profiles.find((p) => p.id === id) ?? store.profiles[0];
}

function productById(store: Store, id: string): Product {
  return store.products.find((p) => p.id === id) ?? store.products[0];
}

function brandById(store: Store, id: string): Brand {
  return store.brands.find((b) => b.id === id) ?? store.brands[0];
}

function shopById(store: Store, id: string): Shop {
  return store.shops.find((s) => s.id === id) ?? store.shops[0];
}

function rankReview(review: Review, store: Store) {
  const author = profileById(store, review.userId);
  const ageDays =
    (Date.now() - new Date(review.createdAt).getTime()) / (24 * 60 * 60 * 1000);
  const recency = Math.max(0, 30 - ageDays) / 3;
  const evidence = review.media.length > 0 || review.durationUsed ? 6 : 0;
  return (
    author.trustScore * 0.6 +
    recency +
    evidence +
    review.helpfulCount * 2 -
    review.suspiciousCount * 2
  );
}

function toCard(
  review: Review,
  store: Store,
  viewerId: string | null,
): ReviewCard {
  const author = profileById(store, review.userId);
  const product = productById(store, review.productId);
  const viewerReaction =
    store.reactions.find(
      (r) => r.reviewId === review.id && r.userId === viewerId,
    )?.type ?? null;

  return {
    ...review,
    author,
    product,
    brand: brandById(store, product.brandId),
    shop: shopById(store, review.shopId),
    viewerReaction,
    rank: rankReview(review, store),
  };
}

export function demoSessionProfile(): Profile {
  const store = getStore();
  return store.profiles.find((p) => p.id === "u1") ?? store.profiles[0];
}

export function demoListShops(): Shop[] {
  return getStore().shops;
}

export function demoListBrands(): Brand[] {
  return getStore().brands;
}

export function demoListProducts(): Product[] {
  return getStore().products;
}

export function demoListCategories(): string[] {
  return [...new Set(getStore().products.map((p) => p.category))].sort();
}

export function demoListReviews(
  query: ReviewQuery,
  viewerId: string | null,
): ReviewCard[] {
  const store = getStore();
  let reviews = store.reviews.filter((r) => r.status === "published");

  const term = query.q?.trim().toLowerCase();
  if (term) {
    reviews = reviews.filter((review) => {
      const product = productById(store, review.productId);
      const author = profileById(store, review.userId);
      return [
        review.title,
        review.body,
        product.name,
        product.category,
        author.displayName,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }

  if (query.shop) {
    const shop = store.shops.find((s) => s.slug === query.shop);
    if (shop) reviews = reviews.filter((r) => r.shopId === shop.id);
  }

  if (query.category) {
    reviews = reviews.filter((review) => {
      const product = productById(store, review.productId);
      return product.category === query.category;
    });
  }

  if (query.outcome) {
    reviews = reviews.filter((r) => r.outcome === (query.outcome as Outcome));
  }

  const cards = reviews.map((review) => toCard(review, store, viewerId));

  switch (query.sort) {
    case "helpful":
      cards.sort(
        (a, b) =>
          b.helpfulCount - a.helpfulCount ||
          +new Date(b.createdAt) - +new Date(a.createdAt),
      );
      break;
    case "trusted":
      cards.sort((a, b) => b.rank - a.rank);
      break;
    default:
      cards.sort(
        (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt),
      );
  }

  return query.limit ? cards.slice(0, query.limit) : cards;
}

export function demoGetReview(
  id: string,
  viewerId: string | null,
): ReviewDetail | null {
  const store = getStore();
  const review = store.reviews.find((r) => r.id === id);
  if (!review || review.status === "removed") return null;

  const comments: CommentView[] = store.comments
    .filter((c) => c.reviewId === id && c.status === "published")
    .sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt))
    .map((comment) => ({
      ...comment,
      author: profileById(store, comment.userId),
    }));

  const codes = demoListCodesForProduct(review.productId, viewerId);

  return {
    ...toCard(review, store, viewerId),
    comments,
    codes,
  };
}

export function demoGetProductPage(slug: string, viewerId: string | null) {
  const store = getStore();
  const product = store.products.find((p) => p.slug === slug);
  if (!product) return null;

  const reviews = demoListReviews({}, viewerId).filter(
    (review) => review.productId === product.id,
  );

  const averageRating =
    reviews.length === 0
      ? 0
      : reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;

  const outcomeCounts = {
    worked: reviews.filter((r) => r.outcome === "worked").length,
    partly: reviews.filter((r) => r.outcome === "partly").length,
    didnt_work: reviews.filter((r) => r.outcome === "didnt_work").length,
    looks_fake: reviews.filter((r) => r.outcome === "looks_fake").length,
  };

  return {
    product,
    brand: brandById(store, product.brandId),
    shop: shopById(store, product.shopId),
    reviews,
    codes: demoListCodesForProduct(product.id, viewerId),
    averageRating,
    outcomeCounts,
    evidenceCount: reviews.filter(
      (r) => r.media.length > 0 || r.durationUsed,
    ).length,
    shopReviews: demoListReviews({ shop: shopById(store, product.shopId).slug }, viewerId)
      .filter((r) => r.productId !== product.id)
      .slice(0, 3),
  };
}

export function demoListCodes(
  shopSlug: string | null,
  viewerId: string | null,
): CodeWithStats[] {
  const store = getStore();
  let codes = store.codes;

  if (shopSlug) {
    const shop = store.shops.find((s) => s.slug === shopSlug);
    if (shop) codes = codes.filter((c) => c.shopId === shop.id);
  }

  return codes
    .map((code) => toCodeWithStats(code, store, viewerId))
    .sort((a, b) => {
      if (a.expired !== b.expired) return a.expired ? 1 : -1;
      const aScore = a.worked - a.failed * 1.5;
      const bScore = b.worked - b.failed * 1.5;
      return bScore - aScore;
    });
}

export function demoListCodesForProduct(
  productId: string,
  viewerId: string | null,
): CodeWithStats[] {
  const store = getStore();
  const product = store.products.find((p) => p.id === productId);
  if (!product) return [];

  return store.codes
    .filter(
      (code) => code.productId === productId || (!code.productId && code.shopId === product.shopId),
    )
    .map((code) => toCodeWithStats(code, store, viewerId));
}

function toCodeWithStats(
  code: Code,
  store: Store,
  viewerId: string | null,
): CodeWithStats {
  const votes = store.codeVotes.filter((vote) => vote.codeId === code.id);
  const viewerVote =
    votes.find((vote) => vote.userId === viewerId)?.worked ?? null;

  return {
    ...code,
    shop: shopById(store, code.shopId),
    product: code.productId ? productById(store, code.productId) : null,
    owner: code.ownerId ? profileById(store, code.ownerId) : null,
    worked: votes.filter((vote) => vote.worked).length,
    failed: votes.filter((vote) => !vote.worked).length,
    expired: code.expiresAt ? new Date(code.expiresAt) < new Date() : false,
    viewerVote,
  };
}

export function demoHomeData(viewerId: string | null) {
  const store = getStore();
  const published = store.reviews.filter((r) => r.status === "published");
  const activeCodes = store.codes.filter(
    (code) => !code.expiresAt || new Date(code.expiresAt) >= new Date(),
  );

  return {
    stats: {
      reviews: published.length,
      shops: store.shops.length,
      codes: activeCodes.length,
      helpful: store.reactions.filter((r) => r.type === "helpful").length,
    },
    latest: demoListReviews({ sort: "recent", limit: 6 }, viewerId),
    top: demoListReviews({ sort: "trusted", limit: 3 }, viewerId),
    codes: demoListCodes(null, viewerId)
      .filter((code) => !code.expired)
      .slice(0, 4),
    categories: demoListCategories(),
  };
}

export function demoDashboard(profileId: string): DashboardData | null {
  const store = getStore();
  const profile = store.profiles.find((p) => p.id === profileId);
  if (!profile) return null;

  const reviews = store.reviews.filter((r) => r.userId === profileId);
  const reviewIds = new Set(reviews.map((r) => r.id));
  const reactions = store.reactions.filter((r) => reviewIds.has(r.reviewId));
  const evidence = store.evidence.filter((item) => item.userId === profileId);
  const investigations = store.investigations.filter(
    (investigation) => investigation.subjectId === profileId,
  );
  const manualAdjustments = store.scoreAdjustments.filter(
    (adjustment) => adjustment.userId === profileId,
  );
  const breakdown = computeTrust({
    profile,
    reviews,
    reactions,
    evidence,
    investigations,
    manualAdjustments,
    violations: store.violations[profileId] ?? 0,
  });

  const authored = reviews
    .map((review) => toCard(review, store, profileId))
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));

  const codes = demoListCodes(null, profileId).filter(
    (code) => code.ownerId === profileId,
  );

  const badges: Badge[] = [];
  if (breakdown.tier === "verified" || breakdown.tier === "exceptional") {
    badges.push({
      id: "verified",
      label: "Verified reviewer",
      description: "Human-approved after 10+ quality reviews.",
      earnedAt: profile.joinedAt,
    });
  }
  if (breakdown.tier === "exceptional") {
    badges.push({
      id: "exceptional",
      label: "Exceptional contributor",
      description: "Sustained evidence, standing and participation.",
      earnedAt: profile.joinedAt,
    });
  }
  if (breakdown.reviewCount >= 5) {
    badges.push({
      id: "prolific",
      label: "Prolific tester",
      description: "Five or more approved reviews.",
      earnedAt:
        reviews.sort(
          (a, b) => +new Date(a.createdAt) - +new Date(b.createdAt),
        )[4]?.createdAt ?? profile.joinedAt,
    });
  }
  if (breakdown.evidenceCount >= 3) {
    badges.push({
      id: "evidence",
      label: "Evidence first",
      description: "Three or more reviews with photos, video or a stated duration.",
      earnedAt: reviews[0]?.createdAt ?? profile.joinedAt,
    });
  }
  if (breakdown.helpful >= 10) {
    badges.push({
      id: "helpful",
      label: "Community favourite",
      description: "Ten or more Helpful reactions.",
      earnedAt: reviews[0]?.createdAt ?? profile.joinedAt,
    });
  }
  if (new Date(profile.joinedAt) < new Date("2025-01-01")) {
    badges.push({
      id: "founding",
      label: "Founding reviewer",
      description: "Joined during the soft launch.",
      earnedAt: profile.joinedAt,
    });
  }

  return {
    profile,
    breakdown,
    reviews: authored,
    codes,
    badges,
    evidence: evidence
      .slice()
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
      .map((record) => toEvidenceView(store, record)),
    investigations: investigations
      .slice()
      .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt))
      .map((investigation) => toInvestigationView(store, investigation)),
    appeals: store.appeals
      .filter((appeal) => appeal.userId === profileId)
      .map((appeal) => toAppealView(store, appeal)),
    scoreHistory: store.scoreHistory
      .filter((snapshot) => snapshot.userId === profileId)
      .sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)),
    scoreAdjustments: store.scoreAdjustments
      .filter((adjustment) => adjustment.userId === profileId)
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)),
  };
}

function toEvidenceView(store: Store, record: EvidenceRecord): EvidenceView {
  const review = store.reviews.find((item) => item.id === record.reviewId);
  const product = review ? productById(store, review.productId) : null;
  const shop = review ? shopById(store, review.shopId) : null;
  return {
    ...record,
    user: profileById(store, record.userId),
    reviewTitle: review?.title ?? "Deleted review",
    productName: product?.name ?? "Unknown product",
    shopName: shop?.name ?? "",
  };
}

function toAppealView(store: Store, appeal: Appeal): AppealView {
  const investigation = store.investigations.find(
    (item) => item.id === appeal.investigationId,
  );
  return {
    ...appeal,
    user: profileById(store, appeal.userId),
    investigationSummary: investigation?.summary ?? "Investigation not found",
    riskLevel: investigation?.riskLevel ?? "low",
  };
}

function toInvestigationView(
  store: Store,
  investigation: Investigation,
): InvestigationView {
  const subject = profileById(store, investigation.subjectId);
  const reviews = store.reviews.filter(
    (review) => review.userId === investigation.subjectId,
  );
  const evidence = store.evidence.filter(
    (item) => item.userId === investigation.subjectId,
  );
  const lastActive =
    reviews
      .map((review) => review.createdAt)
      .sort((a, b) => +new Date(b) - +new Date(a))[0] ?? subject.joinedAt;
  const appeal = investigation.appealId
    ? store.appeals.find((item) => item.id === investigation.appealId)
    : undefined;

  return {
    ...investigation,
    subject,
    reviewCount: reviews.length,
    evidenceCount: evidence.length,
    lastActive,
    appeal: appeal ? toAppealView(store, appeal) : null,
  };
}

function accountBehaviour(store: Store, profile: Profile): AccountBehaviour {
  const reviews = store.reviews.filter((review) => review.userId === profile.id);
  const evidence = store.evidence.filter((item) => item.userId === profile.id);
  const reviewIds = new Set(reviews.map((review) => review.id));
  const reactions = store.reactions.filter((reaction) =>
    reviewIds.has(reaction.reviewId),
  );
  const codes = store.codes.filter((code) => code.ownerId === profile.id);
  const openInvestigations = store.investigations.filter(
    (investigation) =>
      investigation.subjectId === profile.id &&
      (investigation.status === "open" ||
        investigation.status === "reviewing"),
  );
  const riskOrder: Record<RiskLevel, number> = {
    low: 1,
    medium: 2,
    high: 3,
    critical: 4,
  };
  const riskLevel =
    openInvestigations
      .map((investigation) => investigation.riskLevel)
      .sort((a, b) => riskOrder[b] - riskOrder[a])[0] ?? null;
  const lastActive =
    reviews
      .map((review) => review.createdAt)
      .sort((a, b) => +new Date(b) - +new Date(a))[0] ?? profile.joinedAt;

  return {
    profile,
    reviewCount: reviews.length,
    evidenceCount: evidence.length,
    verifiedEvidenceCount: evidence.filter((item) => item.status === "verified")
      .length,
    reactionCount: reactions.length,
    codeCount: codes.length,
    riskLevel,
    openInvestigations: openInvestigations.length,
    lastActive,
    trustStatus: profile.tier === "new" ? "provisional" : "established",
    recentReviews: reviews
      .slice()
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
      .slice(0, 5)
      .map((review) => ({
        id: review.id,
        title: review.title,
        status: review.status,
        createdAt: review.createdAt,
      })),
  };
}

export function demoModeration(): ModerationData {
  const store = getStore();
  const pending = store.reviews
    .filter((r) => r.status === "pending")
    .map((review) => toCard(review, store, null));

  const reports = store.reports
    .filter((report) => report.status === "open")
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
    .map((report) => ({
      ...report,
      reporter: profileById(store, report.reporterId),
      ...reportTargetLabel(store, report),
    }));

  const investigations = store.investigations
    .filter(
      (investigation) =>
        investigation.status === "open" ||
        investigation.status === "reviewing",
    )
    .sort((a, b) => {
      const order: Record<RiskLevel, number> = {
        critical: 4,
        high: 3,
        medium: 2,
        low: 1,
      };
      return (
        order[b.riskLevel] - order[a.riskLevel] ||
        +new Date(b.updatedAt) - +new Date(a.updatedAt)
      );
    })
    .map((investigation) => toInvestigationView(store, investigation));

  const alerts: ManipulationAlert[] = investigations.flatMap((investigation) =>
    investigation.signals.map((signal) => ({
      id: `${investigation.id}-${signal.id}`,
      subjectId: investigation.subjectId,
      subject: investigation.subject,
      riskLevel: investigation.riskLevel,
      signalType: signal.type,
      label: signal.label,
      detail: signal.detail,
      investigationId: investigation.id,
      createdAt: signal.createdAt,
      status: investigation.status,
    })),
  );

  const actionHistory = [...store.audit]
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
    .slice(0, 40);

  return {
    pending,
    reports,
    audit: [...store.audit].sort(
      (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt),
    ),
    evidenceQueue: store.evidence
      .slice()
      .sort((a, b) => {
        const order: Record<EvidenceStatus, number> = {
          under_review: 0,
          submitted: 1,
          needs_info: 2,
          rejected: 3,
          verified: 4,
        };
        return (
          order[a.status] - order[b.status] ||
          +new Date(b.createdAt) - +new Date(a.createdAt)
        );
      })
      .map((record) => toEvidenceView(store, record)),
    investigations,
    appeals: store.appeals
      .filter((appeal) => appeal.status === "open")
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
      .map((appeal) => toAppealView(store, appeal)),
    alerts,
    scoreAdjustments: [...store.scoreAdjustments]
      .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
      .map((adjustment) => ({
        ...adjustment,
        user: profileById(store, adjustment.userId),
        moderator: profileById(store, adjustment.moderatorId),
      })),
    accounts: store.profiles
      .map((profile) => accountBehaviour(store, profile))
      .sort((a, b) => {
        const order: Record<RiskLevel, number> = {
          critical: 4,
          high: 3,
          medium: 2,
          low: 1,
        };
        return (
          (b.riskLevel ? order[b.riskLevel] : 0) -
            (a.riskLevel ? order[a.riskLevel] : 0) ||
          b.reviewCount - a.reviewCount
        );
      }),
    actionHistory,
  };
}

function reportTargetLabel(store: Store, report: Report) {
  if (report.targetType === "review") {
    const review = store.reviews.find((r) => r.id === report.targetId);
    if (review) {
      const product = productById(store, review.productId);
      return {
        targetLabel: `Review: ${review.title} (${product.name})`,
        targetUrl: `/reviews/${review.id}`,
      };
    }
  }
  if (report.targetType === "comment") {
    const comment = store.comments.find((c) => c.id === report.targetId);
    if (comment) {
      return {
        targetLabel: `Comment: "${comment.body.slice(0, 90)}"`,
        targetUrl: `/reviews/${comment.reviewId}`,
      };
    }
  }
  if (report.targetType === "code") {
    const code = store.codes.find((c) => c.id === report.targetId);
    if (code) {
      return { targetLabel: `Code: ${code.code}`, targetUrl: "/codes" };
    }
  }
  return { targetLabel: "Deleted content", targetUrl: null };
}

export function demoCreateReview(
  input: NewReviewInput,
  userId: string,
): { id: string; status: Review["status"] } | { error: string } {
  const store = getStore();
  const author = store.profiles.find((p) => p.id === userId);
  if (!author) return { error: "You need to be signed in to post a review." };

  const product = store.products.find((p) => p.id === input.productId);
  if (!product) return { error: "Choose a product." };

  if (
    store.reviews.some(
      (review) =>
        review.userId === userId &&
        review.productId === input.productId &&
        review.status !== "removed",
    )
  ) {
    return {
      error:
        "You have already reviewed this product. One review per person keeps the data honest.",
    };
  }

  const status = ["trusted", "verified", "exceptional"].includes(author.tier)
    ? "published"
    : "pending";
  const reviewId = nextId("r");

  store.reviews.push({
    id: reviewId,
    userId,
    productId: input.productId,
    shopId: input.shopId || product.shopId,
    rating: input.rating,
    outcome: input.outcome,
    title: input.title,
    body: input.body,
    durationUsed: input.durationUsed?.trim() || null,
    pricePaid: input.pricePaid?.trim() || null,
    deliveryDays: input.deliveryDays ?? null,
    deliveryCondition: input.deliveryCondition?.trim() || null,
    productUrl: input.productUrl?.trim() || null,
    disclosure: input.disclosure,
    status,
    createdAt: new Date().toISOString(),
    media: input.imageUrls.filter(Boolean).map((url, index) => ({
      id: `${reviewId}-m${index + 1}`,
      reviewId,
      type: url.endsWith(".mp4") ? "video" : "image",
      url,
    })),
    helpfulCount: 0,
    suspiciousCount: 0,
    commentCount: 0,
  });

  if (input.code?.code.trim() && tierRank(author.tier) >= 1) {
    store.codes.push({
      id: nextId("code"),
      shopId: input.shopId || product.shopId,
      productId: input.productId,
      code: input.code.code.trim().toUpperCase(),
      discount: input.code.discount.trim() || "Discount",
      expiresAt: input.code.expiresAt || null,
      sponsored: input.code.sponsored,
      ownerId: userId,
      createdAt: new Date().toISOString(),
      notes: null,
    });
  }

  refreshDerived(store);
  recordScoreSnapshot(store, author, "Review submitted");
  return { id: reviewId, status };
}

export function demoToggleReaction(
  reviewId: string,
  type: ReactionType,
  userId: string,
): void {
  const store = getStore();
  const review = store.reviews.find(
    (r) => r.id === reviewId && r.status === "published",
  );
  if (!review || review.userId === userId) return;

  const existing = store.reactions.find(
    (reaction) => reaction.reviewId === reviewId && reaction.userId === userId,
  );

  if (!existing) {
    store.reactions.push({
      id: nextId("x"),
      reviewId,
      userId,
      type,
      createdAt: new Date().toISOString(),
    });
  } else if (existing.type === type) {
    store.reactions = store.reactions.filter((r) => r.id !== existing.id);
  } else {
    existing.type = type;
  }

  refreshDerived(store);
  const author = store.profiles.find((profile) => profile.id === review.userId);
  if (author) recordScoreSnapshot(store, author, "Community reaction received");
}

export function demoAddComment(
  reviewId: string,
  body: string,
  userId: string,
): void {
  const store = getStore();
  const review = store.reviews.find(
    (r) => r.id === reviewId && r.status === "published",
  );
  if (!review || !body.trim()) return;

  store.comments.push({
    id: nextId("c"),
    reviewId,
    userId,
    body: body.trim(),
    status: "published",
    createdAt: new Date().toISOString(),
  });

  refreshDerived(store);
}

export function demoCreateCode(
  input: {
    shopId: string;
    productId: string | null;
    code: string;
    discount: string;
    expiresAt: string | null;
    sponsored: boolean;
    notes?: string | null;
  },
  userId: string,
): { id: string } | { error: string } {
  const store = getStore();
  const user = store.profiles.find((p) => p.id === userId);
  if (!user) return { error: "Sign in to share a code." };
  if (tierRank(user.tier) < 1) {
    return {
      error: "Contributor tier is needed to post codes. Post 3 approved reviews first.",
    };
  }
  if (!input.code.trim()) return { error: "Add the code text." };
  if (
    store.codes.some(
      (code) =>
        code.shopId === input.shopId &&
        code.code.toLowerCase() === input.code.trim().toLowerCase(),
    )
  ) {
    return { error: "That code is already on the board for this shop." };
  }

  const id = nextId("code");
  store.codes.push({
    id,
    shopId: input.shopId,
    productId: input.productId,
    code: input.code.trim().toUpperCase(),
    discount: input.discount.trim() || "Discount",
    expiresAt: input.expiresAt || null,
    sponsored: input.sponsored,
    ownerId: userId,
    createdAt: new Date().toISOString(),
    notes: input.notes?.trim() || null,
  });

  return { id };
}

export function demoVoteCode(
  codeId: string,
  worked: boolean,
  userId: string,
): void {
  const store = getStore();
  if (!store.codes.some((code) => code.id === codeId)) return;

  const existing = store.codeVotes.find(
    (vote) => vote.codeId === codeId && vote.userId === userId,
  );

  if (existing) {
    existing.worked = worked;
  } else {
    store.codeVotes.push({
      id: nextId("v"),
      codeId,
      userId,
      worked,
      createdAt: new Date().toISOString(),
    });
  }
}

export function demoModerateReview(
  reviewId: string,
  action: "publish" | "remove",
  moderatorId: string,
  note: string,
): void {
  const store = getStore();
  const review = store.reviews.find((r) => r.id === reviewId);
  if (!review) return;

  review.status = action === "publish" ? "published" : "removed";
  store.audit.push({
    id: nextId("a"),
    actorId: moderatorId,
    action: action === "publish" ? "review.approved" : "review.removed",
    targetType: "review",
    targetId: reviewId,
    note: note || (action === "publish" ? "Approved from the queue." : "Removed from the queue."),
    createdAt: new Date().toISOString(),
  });

  refreshDerived(store);
  const author = store.profiles.find((profile) => profile.id === review.userId);
  if (author) {
    recordScoreSnapshot(
      store,
      author,
      action === "publish" ? "Review approved" : "Review removed",
    );
  }
}

export function demoResolveReport(
  reportId: string,
  status: Exclude<ReportStatus, "open">,
  moderatorId: string,
  note: string,
  removeTarget = false,
): void {
  const store = getStore();
  const report = store.reports.find((r) => r.id === reportId);
  if (!report) return;

  report.status = status;
  report.resolvedAt = new Date().toISOString();
  report.resolutionNote = note || (status === "resolved" ? "Action taken." : "No violation found.");
  report.moderatorId = moderatorId;

  if (removeTarget) {
    if (report.targetType === "review") {
      const review = store.reviews.find((r) => r.id === report.targetId);
      if (review) review.status = "removed";
    }
    if (report.targetType === "comment") {
      const comment = store.comments.find((c) => c.id === report.targetId);
      if (comment) comment.status = "removed";
    }
    if (report.targetType === "code") {
      store.codes = store.codes.filter((c) => c.id !== report.targetId);
    }
  }

  store.audit.push({
    id: nextId("a"),
    actorId: moderatorId,
    action:
      status === "resolved"
        ? "report.resolved"
        : "report.dismissed",
    targetType: report.targetType,
    targetId: report.targetId,
    note: report.resolutionNote,
    createdAt: new Date().toISOString(),
  });

  refreshDerived(store);
}

export function demoCreateReport(
  input: {
    targetType: Report["targetType"];
    targetId: string;
    reason: string;
    detail: string;
  },
  userId: string,
): void {
  const store = getStore();
  store.reports.push({
    id: nextId("rep"),
    reporterId: userId,
    targetType: input.targetType,
    targetId: input.targetId,
    reason: input.reason,
    detail: input.detail,
    status: "open",
    createdAt: new Date().toISOString(),
  });
}

export function demoIsModerator(profile: Profile | null): boolean {
  return profile?.role === "moderator" || profile?.role === "admin";
}

export function demoRunManipulationScan(): { count: number } {
  const store = getStore();
  refreshDerived(store);
  const count = store.investigations
    .filter(
      (investigation) =>
        investigation.status === "open" ||
        investigation.status === "reviewing",
    )
    .reduce((sum, investigation) => sum + investigation.signals.length, 0);
  return { count };
}

// ---------------------------------------------------------------------------
// Phase 2: evidence, investigations, appeals and score adjustments
// ---------------------------------------------------------------------------

export function demoSubmitEvidence(
  input: NewEvidenceInput,
  userId: string,
): { id: string } | { error: string } {
  const store = getStore();
  const review = store.reviews.find((item) => item.id === input.reviewId);
  if (!review) return { error: "Choose one of your reviews." };
  if (review.userId !== userId) {
    return { error: "You can only attach evidence to your own review." };
  }
  if (review.status === "removed") {
    return { error: "That review has been removed." };
  }
  if (!input.title.trim()) return { error: "Give the evidence a short title." };
  if (!input.reference.trim() && !input.file) {
    return { error: "Add a reference, file name or private file." };
  }
  if (input.file) {
    const fileError = validateEvidenceFileMeta(input.file);
    if (fileError) return { error: fileError };
  }

  const id = nextId("ev");
  const now = new Date().toISOString();
  const fileName = input.file?.name ?? null;
  store.evidence.push({
    id,
    userId,
    reviewId: input.reviewId,
    category: input.category,
    title: input.title.trim().slice(0, 120),
    reference: input.reference.trim().slice(0, 300) || fileName || "",
    notes: input.notes.trim().slice(0, 1000),
    fileName,
    status: "submitted",
    verificationSource: "self_reported",
    verifiedBy: null,
    verifiedAt: null,
    createdAt: now,
    updatedAt: now,
    audit: [
      evidenceAudit(
        `${id}-a1`,
        userId,
        "evidence.submitted",
        "Evidence submitted by the reviewer.",
        now,
      ),
    ],
  });

  store.audit.push({
    id: nextId("a"),
    actorId: userId,
    action: "evidence.submitted",
    targetType: "evidence",
    targetId: id,
    note: `Submitted ${EVIDENCE_STATUS_META.submitted.label.toLowerCase()} evidence for review ${input.reviewId}.`,
    createdAt: now,
  });

  refreshDerived(store);
  const profile = store.profiles.find((item) => item.id === userId);
  if (profile) recordScoreSnapshot(store, profile, "Evidence submitted");
  return { id };
}

export function demoReviewEvidence(
  evidenceId: string,
  action: "verify" | "reject" | "needs_info" | "under_review",
  moderatorId: string,
  note: string,
): { error?: string } {
  const store = getStore();
  const record = store.evidence.find((item) => item.id === evidenceId);
  if (!record) return { error: "Evidence not found." };

  const statusMap: Record<
    typeof action,
    EvidenceStatus
  > = {
    verify: "verified",
    reject: "rejected",
    needs_info: "needs_info",
    under_review: "under_review",
  };
  const status = statusMap[action];
  const now = new Date().toISOString();
  record.status = status;
  record.updatedAt = now;
  record.verificationSource =
    action === "under_review" ? "self_reported" : "manual_moderator";
  if (action === "verify") {
    record.verifiedBy = moderatorId;
    record.verifiedAt = now;
  }
  record.audit.push(
    evidenceAudit(
      `${record.id}-a${record.audit.length + 1}`,
      moderatorId,
      `evidence.${action}`,
      note || EVIDENCE_STATUS_META[status].description,
      now,
    ),
  );

  store.audit.push({
    id: nextId("a"),
    actorId: moderatorId,
    action: `evidence.${action}`,
    targetType: "evidence",
    targetId: evidenceId,
    note:
      note ||
      `Evidence marked ${EVIDENCE_STATUS_META[status].label.toLowerCase()}.`,
    createdAt: now,
  });

  refreshDerived(store);
  const profile = store.profiles.find((item) => item.id === record.userId);
  if (profile) recordScoreSnapshot(store, profile, `Evidence ${status.replace("_", " ")}`);
  return {};
}

export function demoUpdateInvestigation(
  investigationId: string,
  status: InvestigationStatus,
  moderatorId: string,
  note: string,
  outcome?: string,
): { error?: string } {
  const store = getStore();
  const investigation = store.investigations.find(
    (item) => item.id === investigationId,
  );
  if (!investigation) return { error: "Investigation not found." };

  investigation.status = status;
  investigation.assignedTo = moderatorId;
  investigation.updatedAt = new Date().toISOString();
  if (outcome !== undefined) investigation.outcome = outcome;
  if (note.trim()) {
    investigation.notes.push({
      id: nextId("inv-note"),
      actorId: moderatorId,
      note: note.trim().slice(0, 1000),
      createdAt: investigation.updatedAt,
    });
  }

  store.audit.push({
    id: nextId("a"),
    actorId: moderatorId,
    action: `investigation.${status}`,
    targetType: "investigation",
    targetId: investigationId,
    note: note || `Investigation marked ${status}. No automatic penalty applied.`,
    createdAt: investigation.updatedAt,
  });

  refreshDerived(store);
  const profile = store.profiles.find(
    (item) => item.id === investigation.subjectId,
  );
  if (profile) recordScoreSnapshot(store, profile, `Investigation ${status}`);
  return {};
}

export function demoSubmitAppeal(
  investigationId: string,
  message: string,
  userId: string,
): { id: string } | { error: string } {
  const store = getStore();
  const investigation = store.investigations.find(
    (item) => item.id === investigationId,
  );
  if (!investigation) return { error: "Investigation not found." };
  if (investigation.subjectId !== userId) {
    return { error: "You can only appeal an investigation about your own account." };
  }
  if (message.trim().length < 20) {
    return { error: "Explain your appeal in at least 20 characters." };
  }
  if (
    store.appeals.some(
      (appeal) =>
        appeal.investigationId === investigationId && appeal.status === "open",
    )
  ) {
    return { error: "You already have an open appeal for this investigation." };
  }

  const id = nextId("ap");
  const now = new Date().toISOString();
  store.appeals.push({
    id,
    investigationId,
    userId,
    message: message.trim().slice(0, 2000),
    status: "open",
    response: null,
    moderatorId: null,
    createdAt: now,
    resolvedAt: null,
  });
  investigation.appealId = id;
  investigation.updatedAt = now;

  store.audit.push({
    id: nextId("a"),
    actorId: userId,
    action: "appeal.received",
    targetType: "appeal",
    targetId: id,
    note: "Reviewer submitted an appeal. A moderator will review it.",
    createdAt: now,
  });

  return { id };
}

export function demoResolveAppeal(
  appealId: string,
  status: Exclude<AppealStatus, "open">,
  moderatorId: string,
  response: string,
): { error?: string } {
  const store = getStore();
  const appeal = store.appeals.find((item) => item.id === appealId);
  if (!appeal) return { error: "Appeal not found." };

  const now = new Date().toISOString();
  appeal.status = status;
  appeal.response = response.trim().slice(0, 2000);
  appeal.moderatorId = moderatorId;
  appeal.resolvedAt = now;

  const investigation = store.investigations.find(
    (item) => item.id === appeal.investigationId,
  );
  if (investigation) {
    if (status === "overturned") {
      investigation.status = "dismissed";
      investigation.outcome = "Appeal overturned the investigation";
    } else if (status === "upheld") {
      investigation.status = "resolved";
      investigation.outcome = "Appeal reviewed; investigation upheld";
    }
    investigation.updatedAt = now;
    investigation.notes.push({
      id: nextId("inv-note"),
      actorId: moderatorId,
      note: `Appeal ${status}. ${response.trim()}`.trim(),
      createdAt: now,
    });
  }

  store.audit.push({
    id: nextId("a"),
    actorId: moderatorId,
    action: `appeal.${status}`,
    targetType: "appeal",
    targetId: appealId,
    note: response || `Appeal ${status}.`,
    createdAt: now,
  });

  refreshDerived(store);
  const profile = store.profiles.find((item) => item.id === appeal.userId);
  if (profile) recordScoreSnapshot(store, profile, `Appeal ${status}`);
  return {};
}

export function demoAdjustScore(
  userId: string,
  points: number,
  reason: string,
  moderatorId: string,
): { error?: string } {
  const store = getStore();
  const profile = store.profiles.find((item) => item.id === userId);
  const moderator = store.profiles.find((item) => item.id === moderatorId);
  if (!profile || !moderator) return { error: "Account not found." };
  if (!Number.isInteger(points) || points === 0) {
    return { error: "Enter a whole number of points (positive or negative)." };
  }
  if (Math.abs(points) > 10) {
    return { error: "A single manual adjustment is capped at ±10 points." };
  }
  if (reason.trim().length < 8) {
    return { error: "Add a clear reason. It is shown in the audit log." };
  }

  const existing = store.scoreAdjustments
    .filter((adjustment) => adjustment.userId === userId)
    .reduce((sum, adjustment) => sum + adjustment.points, 0);
  if (existing + points > 10 || existing + points < -10) {
    return {
      error: "Total manual adjustments for this account are capped at ±10 points.",
    };
  }

  const scoreBefore = profile.trustScore;
  const record: ScoreAdjustmentRecord = {
    id: nextId("adj"),
    userId,
    user: profile,
    moderatorId,
    moderator,
    points,
    reason: reason.trim().slice(0, 500),
    scoreBefore,
    scoreAfter: scoreBefore,
    createdAt: new Date().toISOString(),
  };
  store.scoreAdjustments.push(record);

  refreshDerived(store);
  record.scoreAfter = profile.trustScore;

  store.audit.push({
    id: nextId("a"),
    actorId: moderatorId,
    action: "score.adjusted",
    targetType: "user",
    targetId: userId,
    note: `${points > 0 ? "+" : ""}${points} manual adjustment. Reason: ${record.reason}`,
    createdAt: record.createdAt,
  });

  recordScoreSnapshot(store, profile, `Manual adjustment: ${record.reason}`, "manual");
  return {};
}

export function demoGetAccountBehaviour(userId: string): AccountBehaviour | null {
  const store = getStore();
  const profile = store.profiles.find((item) => item.id === userId);
  if (!profile) return null;
  return accountBehaviour(store, profile);
}
