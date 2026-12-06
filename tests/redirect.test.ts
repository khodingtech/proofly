import { test } from "node:test";
import assert from "node:assert/strict";
import { safeInternalPath } from "../src/lib/redirect";

test("safeInternalPath keeps ordinary internal paths", () => {
  assert.equal(safeInternalPath("/dashboard"), "/dashboard");
  assert.equal(safeInternalPath("/reviews?q=shoe#top"), "/reviews?q=shoe#top");
  assert.equal(safeInternalPath(""), "/");
  assert.equal(safeInternalPath("dashboard"), "/");
});

test("safeInternalPath blocks open-redirect tricks", () => {
  for (const value of [
    "//evil.example",
    "https://evil.example",
    "http://evil.example",
    "/\\evil.example",
    "/%0d%0aLocation:%20https://evil.example",
    "/\tevil",
  ]) {
    assert.equal(safeInternalPath(value, "/dashboard"), "/dashboard", value);
  }
});
