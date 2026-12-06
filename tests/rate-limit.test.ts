import { test } from "node:test";
import assert from "node:assert/strict";
import {
  rateLimit,
  resetRateLimits,
  retryMessage,
} from "../src/lib/rate-limit";

test("rateLimit allows up to the limit and then blocks", () => {
  resetRateLimits();
  const now = 1_000_000;
  assert.equal(rateLimit("review:u1", 2, 60_000, now).ok, true);
  assert.equal(rateLimit("review:u1", 2, 60_000, now).ok, true);
  const blocked = rateLimit("review:u1", 2, 60_000, now);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
});

test("rateLimit resets after the window and keeps keys separate", () => {
  resetRateLimits();
  const now = 2_000_000;
  assert.equal(rateLimit("comment:u1", 1, 1000, now).ok, true);
  assert.equal(rateLimit("comment:u1", 1, 1000, now).ok, false);
  assert.equal(rateLimit("comment:u2", 1, 1000, now).ok, true);
  assert.equal(rateLimit("comment:u1", 1, 1000, now + 1001).ok, true);
});

test("retryMessage is human readable", () => {
  assert.match(retryMessage(30), /1 minute/);
  assert.match(retryMessage(120), /2 minutes/);
});
