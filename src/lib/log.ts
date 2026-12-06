/**
 * Server-side error logging. Never log tokens, cookies, passwords or full
 * evidence contents. The caller supplies a short, non-sensitive context label.
 */
export function logServerError(context: string, error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "Unknown error";
  // Keep the line structured enough to grep without dumping request data.
  console.error(`[proofly] ${context}: ${message}`);
}
