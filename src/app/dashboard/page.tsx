import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { canModerate, getDashboard, getSessionProfile } from "@/lib/db";
import {
  signOutAction,
  submitAppealAction,
  submitEvidenceAction,
} from "@/app/actions";
import { isSupabaseConfigured } from "@/lib/config";
import { TIER_COPY, TIER_ORDER } from "@/lib/trust";
import {
  EVIDENCE_CATEGORY_META,
  EVIDENCE_STATUS_META,
  RISK_LEVEL_META,
  VERIFICATION_SOURCE_META,
  maskReference,
} from "@/lib/integrity";
import { cn, formatDate, timeAgo } from "@/lib/format";
import type { EvidenceCategory } from "@/lib/types";
import { Avatar } from "@/components/avatar";
import { Logo } from "@/components/logo";
import { TrustBadge } from "@/components/trust-badge";
import { OutcomePill } from "@/components/outcome-pill";
import { CodeMini } from "@/components/code-mini";
import { EmptyState } from "@/components/empty-state";
import {
  EvidenceStatusBadge,
  RiskBadge,
  TrustStatusBadge,
} from "@/components/trust-badges";
import {
  CameraIcon,
  CheckIcon,
  ClockIcon,
  PlusIcon,
  ShieldIcon,
  SparkleIcon,
  TagIcon,
  ThumbsUpIcon,
} from "@/components/icons";

export const metadata: Metadata = {
  title: "Trust intelligence dashboard",
  description:
    "Your five-dimension Trust Intelligence score, evidence verification, score history, investigations and appeals.",
};

