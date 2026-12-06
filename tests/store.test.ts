import { test } from "node:test";
import assert from "node:assert/strict";
import {
  demoAdjustScore,
  demoDashboard,
  demoGetAccountBehaviour,
  demoIsModerator,
  demoModeration,
  demoReviewEvidence,
  demoRunManipulationScan,
  demoSessionProfile,
  demoSubmitAppeal,
  demoSubmitEvidence,
  demoUpdateInvestigation,
} from "../src/lib/store";

test("only moderators and admins can moderate", () => {
  const moderator = demoSessionProfile();
  assert.equal(moderator.id, "u1");
  assert.equal(demoIsModerator(moderator), true);
  assert.equal(
    demoIsModerator({ ...moderator, role: "user" }),
    false,
  );
  assert.equal(demoIsModerator(null), false);
});

test("evidence can only be attached to your own live review", () => {
  const other = demoSubmitEvidence(
    {
      reviewId: "r1",
      category: "receipt",
      title: "Someone else's receipt",
      reference: "ORD-0001",
      notes: "",
    },
    "u1",
  );
  assert.ok("error" in other && /own review/i.test(other.error));

  const missing = demoSubmitEvidence(
    {
      reviewId: "does-not-exist",
      category: "receipt",
      title: "Missing review",
      reference: "ORD-0002",
      notes: "",
    },
    "u1",
  );
  assert.ok("error" in missing);

  const accepted = demoSubmitEvidence(
    {
      reviewId: "r11",
      category: "order_confirmation",
      title: "Order confirmation for the scalp oil",
      reference: "ORD-998877",
      notes: "Submitted through the automated test suite.",
    },
    "u1",
  );
  assert.ok("id" in accepted, JSON.stringify(accepted));
  if (!("id" in accepted)) return;

  const dashboard = demoDashboard("u1");
  assert.ok(dashboard);
  const record = dashboard.evidence.find((item) => item.id === accepted.id);
  assert.ok(record);
  assert.equal(record.status, "submitted");
  assert.equal(record.verificationSource, "self_reported");
  assert.equal(record.audit.length, 1);
  assert.equal(record.audit[0].action, "evidence.submitted");
});

test("moderator verification changes status, source and audit history", () => {
  const submitted = demoSubmitEvidence(
    {
      reviewId: "r12",
      category: "receipt",
      title: "Receipt for the vitamin C serum",
      reference: "RCPT-445566",
      notes: "",
    },
    "u1",
  );
  assert.ok("id" in submitted);
  if (!("id" in submitted)) return;

  const result = demoReviewEvidence(
    submitted.id,
    "verify",
    "u1",
    "Compared the order number with the review details.",
  );
  assert.equal(result.error, undefined);

  const dashboard = demoDashboard("u1");
  assert.ok(dashboard);
  const record = dashboard.evidence.find((item) => item.id === submitted.id);
  assert.ok(record);
  assert.equal(record.status, "verified");
  assert.equal(record.verificationSource, "manual_moderator");
  assert.equal(record.verifiedBy, "u1");
  assert.ok(record.verifiedAt);
  assert.equal(record.audit.length, 2);
  assert.equal(record.audit[1].action, "evidence.verify");

  const missing = demoReviewEvidence("nope", "verify", "u1", "note");
  assert.ok(missing.error);
});

test("manual score adjustments are capped, reasoned and audited", () => {
  const tooLarge = demoAdjustScore("u2", 11, "This reason is long enough.", "u1");
  assert.ok(tooLarge.error);

  const noReason = demoAdjustScore("u2", 2, "short", "u1");
  assert.ok(noReason.error);

  const first = demoAdjustScore(
    "u2",
    10,
    "Correcting a documented verification error after manual review.",
    "u1",
  );
  assert.equal(first.error, undefined);

  const overCap = demoAdjustScore(
    "u2",
    1,
    "This would exceed the total manual adjustment cap.",
    "u1",
  );
  assert.ok(overCap.error && /capped/i.test(overCap.error));

  const moderation = demoModeration();
  const adjustment = moderation.scoreAdjustments.find(
    (item) =>
      item.userId === "u2" &&
      item.points === 10 &&
      /documented verification error/i.test(item.reason),
  );
  assert.ok(adjustment);
  assert.equal(adjustment.moderatorId, "u1");
  assert.ok(adjustment.scoreAfter >= 0 && adjustment.scoreAfter <= 100);
  assert.ok(
    moderation.actionHistory.some(
      (event) =>
        event.action === "score.adjusted" && event.targetId === "u2",
    ),
    "score changes appear in the action history",
  );
});

test("appeals belong to the investigated account and need a real explanation", () => {
  const wrongUser = demoSubmitAppeal(
    "inv2",
    "This investigation is about another account, not mine.",
    "u1",
  );
  assert.ok("error" in wrongUser && /own account/i.test(wrongUser.error));

  const tooShort = demoSubmitAppeal("inv1", "Too short", "u2");
  assert.ok("error" in tooShort && /20 characters/i.test(tooShort.error));

  const accepted = demoSubmitAppeal(
    "inv1",
    "I can send the order confirmations for each of these purchases this week.",
    "u2",
  );
  assert.ok("id" in accepted, JSON.stringify(accepted));
  if (!("id" in accepted)) return;

  const again = demoSubmitAppeal(
    "inv1",
    "I already appealed this and the first appeal should still be open.",
    "u2",
  );
  assert.ok("error" in again && /already have an open appeal/i.test(again.error));
});

test("the detection scan can be re-run without changing a score", () => {
  const before = demoModeration();
  const scoreBefore = before.accounts.map((account) => ({
    id: account.profile.id,
    score: account.profile.trustScore,
  }));

  const result = demoRunManipulationScan();
  assert.ok(Number.isInteger(result.count) && result.count >= 0);

  const after = demoModeration();
  const scoreAfter = new Map(
    after.accounts.map((account) => [account.profile.id, account.profile.trustScore]),
  );
  for (const account of scoreBefore) {
    assert.equal(scoreAfter.get(account.id), account.score, account.id);
  }
});

test("investigations record a moderator note and an audit entry without a penalty", () => {
  const before = demoGetAccountBehaviour("u5");
  assert.ok(before);
  const scoreBefore = before.profile.trustScore;

  const result = demoUpdateInvestigation(
    "inv2",
    "resolved",
    "u1",
    "Checked the timestamps and asked for context. No confirmed manipulation found.",
    "No manipulation found",
  );
  assert.equal(result.error, undefined);

  const moderation = demoModeration();
  const resolvedEvent = moderation.actionHistory.find(
    (event) =>
      event.action === "investigation.resolved" && event.targetId === "inv2",
  );
  assert.ok(resolvedEvent, "resolution is written to the action history");
  assert.match(resolvedEvent.note, /checked the timestamps/i);

  const account = moderation.accounts.find((item) => item.profile.id === "u5");
  assert.ok(account);

  const after = demoGetAccountBehaviour("u5");
  assert.ok(after);
  assert.equal(after.profile.trustScore, scoreBefore, "resolving an investigation is not a penalty");
});
