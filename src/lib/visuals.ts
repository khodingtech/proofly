import type { Outcome, Tier } from "./types";

/**
 * Maps the domain vocabulary to the visuals-kit badge vocabulary.
 * The kit ships four badge files; "exceptional" uses the verified badge.
 */
export type VisualTier = "new" | "contributor" | "trusted" | "verified";
export type VisualOutcome =
  | "worked"
  | "partly"
  | "did-not-work"
  | "looks-fake";

const TIER: Record<Tier, VisualTier> = {
  new: "new",
  contributor: "contributor",
  trusted: "trusted",
  verified: "verified",
  exceptional: "verified",
};

const OUTCOME: Record<Outcome, VisualOutcome> = {
  worked: "worked",
  partly: "partly",
  didnt_work: "did-not-work",
  looks_fake: "looks-fake",
};

export function visualTier(tier: Tier): VisualTier {
  return TIER[tier] ?? "new";
}

export function visualOutcome(outcome: Outcome): VisualOutcome {
  return OUTCOME[outcome] ?? "partly";
}
