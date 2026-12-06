/**
 * Evidence file rules shared by the demo store, server actions and the
 * Supabase adapter. Keep these in sync with the `evidence-private` bucket in
 * supabase/migrations/0005_trust_intelligence.sql.
 */

export const EVIDENCE_MAX_BYTES = 20 * 1024 * 1024;

export const EVIDENCE_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export type EvidenceMime = (typeof EVIDENCE_ALLOWED_MIME_TYPES)[number];

const EXTENSION_MIME: Record<string, EvidenceMime> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};

export function isAllowedEvidenceMime(value: string): value is EvidenceMime {
  return (EVIDENCE_ALLOWED_MIME_TYPES as readonly string[]).includes(value);
}

function extensionOf(name: string) {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

/**
 * Cheap, synchronous checks that can run before a file is read. Browsers can
 * report an empty `type`, so the extension is used as a fallback.
 */
export function validateEvidenceFileMeta(file: {
  name: string;
  size: number;
  type: string;
}): string | null {
  if (!file.size || file.size <= 0) {
    return "Choose a file to upload.";
  }
  if (file.size > EVIDENCE_MAX_BYTES) {
    return "Keep the file under 20 MB.";
  }
  const declared = file.type.toLowerCase();
  const fromExtension = EXTENSION_MIME[extensionOf(file.name)];
  if (!isAllowedEvidenceMime(declared) && !fromExtension) {
    return "Upload a JPEG, PNG, WebP or PDF file.";
  }
  return null;
}

/**
 * Detect the real file type from its magic bytes. This stops a client from
 * uploading arbitrary content with an image MIME type.
 */
export function sniffEvidenceMime(bytes: Uint8Array): EvidenceMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  if (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "application/pdf";
  }
  return null;
}

export type EvidenceFileCheck =
  | { ok: true; mime: EvidenceMime }
  | { ok: false; error: string };

/**
 * Validate size, declared type and the actual magic bytes. The detected MIME
 * type is returned so callers upload the file with the correct content type
 * instead of trusting the browser.
 */
export async function validateEvidenceFile(
  file: File,
): Promise<EvidenceFileCheck> {
  const metaError = validateEvidenceFileMeta(file);
  if (metaError) return { ok: false, error: metaError };

  let head: Uint8Array;
  try {
    head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  } catch {
    return { ok: false, error: "The file could not be read. Try another file." };
  }

  const mime = sniffEvidenceMime(head);
  if (!mime) {
    return {
      ok: false,
      error: "The file contents do not look like a supported image or PDF.",
    };
  }
  return { ok: true, mime };
}
