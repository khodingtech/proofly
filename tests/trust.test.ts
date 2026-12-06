import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeTrust,
  deriveTier,
  TIER_ORDER,
  TRUST_DIMENSION_META,
  TRUST_WEIGHTS,
  tierRequirements,
} from "../src/lib/trust";
import type {
  EvidenceRecord,
  Profile,
  Reaction,
  Review,
} from "../src/lib/types";

const NOW = new Date("2026-12-05T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;

function daysAgo(days: number) {
  return new Date(NOW.getTime() - days * DAY).toISOString();
}

function profile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: "test-user",
    displayName: "Test Reviewer",
    handle: "test-reviewer",
    role: "user",
    bio: "I test products carefully and write down what actually happened.",
    joinedAt: daysAgo(200),
    avatarUrl: "/brand/proofly-icon.svg",
    humanApproved: true,
    trustScore: 0,
    tier: "new",
    ...overrides,
  };
}

let reviewCounter = 0;
function review(overrides: Partial<Review> = {}): Review {
  reviewCounter += 1;
  const id = `r${reviewCounter}`;
  return {
    id,
    userId: "test-user",
    productId: `p${reviewCounter % 3}`,
    shopId: "s1",
    rating: (reviewCounter % 5) + 1,
    outcome: "worked",
    title: `A detailed review number ${reviewCounter}`,
    body: "I used this product every day for six weeks. ".repeat(20),
    durationUsed: "6 weeks",
    pricePaid: "R299",
    deliveryDays: 3,
    deliveryCondition: "Arrived sealed and undamaged",
    productUrl: null,
    disclosure: true,
    status: "published",
    createdAt: daysAgo(120 - reviewCounter * 8),
    media: [],
    helpfulCount: 0,
    suspiciousCount: 0,
    commentCount: 0,
    ...overrides,
  };
}

function evidence(
  reviewId: string,
  status: EvidenceRecord["status"] = "verified",
  category: EvidenceRecord["category"] = "receipt",
): EvidenceRecord {
  return {
    id: `ev-${reviewId}-${status}-${category}`,
    userId: "test-user",
    reviewId,
    category,
    title: "Private receipt",
    reference: "ORD-123456",
    notes: "",
    status,
    verificationSource: status === "verified" ? "manual_moderator" : "self_reported",
    createdAt: daysAgo(20),
    updatedAt: daysAgo(20),
    audit: [],
  };
}

function reaction(
  reviewId: string,
  userId: string,
  type: Reaction["type"] = "helpful",
): Reaction {
  return { id: `x-${reviewId}-${userId}`, reviewId, userId, type };
}

test("trust weights cover five dimensions and sum to 1", () => {
  const keys = Object.keys(TRUST_WEIGHTS) as Array<keyof typeof TRUST_WEIGHTS>;
  assert.equal(keys.length, 5);
  const sum = keys.reduce((total, key) => total + TRUST_WEIGHTS[key], 0);
  assert.ok(Math.abs(sum - 1) < 1e-9, `weights sum to ${sum}`);
  for (const key of keys) {
    assert.ok(TRUST_DIMENSION_META[key].label.length > 0);
  }
  assert.deepEqual(TIER_ORDER, [
    "new",
    "contributor",
    "trusted",
    "verified",
    "exceptional",
  ]);
});

test("a brand-new account is insufficient data, provisional and not treated as dishonest", () => {
  const result = computeTrust({
    profile: profile({
      joinedAt: daysAgo(0),
      handle: "",
      bio: "",
      avatarUrl: null,
      humanApproved: false,
    }),
    reviews: [],
    reactions: [],
    evidence: [],
    now: NOW,
  });

  assert.equal(result.status, "insufficient_data");
  assert.equal(result.tier, "new");
  assert.equal(result.confidence, 0);
  assert.equal(result.dimensions.length, 5);
  assert.ok(result.total >= 35 && result.total <= 55, `neutral-ish score, got ${result.total}`);
  assert.ok(
    /not enough activity|provisional/i.test(result.summary),
    result.summary,
  );
  assert.ok(
    result.recommendations.some((item) => /first review/i.test(item)),
    "new users are pointed at the first honest step",
  );
});

test("one review is provisional, not established", () => {
  const item = review({ createdAt: daysAgo(2) });
  const result = computeTrust({
    profile: profile({ joinedAt: daysAgo(10) }),
    reviews: [item],
    reactions: [],
    now: NOW,
  });
  assert.equal(result.status, "provisional");
  assert.ok(result.total > 0 && result.total <= 100);
});

