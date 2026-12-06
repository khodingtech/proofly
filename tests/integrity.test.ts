import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deriveRiskLevel,
  detectRiskSignals,
  evidenceProgress,
  maskReference,
  textSimilarity,
} from "../src/lib/integrity";
import type {
  DetectionProfile,
  DetectionReaction,
  DetectionReview,
} from "../src/lib/integrity";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-05T12:00:00.000Z");

function daysAgo(days: number) {
  return new Date(NOW.getTime() - days * DAY).toISOString();
}

function profile(id: string, joinedAt = daysAgo(200)): DetectionProfile {
  return {
    id,
    displayName: `Account ${id}`,
    handle: `account-${id}`,
    joinedAt,
    bio: "I review products I bought myself.",
    avatarUrl: null,
  };
}

function review(
  id: string,
  userId: string,
  overrides: Partial<DetectionReview> = {},
): DetectionReview {
  return {
    id,
    userId,
    productId: `p-${id}`,
    productUrl: null,
    title: `Review ${id}`,
    body: "I bought this with my own money and used it for a month. ".repeat(5),
    status: "published",
    createdAt: daysAgo(30),
    ...overrides,
  };
}

function reaction(
  id: string,
  reviewId: string,
  userId: string,
  createdAt: string,
): DetectionReaction {
  return { id, reviewId, userId, type: "helpful", createdAt };
}

test("text similarity is high for copies and low for unrelated text", () => {
  const original =
    "The battery lasted four full days of heavy use and the case still felt solid after a month.";
  assert.equal(textSimilarity(original, original), 1);
  assert.ok(
    textSimilarity(original, original.replace("four", "4")) > 0.8,
    "small edits stay similar",
  );
  assert.ok(
    textSimilarity(original, "Delivery was late and the box arrived dented.") < 0.3,
  );
});

test("duplicate review text across accounts is flagged for both accounts", () => {
  const shared =
    "This exact paragraph was copied between two accounts so the detector should notice the overlap immediately and open a review.";
  const result = detectRiskSignals({
    profiles: [profile("a"), profile("b")],
    reviews: [
      review("ra", "a", { body: shared }),
      review("rb", "b", { body: shared }),
    ],
    reactions: [],
    now: NOW,
  });

  const a = result.find((item) => item.subjectId === "a");
  const b = result.find((item) => item.subjectId === "b");
  assert.ok(a?.signals.some((signal) => signal.type === "duplicate_content"));
  assert.ok(b?.signals.some((signal) => signal.type === "duplicate_content"));
});

test("three reactions inside an hour are treated as coordinated voting", () => {
  const reviewItem = review("r1", "author");
  const start = daysAgo(2);
  const result = detectRiskSignals({
    profiles: [profile("author"), profile("v1"), profile("v2"), profile("v3")],
    reviews: [reviewItem],
    reactions: [
      reaction("x1", "r1", "v1", start),
      reaction("x2", "r1", "v2", new Date(+new Date(start) + 10 * 60_000).toISOString()),
      reaction("x3", "r1", "v3", new Date(+new Date(start) + 20 * 60_000).toISOString()),
    ],
    now: NOW,
  });

  const voters = result.filter((item) =>
    item.signals.some((signal) => signal.type === "coordinated_voting"),
  );
  assert.equal(voters.length, 3);
});

test("a burst of reviews in 24 hours is flagged as unusual frequency", () => {
  const start = daysAgo(1);
  const reviews = [0, 1, 2, 3, 4].map((index) =>
    review(`f${index}`, "fast", {
      createdAt: new Date(+new Date(start) + index * 60 * 60 * 1000).toISOString(),
    }),
  );
  const result = detectRiskSignals({
    profiles: [profile("fast")],
    reviews,
    reactions: [],
    now: NOW,
  });
  const subject = result.find((item) => item.subjectId === "fast");
  assert.ok(subject?.signals.some((signal) => signal.type === "unusual_frequency"));
});

test("accounts that join together and review the same product are related-account signals", () => {
  const joined = daysAgo(40);
  const result = detectRiskSignals({
    profiles: [profile("a", joined), profile("b", new Date(+new Date(joined) + DAY).toISOString())],
    reviews: [
      review("ra", "a", { productId: "shared-product" }),
      review("rb", "b", { productId: "shared-product" }),
    ],
    reactions: [],
    now: NOW,
  });
  assert.ok(
    result.some((item) =>
      item.signals.some((signal) => signal.type === "related_accounts"),
    ),
  );
});

test("the same shop link in three reviews is a repeated-promotion signal", () => {
  const result = detectRiskSignals({
    profiles: [profile("promoter")],
    reviews: [
      review("l1", "promoter", { productUrl: "https://www.takealot.com/a" }),
      review("l2", "promoter", { productUrl: "https://takealot.com/b" }),
      review("l3", "promoter", { productUrl: "https://www.takealot.com/c" }),
    ],
    reactions: [],
    now: NOW,
  });
  assert.ok(
    result.some((item) =>
      item.signals.some((signal) => signal.type === "repeated_promotion"),
    ),
  );
});

test("risk levels map from accumulated signal weight", () => {
  assert.equal(deriveRiskLevel(0), "low");
  assert.equal(deriveRiskLevel(24), "low");
  assert.equal(deriveRiskLevel(25), "medium");
  assert.equal(deriveRiskLevel(49), "medium");
  assert.equal(deriveRiskLevel(50), "high");
  assert.equal(deriveRiskLevel(74), "high");
  assert.equal(deriveRiskLevel(75), "critical");
  assert.equal(deriveRiskLevel(150), "critical");
});

test("evidence progress counts verified and pending separately", () => {
  const progress = evidenceProgress([
    { status: "verified" },
    { status: "verified" },
    { status: "submitted" },
    { status: "under_review" },
    { status: "rejected" },
  ]);
  assert.deepEqual(progress, { total: 5, verified: 2, pending: 2, percent: 40 });
  assert.deepEqual(evidenceProgress([]), {
    total: 0,
    verified: 0,
    pending: 0,
    percent: 0,
  });
});

test("private references are masked before display", () => {
  assert.equal(maskReference(""), "No reference supplied");
  assert.equal(maskReference("1234"), "••••");
  assert.equal(maskReference("ORD-123456789"), "ORD-••••789");
  assert.ok(!maskReference("ORD-123456789").includes("123456"));
});
