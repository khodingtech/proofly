import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EVIDENCE_MAX_BYTES,
  sniffEvidenceMime,
  validateEvidenceFile,
  validateEvidenceFileMeta,
} from "../src/lib/evidence";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WEBP = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);

test("sniffEvidenceMime recognises the supported formats", () => {
  assert.equal(sniffEvidenceMime(JPEG), "image/jpeg");
  assert.equal(sniffEvidenceMime(PNG), "image/png");
  assert.equal(sniffEvidenceMime(WEBP), "image/webp");
  assert.equal(sniffEvidenceMime(PDF), "application/pdf");
});

test("sniffEvidenceMime rejects arbitrary content", () => {
  assert.equal(sniffEvidenceMime(new TextEncoder().encode("not a file")), null);
  assert.equal(sniffEvidenceMime(new Uint8Array([0x4d, 0x5a])), null);
});

test("evidence metadata checks size, type and extension", () => {
  assert.equal(
    validateEvidenceFileMeta({ name: "receipt.pdf", size: 1000, type: "application/pdf" }),
    null,
  );
  assert.equal(
    validateEvidenceFileMeta({ name: "receipt.pdf", size: 1000, type: "" }),
    null,
    "empty browser MIME falls back to the extension",
  );
  assert.match(
    validateEvidenceFileMeta({
      name: "receipt.exe",
      size: 1000,
      type: "application/octet-stream",
    }) ?? "",
    /JPEG, PNG, WebP or PDF/,
  );
  assert.match(
    validateEvidenceFileMeta({
      name: "huge.pdf",
      size: EVIDENCE_MAX_BYTES + 1,
      type: "application/pdf",
    }) ?? "",
    /20 MB/,
  );
});

test("validateEvidenceFile trusts magic bytes, not the declared MIME", async () => {
  const valid = await validateEvidenceFile(
    new File([JPEG], "photo.jpg", { type: "image/jpeg" }),
  );
  assert.deepEqual(valid, { ok: true, mime: "image/jpeg" });

  const disguised = await validateEvidenceFile(
    new File([new TextEncoder().encode("<?php echo 1; ?>")], "photo.png", {
      type: "image/png",
    }),
  );
  assert.equal(disguised.ok, false);
  if (!disguised.ok) assert.match(disguised.error, /do not look like/i);
});
