import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isVerifiedOutcome,
  NO_PROVIDER,
} from "../src/lib/verification";

test("no external verification provider is connected by default", () => {
  assert.equal(NO_PROVIDER.isConfigured(), false);
  assert.match(NO_PROVIDER.label, /no external provider/i);
});

test("the unconfigured provider never fabricates a verified result", async () => {
  const result = await NO_PROVIDER.verify({
    evidenceId: "ev-test",
    category: "receipt",
    reference: "ORD-123",
    reviewTitle: "Test review",
  });

  assert.equal(result.outcome, "unavailable");
  assert.equal(result.source, "provider_interface");
  assert.equal(isVerifiedOutcome(result), false);
  assert.match(result.message, /must be checked by a moderator|left unverified/i);
});