test("verified evidence raises the score above identical unverified evidence", () => {
  const reviews = [review(), review(), review(), review()];
  const base = {
    profile: profile(),
    reviews,
    reactions: [reaction(reviews[0].id, "voter-a"), reaction(reviews[1].id, "voter-b")],
    now: NOW,
  };

  const none = computeTrust({ ...base, evidence: [] });
  const submitted = computeTrust({
    ...base,
    evidence: reviews.map((item) => evidence(item.id, "submitted")),
  });
  const verified = computeTrust({
    ...base,
    evidence: reviews.map((item) => evidence(item.id, "verified")),
  });

  assert.ok(verified.total > submitted.total, "verification adds weight");
  assert.ok(submitted.total >= none.total, "submitting evidence never penalises");
  assert.equal(verified.verifiedEvidenceCount, 4);
});

test("missing evidence is never described as dishonesty", () => {
  const item = review();
  const result = computeTrust({
    profile: profile(),
    reviews: [item],
    reactions: [],
    evidence: [],
    now: NOW,
  });
  const text = [result.summary, ...result.recommendations].join(" ").toLowerCase();
  assert.ok(!text.includes("fake"), text);
  assert.ok(!text.includes("dishonest"), text);
});

test("manual adjustments are capped at ten points in either direction", () => {
  const reviews = [review(), review(), review()];
  const base = {
    profile: profile(),
    reviews,
    reactions: [],
    evidence: [],
    now: NOW,
  };
  const plain = computeTrust(base);
  const padded = computeTrust({
    ...base,
    manualAdjustments: [
      {
        id: "m1",
        points: 25,
        reason: "Test adjustment",
        createdAt: daysAgo(1),
      },
    ],
  });
  const negative = computeTrust({
    ...base,
    manualAdjustments: [
      {
        id: "m2",
        points: -25,
        reason: "Test adjustment",
        createdAt: daysAgo(1),
      },
    ],
  });

  assert.equal(padded.manualAdjustment, 10);
  assert.equal(negative.manualAdjustment, -10);
  assert.ok(padded.total <= plain.total + 10);
  assert.ok(negative.total >= plain.total - 10);
});

test("risk investigations do not change the public score", () => {
  const reviews = [review(), review(), review()];
  const base = {
    profile: profile(),
    reviews,
    reactions: [],
    evidence: [],
    now: NOW,
  };
  const clean = computeTrust(base);
  const flagged = computeTrust({
    ...base,
    investigations: [
      {
        status: "open",
        outcome: null,
        riskLevel: "critical",
      },
    ],
  });
  assert.equal(flagged.total, clean.total);
  assert.equal(flagged.status, clean.status);
});

test("tier gates require real activity, evidence and standing", () => {
  assert.equal(deriveTier(29, 100, 1000, true, 100, 0), "new");
  assert.equal(deriveTier(30, 2, 7), "new", "needs 3 reviews");
  assert.equal(deriveTier(30, 3, 7), "contributor");
  assert.equal(deriveTier(55, 6, 30, false, 1), "trusted");
  assert.equal(deriveTier(75, 10, 60, false, 3), "trusted", "human check required");
  assert.equal(deriveTier(75, 10, 60, true, 3), "verified");
  assert.equal(deriveTier(90, 20, 180, true, 8, 1), "verified", "violation blocks exceptional");
  assert.equal(deriveTier(90, 20, 180, true, 8, 0), "exceptional");
});

test("tier requirements explain what is still missing", () => {
  const requirements = tierRequirements({
    reviewCount: 4,
    accountAgeDays: 12,
    humanApproved: false,
    verifiedEvidenceCount: 0,
  });
  const trusted = requirements.trusted;
  assert.ok(trusted.some((item) => item.label === "Verified evidence" && !item.met));
  assert.ok(trusted.every((item) => typeof item.detail === "string" && item.detail.length > 0));
});

test("an established, evidenced account reaches a high, explainable score", () => {
  const reviews = Array.from({ length: 10 }, (_, index) =>
    review({ createdAt: daysAgo(180 - index * 14) }),
  );
  const reactions = reviews.flatMap((item, index) => [
    reaction(item.id, `voter-${index}-a`),
    reaction(item.id, `voter-${index}-b`),
  ]);
  const result = computeTrust({
    profile: profile({ joinedAt: daysAgo(240) }),
    reviews,
    reactions,
    evidence: reviews.map((item, index) =>
      evidence(
        item.id,
        "verified",
        (["receipt", "order_confirmation", "product_photo", "service_document"] as const)[
          index % 4
        ],
      ),
    ),
    now: NOW,
  });

  assert.equal(result.status, "established");
  assert.ok(result.total >= 75, `expected a strong score, got ${result.total}`);
  assert.equal(result.tier, "verified");
  assert.ok(result.confidence >= 45);
  assert.ok(result.positivePoints > 0);
  assert.ok(result.dimensions.every((dimension) => dimension.explanation.length > 20));
});