const TIERS = TIER_ORDER;
const THRESHOLDS: Record<string, number> = {
  new: 0,
  contributor: 30,
  trusted: 55,
  verified: 75,
  exceptional: 90,
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const query = await searchParams;
  const profile = await getSessionProfile();
  if (!profile) redirect("/login?next=/dashboard");

  const data = await getDashboard(profile.id);
  if (!data) notFound();

  const {
    breakdown,
    reviews,
    codes,
    badges,
    evidence,
    investigations,
    appeals,
    scoreHistory,
    scoreAdjustments,
  } = data;
  const score = breakdown.total;
  const nextTier = breakdown.nextTier;

  const evidenceError = first(query.evidenceError);
  const appealError = first(query.appealError);

  const dimensionTone = (value: number) =>
    value >= 75 ? "bg-forest" : value >= 50 ? "bg-amber-500" : "bg-rose-500";

  return (
    <div className="container-page py-10 md:py-14">
      {query.pending === "1" ? (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <ClockIcon className="mt-0.5 size-5 shrink-0" />
          <p>
            <span className="font-semibold">Your review is in the queue.</span>{" "}
            New accounts get a human check first, usually within 24 hours. You
            will see it below once approved.
          </p>
        </div>
      ) : null}

      {query.evidence === "1" ? (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-forest/20 bg-mint/70 p-4 text-sm text-forest">
          <CheckIcon className="mt-0.5 size-5 shrink-0" />
          <p>
            <span className="font-semibold">Evidence submitted privately.</span>{" "}
            A moderator will check it. Nothing is marked verified until a human
            has reviewed it.
          </p>
        </div>
      ) : null}

      {evidenceError ? (
        <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {evidenceError}
        </div>
      ) : null}

      {query.appeal === "1" ? (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-forest/20 bg-mint/70 p-4 text-sm text-forest">
          <CheckIcon className="mt-0.5 size-5 shrink-0" />
          <p>
            <span className="font-semibold">Appeal received.</span> A moderator
            will review it and respond in writing.
          </p>
        </div>
      ) : null}

      {appealError ? (
        <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {appealError}
        </div>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <Logo showWordmark={false} size="lg" className="hidden sm:inline-flex" />
          <div>
            <p className="eyebrow">Trust intelligence</p>
            <h1 className="mt-2 font-display text-4xl text-ink sm:text-5xl">
              Your dashboard
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/reviews/new" className="btn-primary text-xs">
            <PlusIcon className="size-4" />
            Post a review
          </Link>
          {canModerate(profile) ? (
            <Link href="/moderation" className="btn-secondary text-xs">
              <ShieldIcon className="size-4" />
              Intelligence centre
            </Link>
          ) : null}
          {isSupabaseConfigured ? (
            <form action={signOutAction}>
              <button type="submit" className="btn-secondary text-xs">
                Sign out
              </button>
            </form>
          ) : null}
        </div>
      </div>

      <div className="mt-7 grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="card p-6">
          <div className="flex flex-wrap items-center gap-4">
            <Avatar
              name={profile.displayName}
              size="lg"
              imageUrl={profile.avatarUrl}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl text-ink">
                  {profile.displayName}
                </h2>
                <TrustBadge tier={breakdown.tier} />
                <TrustStatusBadge status={breakdown.status} />
                {profile.role === "moderator" || profile.role === "admin" ? (
                  <span className="pill bg-ink text-cream ring-ink">
                    Moderator
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-ink/45">
                @{profile.handle} · joined {formatDate(profile.joinedAt)}
              </p>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-ink/60">
                {profile.bio}
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-5 sm:grid-cols-[150px_1fr] sm:items-center">
            <div
              className="relative mx-auto grid size-36 place-items-center rounded-full"
              style={{
                background: `conic-gradient(#0f6b45 ${score * 3.6}deg, #ece7db 0deg)`,
              }}
            >
              <div className="grid size-[8.2rem] place-items-center rounded-full bg-white">
                <div className="text-center">
                  <p className="font-display text-4xl leading-none text-ink">
                    {score}
                  </p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wide text-ink/40">
                    Trust Score
                  </p>
                  <p className="mt-1 text-[10px] font-semibold text-ink/35">
                    {breakdown.confidence}% confidence
                  </p>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ink">
                  {TIER_COPY[breakdown.tier].label}
                </span>
                <span className="text-ink/45">
                  {nextTier
                    ? `${Math.max(0, THRESHOLDS[nextTier.tier] - score)} points to ${nextTier.label}`
                    : "Top tier"}
                </span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-ink/5">
                <div
                  className="h-full rounded-full bg-forest"
                  style={{
                    width: `${Math.min(
                      100,
                      (score / (nextTier ? THRESHOLDS[nextTier.tier] : 100)) *
                        100,
                    )}%`,
                  }}
                />
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-ink/50">
                {breakdown.summary}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {TIERS.map((tier) => (
                  <span
                    key={tier}
                    className={cn(
                      "pill text-[10px]",
                      tier === breakdown.tier
                        ? "bg-forest text-white ring-forest"
                        : "bg-cream text-ink/40 ring-ink/10",
                    )}
                  >
                    {TIER_COPY[tier].label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-ink/10 pt-4 text-center sm:grid-cols-4">
            <div>
              <dt className="text-[10px] uppercase tracking-wide text-ink/40">
                Reviews
              </dt>
              <dd className="font-display text-2xl text-forest">
                {breakdown.reviewCount}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wide text-ink/40">
                Verified evidence
              </dt>
              <dd className="font-display text-2xl text-forest">
                {breakdown.verifiedEvidenceCount}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wide text-ink/40">
                Helpful
              </dt>
              <dd className="font-display text-2xl text-forest">
                {breakdown.helpful}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] uppercase tracking-wide text-ink/40">
                Suspicious
              </dt>
              <dd className="font-display text-2xl text-rose-700">
                {breakdown.suspicious}
              </dd>
            </div>
          </dl>

          {breakdown.manualAdjustment !== 0 ? (
            <p className="mt-4 rounded-xl bg-amber-50 p-3 text-[11px] font-medium text-amber-900">
              A manual moderator adjustment of{" "}
              {breakdown.manualAdjustment > 0 ? "+" : ""}
              {breakdown.manualAdjustment} points is included. Every manual
              adjustment is capped at ±10 and logged with a reason.
            </p>
          ) : null}
        </section>

        <section className="card p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl text-ink">
              Five dimensions
            </h2>
            <Link
              href="/#how-it-works"
              className="text-[11px] font-semibold text-forest link-underline"
            >
              How it works
            </Link>
          </div>
          <p className="mt-1 text-xs text-ink/45">
            Each dimension is scored 0–100, then combined by weight. Weights are
            published and configurable.
          </p>
          <div className="mt-5 space-y-4">
            {breakdown.dimensions.map((dimension) => (
              <div key={dimension.key}>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-ink/75">
                    {dimension.label}
                    <span className="ml-1.5 font-normal text-ink/35">
                      {Math.round(dimension.weight * 100)}%
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums text-ink/50">
                    {dimension.status === "insufficient"
                      ? "Not enough data"
                      : `${dimension.score}/100`}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-ink/5">
                  <div
                    className={cn(
                      "h-full rounded-full",
                      dimension.status === "insufficient"
                        ? "bg-ink/15"
                        : dimensionTone(dimension.score),
                    )}
                    style={{ width: `${dimension.score}%` }}
                  />
                </div>
                <p className="mt-1 text-[10px] leading-relaxed text-ink/40">
                  {dimension.explanation}
                </p>
                <ul className="mt-1.5 flex flex-wrap gap-1.5">
                  {dimension.signals.slice(0, 3).map((signal) => (
                    <li
                      key={signal}
                      className="rounded-full bg-cream px-2 py-0.5 text-[10px] text-ink/50 ring-1 ring-ink/5"
                    >
                      {signal}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
        <section className="card p-6">
          <h2 className="font-display text-2xl text-ink">What changed</h2>
          <p className="mt-1 text-xs text-ink/45">
            Score history is append-only. A lower score is explained, never
            silent.
          </p>
          <ol className="mt-4 space-y-3">
            {scoreHistory.slice(-8).reverse().map((snapshot) => (
              <li
                key={snapshot.id}
                className="flex items-start gap-3 rounded-xl border border-ink/10 bg-cream/50 p-3"
              >
                <span
                  className={cn(
                    "mt-0.5 grid size-9 shrink-0 place-items-center rounded-full text-[11px] font-bold",
                    snapshot.delta >= 0
                      ? "bg-mint text-forest"
                      : "bg-rose-50 text-rose-700",
                  )}
                >
                  {snapshot.delta > 0 ? "+" : ""}
                  {snapshot.delta}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-ink">
                      {snapshot.reason}
                    </p>
                    <span className="text-[10px] font-semibold tabular-nums text-ink/45">
                      {snapshot.score}/100
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-ink/40">
                    {formatDate(snapshot.createdAt)} ·{" "}
                    {TIER_COPY[snapshot.tier].label}
                    {snapshot.kind === "manual" ? " · manual adjustment" : ""}
                  </p>
                </div>
              </li>
            ))}
            {scoreHistory.length === 0 ? (
              <li className="text-xs text-ink/45">
                No score changes yet. Your first review starts the history.
              </li>
            ) : null}
          </ol>
        </section>

        <section className="card p-6">
          <h2 className="font-display text-2xl text-ink">
            Positive and negative adjustments
          </h2>
          <p className="mt-1 text-xs text-ink/45">
            These are the explanations behind the score. They are not a second
            score.
          </p>
          <div className="mt-4 space-y-2.5">
            {breakdown.adjustments.map((adjustment) => (
              <div
                key={adjustment.id}
                className="flex items-start gap-3 rounded-xl border border-ink/10 p-3"
              >
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
                    adjustment.points > 0
                      ? "bg-mint text-forest"
                      : adjustment.points < 0
                        ? "bg-rose-50 text-rose-700"
                        : "bg-ink/5 text-ink/55",
                  )}
                >
                  {adjustment.points > 0 ? "+" : ""}
                  {adjustment.points}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-ink">
                    {adjustment.label}
                    {adjustment.source === "manual" ? (
                      <span className="ml-1.5 rounded-full bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-800">
                        Manual
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-ink/45">
                    {adjustment.reason}
                  </p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-mint/50 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-forest/60">
                Positive signals
              </p>
              <p className="font-display text-2xl text-forest">
                +{breakdown.positivePoints}
              </p>
            </div>
            <div className="rounded-xl bg-rose-50 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-rose-700/60">
                Negative signals
              </p>
              <p className="font-display text-2xl text-rose-700">
                {breakdown.negativePoints}
              </p>
            </div>
          </div>
        </section>
      </div>

      <section id="evidence" className="mt-8 scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Private evidence vault</p>
            <h2 className="mt-1 font-display text-3xl text-ink">
              Evidence and verification
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink/55">
              Receipts and order references are private. They are visible only to
              you and moderators, never on your public review. Verification is a
              human check, not an automated claim.
            </p>
          </div>
          <div className="rounded-2xl border border-ink/10 bg-white px-4 py-3 text-right">
            <p className="text-[10px] font-bold uppercase tracking-wide text-ink/40">
              Verification progress
            </p>
            <p className="font-display text-2xl text-forest">
              {breakdown.verifiedEvidenceCount}/
              {evidence.length}
            </p>
            <div className="mt-1 h-1.5 w-32 overflow-hidden rounded-full bg-ink/5">
              <div
                className="h-full rounded-full bg-forest"
                style={{
                  width: `${
                    evidence.length === 0
                      ? 0
                      : Math.round(
                          (breakdown.verifiedEvidenceCount / evidence.length) *
                            100,
                        )
                  }%`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="card p-5">
            <h3 className="text-sm font-bold text-ink">Your evidence</h3>
            {evidence.length > 0 ? (
              <ul className="mt-3 space-y-3">
                {evidence.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-xl border border-ink/10 p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-ink">
                          {item.title}
                        </p>
                        <p className="mt-0.5 text-[10px] text-ink/45">
                          {EVIDENCE_CATEGORY_META[item.category].label} ·{" "}
                          {item.reviewTitle}
                        </p>
                      </div>
                      <EvidenceStatusBadge status={item.status} size="sm" />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] text-ink/45">
                      <span className="pill bg-cream text-ink/50 ring-ink/10">
                        Reference: {maskReference(item.reference)}
                      </span>
                      <span className="pill bg-cream text-ink/50 ring-ink/10">
                        {VERIFICATION_SOURCE_META[item.verificationSource].label}
                      </span>
                      <span className="pill bg-cream text-ink/50 ring-ink/10">
                        {item.audit.length} audit entr
                        {item.audit.length === 1 ? "y" : "ies"}
                      </span>
                    </div>
                    <p className="mt-2 text-[10px] leading-relaxed text-ink/40">
                      {EVIDENCE_STATUS_META[item.status].description}
                    </p>
                    {item.fileUrl ? (
                      <p className="mt-1.5 text-[10px]">
                        <a
                          href={item.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-semibold text-forest link-underline"
                        >
                          Open your private file (link expires in 5 minutes)
                        </a>
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-ink/15 p-4 text-xs leading-relaxed text-ink/50">
                No evidence yet. You can still review products. Evidence is
                optional and missing evidence is not treated as dishonesty.
              </p>
            )}
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-bold text-ink">Submit evidence</h3>
            <p className="mt-1 text-[11px] leading-relaxed text-ink/45">
              Attach it to one of your reviews. Use a reference, or upload a
              private file. In demo mode the file name is stored, not the file.
            </p>
            {reviews.length > 0 ? (
              <form
                action={submitEvidenceAction}
                className="mt-4 space-y-3"
              >
                <label className="block text-[11px] font-semibold text-ink/60">
                  Review
                  <select name="reviewId" className="input mt-1" required>
                    <option value="">Choose a review</option>
                    {reviews.map((review) => (
                      <option key={review.id} value={review.id}>
                        {review.title} — {review.product.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-[11px] font-semibold text-ink/60">
                  Category
                  <select name="category" className="input mt-1" required>
                    {(Object.keys(EVIDENCE_CATEGORY_META) as EvidenceCategory[]).map(
                      (category) => (
                        <option key={category} value={category}>
                          {EVIDENCE_CATEGORY_META[category].label}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <label className="block text-[11px] font-semibold text-ink/60">
                  Short title
                  <input
                    name="title"
                    className="input mt-1"
                    placeholder="Takealot order receipt"
                    required
                    maxLength={120}
                  />
                </label>
                <label className="block text-[11px] font-semibold text-ink/60">
                  Reference or file name
                  <input
                    name="reference"
                    className="input mt-1"
                    placeholder="Order number, booking reference or file name"
                    maxLength={300}
                  />
                </label>
                <label className="block text-[11px] font-semibold text-ink/60">
                  Private file (optional)
                  <input
                    type="file"
                    name="file"
                    className="mt-1 block w-full text-[11px] text-ink/55 file:mr-3 file:rounded-full file:border-0 file:bg-mint file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-forest"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                  />
                </label>
                <p className="text-[10px] leading-relaxed text-ink/40">
                  JPEG, PNG, WebP or PDF · maximum 20 MB. Files are stored
                  privately and are only visible to you and moderators.
                </p>
                <label className="block text-[11px] font-semibold text-ink/60">
                  Notes for the moderator
                  <textarea
                    name="notes"
                    className="input mt-1 min-h-20"
                    placeholder="What should the moderator check?"
                    maxLength={1000}
                  />
                </label>
                <button type="submit" className="btn-primary w-full text-xs">
                  <ShieldIcon className="size-4" />
                  Submit privately
                </button>
              </form>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-ink/15 p-4 text-xs leading-relaxed text-ink/50">
                Post a review first, then you can attach evidence to it.
              </p>
            )}
          </div>
        </div>
      </section>

      <section id="appeals" className="mt-8 scroll-mt-24">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Fair process</p>
            <h2 className="mt-1 font-display text-3xl text-ink">
              Investigations and appeals
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink/55">
              Automated signals open an internal investigation. They are never
              proof, never an automatic ban, and never a public label. You can
              appeal any investigation about your account.
            </p>
          </div>
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="card p-5">
            <h3 className="text-sm font-bold text-ink">
              Your investigations
            </h3>
            {investigations.length > 0 ? (
              <ul className="mt-3 space-y-4">
                {investigations.map((investigation) => {
                  const openAppeal = appeals.find(
                    (appeal) =>
                      appeal.investigationId === investigation.id &&
                      appeal.status === "open",
                  );
                  return (
                    <li
                      key={investigation.id}
                      className="rounded-xl border border-ink/10 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <RiskBadge level={investigation.riskLevel} size="sm" />
                            <span className="pill bg-cream text-ink/55 ring-ink/10">
                              {investigation.status}
                            </span>
                          </div>
                          <p className="mt-2 text-xs leading-relaxed text-ink/65">
                            {investigation.summary}
                          </p>
                        </div>
                        <span className="text-[10px] text-ink/35">
                          {timeAgo(investigation.updatedAt)}
                        </span>
                      </div>
                      <ul className="mt-3 space-y-2">
                        {investigation.signals.map((signal) => (
                          <li
                            key={signal.id}
                            className="rounded-lg bg-cream/60 p-2.5 text-[11px] leading-relaxed text-ink/55"
                          >
                            <span className="font-semibold text-ink/75">
                              {signal.label}:
                            </span>{" "}
                            {signal.detail}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2 text-[10px] leading-relaxed text-ink/40">
                        {RISK_LEVEL_META[investigation.riskLevel].description}
                      </p>
                      {investigation.outcome ? (
                        <p className="mt-2 rounded-lg bg-mint/50 p-2 text-[11px] text-forest">
                          Outcome: {investigation.outcome}
                        </p>
                      ) : null}

                      {investigation.status === "open" ||
                      investigation.status === "reviewing" ? (
                        openAppeal ? (
                          <p className="mt-3 rounded-lg bg-amber-50 p-2.5 text-[11px] text-amber-900">
                            Appeal open. A moderator will respond in writing.
                          </p>
                        ) : (
                          <form
                            action={submitAppealAction}
                            className="mt-3 space-y-2 border-t border-ink/10 pt-3"
                          >
                            <input
                              type="hidden"
                              name="investigationId"
                              value={investigation.id}
                            />
                            <textarea
                              name="message"
                              className="input min-h-20 text-xs"
                              placeholder="Explain why the signal is wrong, and what evidence you can provide."
                              minLength={20}
                              maxLength={2000}
                              required
                            />
                            <button
                              type="submit"
                              className="btn-secondary btn-small text-xs"
                            >
                              Submit appeal
                            </button>
                          </form>
                        )
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-ink/15 p-4 text-xs leading-relaxed text-ink/50">
                No investigations on your account. Signals are reviewed
                internally and only open an investigation when a pattern needs a
                human look.
              </p>
            )}
          </div>

          <div className="card p-5">
            <h3 className="text-sm font-bold text-ink">Appeal history</h3>
            {appeals.length > 0 ? (
              <ul className="mt-3 space-y-3">
                {appeals.map((appeal) => (
                  <li
                    key={appeal.id}
                    className="rounded-xl border border-ink/10 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="pill bg-cream text-ink/55 ring-ink/10">
                        {appeal.status.replace("_", " ")}
                      </span>
                      <span className="text-[10px] text-ink/35">
                        {timeAgo(appeal.createdAt)}
                      </span>
                    </div>
                    <p className="mt-2 text-[11px] leading-relaxed text-ink/60">
                      {appeal.message}
                    </p>
                    {appeal.response ? (
                      <p className="mt-2 rounded-lg bg-mint/50 p-2 text-[11px] leading-relaxed text-forest">
                        Moderator response: {appeal.response}
                      </p>
                    ) : (
                      <p className="mt-2 text-[10px] text-ink/40">
                        Waiting for a moderator response.
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 rounded-xl border border-dashed border-ink/15 p-4 text-xs leading-relaxed text-ink/50">
                No appeals submitted.
              </p>
            )}

            {scoreAdjustments.length > 0 ? (
              <div className="mt-5 border-t border-ink/10 pt-4">
                <p className="text-[10px] font-bold uppercase tracking-wide text-ink/40">
                  Manual score adjustments
                </p>
                <ul className="mt-2 space-y-2">
                  {scoreAdjustments.map((adjustment) => (
                    <li
                      key={adjustment.id}
                      className="rounded-lg bg-cream/60 p-2.5 text-[11px] leading-relaxed text-ink/55"
                    >
                      <span
                        className={cn(
                          "font-bold",
                          adjustment.points >= 0
                            ? "text-forest"
                            : "text-rose-700",
                        )}
                      >
                        {adjustment.points > 0 ? "+" : ""}
                        {adjustment.points}
                      </span>{" "}
                      · {adjustment.reason}
                      <span className="mt-0.5 block text-[10px] text-ink/35">
                        {formatDate(adjustment.createdAt)} ·{" "}
                        {adjustment.scoreBefore} → {adjustment.scoreAfter}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="card p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl text-ink">Badges</h2>
            <span className="text-xs text-ink/40">{badges.length} earned</span>
          </div>
          {badges.length > 0 ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {badges.map((badge) => (
                <div
                  key={badge.id}
                  className="flex items-start gap-3 rounded-xl border border-forest/15 bg-mint/40 p-3.5"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-forest text-white">
                    {badge.id === "verified" ? (
                      <ShieldIcon className="size-5" />
                    ) : badge.id === "evidence" ? (
                      <CameraIcon className="size-5" />
                    ) : badge.id === "helpful" ? (
                      <ThumbsUpIcon className="size-5" />
                    ) : (
                      <SparkleIcon className="size-5" />
                    )}
                  </span>
                  <div>
                    <p className="text-xs font-bold text-ink">{badge.label}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-ink/50">
                      {badge.description}
                    </p>
                    <p className="mt-1 text-[10px] text-ink/35">
                      Earned {formatDate(badge.earnedAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-xl border border-dashed border-ink/15 p-4 text-xs leading-relaxed text-ink/50">
              No badges yet. Your first one arrives with your first piece of
              evidence-backed feedback.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-ink/10 bg-white p-6">
          <h2 className="font-display text-2xl text-ink">
            What moves the score
          </h2>
          <ul className="mt-3 space-y-3 text-xs leading-relaxed text-ink/65">
            {breakdown.recommendations.map((recommendation) => (
              <li key={recommendation} className="flex gap-2.5">
                <CheckIcon className="mt-0.5 size-4 shrink-0 text-forest" />
                {recommendation}
              </li>
            ))}
          </ul>
          {nextTier ? (
            <div className="mt-5 rounded-xl bg-cream/70 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-ink/40">
                Next tier: {nextTier.label}
              </p>
              <ul className="mt-2 space-y-1.5">
                {nextTier.requirements.map((requirement) => (
                  <li
                    key={requirement.label}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span
                      className={
                        requirement.met
                          ? "text-forest"
                          : "font-semibold text-ink/60"
                      }
                    >
                      {requirement.met ? "✓" : "○"} {requirement.label}
                    </span>
                    <span className="text-ink/40">{requirement.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      </div>

      <section className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Your history</p>
            <h2 className="mt-1 font-display text-3xl text-ink">Reviews</h2>
          </div>
          <Link href="/reviews/new" className="btn-secondary text-xs">
            <PlusIcon className="size-4" />
            New review
          </Link>
        </div>

        {reviews.length > 0 ? (
          <div className="card mt-4 divide-y divide-ink/10">
            {reviews.map((review) => (
              <div
                key={review.id}
                className="flex flex-wrap items-center gap-4 p-4 sm:flex-nowrap"
              >
                <div className="size-14 shrink-0 overflow-hidden rounded-xl bg-sand">
                  <div className="grid h-full w-full place-items-center bg-gradient-to-br from-forest to-emerald-800 text-white/80">
                    <CameraIcon className="size-5" />
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/reviews/${review.id}`}
                      className="truncate text-sm font-semibold text-ink hover:text-forest"
                    >
                      {review.title}
                    </Link>
                    <span
                      className={cn(
                        "pill text-[10px]",
                        review.status === "published"
                          ? "bg-mint text-forest ring-forest/20"
                          : review.status === "pending"
                            ? "bg-amber-50 text-amber-800 ring-amber-200"
                            : "bg-rose-50 text-rose-700 ring-rose-200",
                      )}
                    >
                      {review.status === "published"
                        ? "Live"
                        : review.status === "pending"
                          ? "In review"
                          : "Removed"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-ink/45">
                    {review.product.name} · {review.shop.name} ·{" "}
                    {timeAgo(review.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] text-ink/45">
                  <OutcomePill outcome={review.outcome} size="sm" />
                  <span className="inline-flex items-center gap-1">
                    <ThumbsUpIcon className="size-3.5" />
                    {review.helpfulCount}
                  </span>
                  <span>{review.commentCount} replies</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-4">
            <EmptyState
              kind="reviews"
              title="No reviews yet"
              body="Start with something you have used for at least a month. The timeline is the part other shoppers cannot get from the shop."
              action={{ href: "/reviews/new", label: "Post your first review" }}
            />
          </div>
        )}
      </section>

      <section className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Codes you shared</p>
            <h2 className="mt-1 font-display text-3xl text-ink">Your codes</h2>
          </div>
          <Link
            href="/codes"
            className="text-xs font-semibold text-forest link-underline"
          >
            Open the board
          </Link>
        </div>

        {codes.length > 0 ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {codes.map((code) => (
              <CodeMini key={code.id} code={code} />
            ))}
          </div>
        ) : (
          <div className="mt-4 card flex flex-wrap items-center justify-between gap-3 p-5">
            <p className="text-sm text-ink/55">
              You have not shared a code yet. Contributor tier unlocks the board.
            </p>
            <Link href="/codes" className="btn-secondary text-xs">
              <TagIcon className="size-4" />
              Browse codes
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}
