export type Tier = "new" | "contributor" | "trusted" | "verified";
export type Outcome = "worked" | "partly" | "did-not-work" | "looks-fake";

const TIER_LABEL: Record<Tier, string> = { new: "New", contributor: "Contributor", trusted: "Trusted", verified: "Verified reviewer" };
const OUTCOME_LABEL: Record<Outcome, string> = { worked: "Worked", partly: "Partly worked", "did-not-work": "Didn’t work", "looks-fake": "Looks fake" };

export function TierBadge({ tier, size = 24 }: { tier: Tier; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/badges/tier-${tier}.svg`} width={size} height={size} alt={TIER_LABEL[tier]} title={TIER_LABEL[tier]} />;
}

export function OutcomeIcon({ outcome, size = 20, withLabel = false }: { outcome: Outcome; size?: number; withLabel?: boolean }) {
  return (
    <span className="pf-outcome">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/badges/outcome-${outcome}.svg`} width={size} height={size} alt={withLabel ? "" : OUTCOME_LABEL[outcome]} />
      {withLabel && <span>{OUTCOME_LABEL[outcome]}</span>}
    </span>
  );
}
