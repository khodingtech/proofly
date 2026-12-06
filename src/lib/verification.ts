import type { EvidenceCategory, VerificationSource } from "./types";

/**
 * External verification provider interface.
 *
 * This is an integration seam, not a working integration. Proofly ships with
 * NO_PROVIDER connected. The UI must label provider-sourced evidence clearly
 * and must never claim that evidence was independently verified when no
 * provider returned a result.
 *
 * To integrate a real provider later:
 *   1. Implement VerificationProvider in a server-only module.
 *   2. Read credentials from server environment variables only.
 *   3. Return `unavailable` when the provider cannot answer. Never guess.
 *   4. Store the provider reference and raw outcome in the evidence audit.
 */

export type VerificationOutcome =
  | "matched"
  | "not_matched"
  | "needs_info"
  | "unavailable";

export interface VerificationRequest {
  evidenceId: string;
  category: EvidenceCategory;
  /** Private reference or provider-safe token. Never log raw card data. */
  reference: string;
  reviewTitle: string;
}

export interface VerificationResult {
  outcome: VerificationOutcome;
  source: VerificationSource;
  /** Plain-language explanation shown to moderators. */
  message: string;
  /** Provider name and external reference, when one actually responded. */
  provider?: string;
  providerReference?: string;
}

export interface VerificationProvider {
  id: string;
  label: string;
  isConfigured(): boolean;
  verify(request: VerificationRequest): Promise<VerificationResult>;
}

export const NO_PROVIDER: VerificationProvider = {
  id: "none",
  label: "No external provider connected",
  isConfigured: () => false,
  async verify() {
    return {
      outcome: "unavailable",
      source: "provider_interface",
      message:
        "No external verification provider is configured. This evidence must be checked by a moderator or left unverified.",
    };
  },
};

export function isVerifiedOutcome(result: VerificationResult): boolean {
  return result.outcome === "matched";
}
