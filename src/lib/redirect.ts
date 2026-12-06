/**
 * Normalise a user-supplied "next" path so it can only point at this site.
 * Rejects protocol-relative URLs, backslash tricks, control characters and
 * anything that resolves to a different origin.
 */
export function safeInternalPath(value: string, fallback = "/"): string {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.includes("\\")) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return fallback;

  try {
    const base = "https://proofly.invalid";
    const url = new URL(trimmed, base);
    if (url.origin !== base) return fallback;

    // Percent-encoded CR/LF or backslashes can survive URL parsing. Decode the
    // path and query once more and reject anything that is not a plain path.
    const decoded = decodeURIComponent(`${url.pathname}${url.search}`);
    if (decoded.includes("\\") || /[\u0000-\u001f\u007f]/.test(decoded)) {
      return fallback;
    }
    if (decoded.startsWith("//")) return fallback;

    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
