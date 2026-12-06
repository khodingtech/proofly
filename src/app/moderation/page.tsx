import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { canModerate, getModeration, getSessionProfile } from "@/lib/db";
import {
  adjustScoreAction,
  moderateReviewAction,
  resolveAppealAction,
  resolveReportAction,
  reviewEvidenceAction,
  runManipulationScanAction,
  updateInvestigationAction,
} from "@/app/actions";
import {
  EVIDENCE_CATEGORY_META,
  EVIDENCE_STATUS_META,
  RISK_LEVEL_META,
  VERIFICATION_SOURCE_META,
  maskReference,
} from "@/lib/integrity";
import { TIER_COPY } from "@/lib/trust";
import { cn, excerpt, formatDate, timeAgo } from "@/lib/format";
import { Avatar } from "@/components/avatar";
import { Logo } from "@/components/logo";
import { TrustBadge } from "@/components/trust-badge";
import { OutcomePill } from "@/components/outcome-pill";
import { EmptyState } from "@/components/empty-state";
import {
  EvidenceStatusBadge,
  RiskBadge,
  TrustStatusBadge,
} from "@/components/trust-badges";
import {
  AlertIcon,
  CheckIcon,
  ClockIcon,
  FlagIcon,
  ShieldIcon,
} from "@/components/icons";

export const metadata: Metadata = {
  title: "Moderator intelligence centre",
  description:
    "Suspicious activity, evidence verification, investigations, appeals, score adjustments and the full moderator action history.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const TABS = [
  { key: "overview", label: "Overview" },
  { key: "evidence", label: "Evidence queue" },
  { key: "investigations", label: "Investigations" },
  { key: "accounts", label: "Account behaviour" },
  { key: "appeals", label: "Appeals" },
  { key: "adjustments", label: "Score audit" },
] as const;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ModerationPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const query = await searchParams;
  const profile = await getSessionProfile();
  if (!profile) redirect("/login?next=/moderation");
  if (!canModerate(profile)) redirect("/dashboard");

  const data = await getModeration();
  const tabParam = first(query.tab);
  const activeTab = TABS.some((tab) => tab.key === tabParam)
    ? (tabParam as (typeof TABS)[number]["key"])
    : "overview";

  const pendingEvidence = data.evidenceQueue.filter(
    (item) =>
      item.status === "submitted" ||
      item.status === "under_review" ||
      item.status === "needs_info",
  );
  const openInvestigations = data.investigations.filter(
    (investigation) =>
      investigation.status === "open" || investigation.status === "reviewing",
  );
  const urgentAlerts = data.alerts.filter(
    (alert) => alert.riskLevel === "high" || alert.riskLevel === "critical",
  );
  const error = first(query.error);
  const done = first(query.done);
  const scan = first(query.scan);

  const stats = [
    {
      value: data.pending.length + data.reports.length,
      label: "Content queue",
      tone: "text-forest",
    },
    {
      value: pendingEvidence.length,
      label: "Evidence waiting",
      tone: "text-amber-700",
    },
    {
      value: openInvestigations.length,
      label: "Open investigations",
      tone: "text-orange-700",
    },
    {
      value: data.appeals.length,
      label: "Open appeals",
      tone: "text-rose-700",
    },
  ];

  return (
    <div className="container-page py-10 md:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <Logo showWordmark={false} size="lg" className="hidden sm:inline-flex" />
          <div>
            <p className="eyebrow">Trust &amp; safety</p>
            <h1 className="mt-2 font-display text-4xl text-ink sm:text-5xl">
              Intelligence centre
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink/60">
              Signals are indicators, not proof. Every action here needs a
              permission, a reason and an audit record. No automatic bans and no
              automatic permanent penalties.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-ink/10 bg-white px-3 py-1.5 text-xs font-semibold text-ink/60">
          <ShieldIcon className="size-4 text-forest" />
          {profile.displayName} · moderator
        </div>
      </div>

      {error ? (
        <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      ) : null}
      {done ? (
        <div className="mt-5 flex items-center gap-2 rounded-2xl border border-forest/20 bg-mint/70 p-4 text-sm text-forest">
          <CheckIcon className="size-4" />
          Action recorded in the audit log.
        </div>
      ) : null}
      {scan !== undefined ? (
        <div className="mt-5 flex items-center gap-2 rounded-2xl border border-forest/20 bg-mint/70 p-4 text-sm text-forest">
          <CheckIcon className="size-4" />
          Detection scan complete. {scan} signal{scan === "1" ? "" : "s"} are
          open for review. Signals are indicators, not findings.
        </div>
      ) : null}

      <div className="mt-7 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="card p-4">
            <p className={cn("font-display text-3xl", stat.tone)}>{stat.value}</p>
            <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wide text-ink/40">
              {stat.label}
            </p>
          </div>
        ))}
      </div>

      <nav
        aria-label="Moderator sections"
        className="mt-6 flex flex-wrap gap-2 border-b border-ink/10 pb-3"
      >
        {TABS.map((tab) => (
          <Link
            key={tab.key}
            href={`/moderation?tab=${tab.key}`}
            className={cn(
              "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
              activeTab === tab.key
                ? "bg-forest text-white"
                : "bg-white text-ink/55 ring-1 ring-ink/10 hover:text-forest",
            )}
          >
            {tab.label}
            {tab.key === "evidence" && pendingEvidence.length > 0
              ? ` (${pendingEvidence.length})`
              : ""}
            {tab.key === "investigations" && openInvestigations.length > 0
              ? ` (${openInvestigations.length})`
              : ""}
            {tab.key === "appeals" && data.appeals.length > 0
              ? ` (${data.appeals.length})`
              : ""}
          </Link>
        ))}
      </nav>

      {activeTab === "overview" ? (
        <div className="mt-7 grid gap-8 lg:grid-cols-[minmax(0,1fr)_330px]">
          <div className="space-y-9">
            <section>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-3xl text-ink">
                    Manipulation alerts
                  </h2>
                  <p className="mt-1 text-xs text-ink/45">
                    Every signal opens an investigation. Signals do not lower a
                    public score and do not remove content automatically.
                  </p>
                </div>
                <span className="pill bg-orange-50 text-orange-800 ring-orange-200">
                  {data.alerts.length} signals
                </span>
              </div>

              <form action={runManipulationScanAction} className="mt-3">
                <button
                  type="submit"
                  className="btn-secondary btn-small text-xs"
                >
                  <ShieldIcon className="size-4" />
                  Run detection scan
                </button>
                <p className="mt-1.5 text-[10px] leading-relaxed text-ink/40">
                  Re-runs the local heuristics and opens or refreshes
                  investigations. It never changes a score or removes content.
                </p>
              </form>

              <div className="mt-4 space-y-3">
                {data.alerts.slice(0, 8).map((alert) => (
                  <article
                    key={alert.id}
                    className="card flex flex-wrap items-start justify-between gap-3 p-4"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <Avatar
                        name={alert.subject.displayName}
                        size="sm"
                        imageUrl={alert.subject.avatarUrl}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-semibold text-ink">
                            {alert.subject.displayName}
                          </p>
                          <RiskBadge level={alert.riskLevel} size="sm" />
                          <span className="pill bg-cream text-ink/50 ring-ink/10">
                            {alert.label}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-ink/55">
                          {alert.detail}
                        </p>
                        <p className="mt-1 text-[10px] text-ink/35">
                          {RISK_LEVEL_META[alert.riskLevel].description}
                        </p>
                      </div>
                    </div>
                    <Link
                      href={`/moderation?tab=investigations#${alert.investigationId}`}
                      className="btn-secondary btn-small text-xs"
                    >
                      Investigate
                    </Link>
                  </article>
                ))}
                {data.alerts.length === 0 ? (
                  <EmptyState
                    kind="search"
                    title="No manipulation signals"
                    body="The detector has not found a pattern that needs a human look. That is not a guarantee; reports still matter."
                  />
                ) : null}
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-3xl text-ink">
                    New reviews
                  </h2>
                  <p className="mt-1 text-xs text-ink/45">
                    New accounts and low-trust posts wait here. Read the evidence,
                    then approve or remove.
                  </p>
                </div>
                <span className="pill bg-amber-50 text-amber-800 ring-amber-200">
                  {data.pending.length} pending
                </span>
              </div>

              <div className="mt-4 space-y-4">
                {data.pending.map((review) => (
                  <article key={review.id} className="card p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar
                          name={review.author.displayName}
                          size="sm"
                          imageUrl={review.author.avatarUrl}
                        />
                        <div>
                          <p className="text-xs font-semibold text-ink">
                            {review.author.displayName}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <TrustBadge tier={review.author.tier} size="sm" />
                            <span className="text-[10px] text-ink/40">
                              {review.author.trustScore} trust · joined{" "}
                              {new Date(review.author.joinedAt).getFullYear()}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <OutcomePill outcome={review.outcome} size="sm" />
                        <span className="text-[10px] text-ink/40">
                          {timeAgo(review.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3">
                      <Link
                        href={`/reviews/${review.id}`}
                        className="font-display text-lg leading-snug text-ink hover:text-forest"
                      >
                        {review.title}
                      </Link>
                      <p className="mt-0.5 text-[11px] text-ink/45">
                        {review.product.name} · {review.shop.name}
                      </p>
                      <p className="mt-2 text-xs leading-relaxed text-ink/60">
                        {excerpt(review.body, 280)}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2 text-[10px] text-ink/45">
                      <span className="pill bg-cream text-ink/55 ring-ink/10">
                        {review.media.length} media
                      </span>
                      <span className="pill bg-cream text-ink/55 ring-ink/10">
                        Duration: {review.durationUsed ?? "not stated"}
                      </span>
                      <span className="pill bg-cream text-ink/55 ring-ink/10">
                        Disclosure: {review.disclosure ? "yes" : "no"}
                      </span>
                    </div>

                    <form
                      action={moderateReviewAction}
                      className="mt-4 border-t border-ink/10 pt-3"
                    >
                      <input type="hidden" name="reviewId" value={review.id} />
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          name="note"
                          className="input min-w-0 flex-1 text-xs"
                          placeholder="Moderator note (required for the audit trail)"
                        />
                        <button
                          type="submit"
                          name="action"
                          value="publish"
                          className="btn-primary btn-small"
                        >
                          <CheckIcon className="size-4" />
                          Approve
                        </button>
                        <button
                          type="submit"
                          name="action"
                          value="remove"
                          className="btn-secondary btn-small text-rose-700 hover:border-rose-300 hover:bg-rose-50"
                        >
                          Remove
                        </button>
                      </div>
                    </form>
                  </article>
                ))}

                {data.pending.length === 0 ? (
                  <EmptyState
                    kind="reviews"
                    title="Queue is clear"
                    body="No reviews are waiting for approval. New-account posts will appear here automatically."
                  />
                ) : null}
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-3xl text-ink">
                    Open reports
                  </h2>
                  <p className="mt-1 text-xs text-ink/45">
                    Work the report queue. Removing the target also closes the
                    report.
                  </p>
                </div>
                <span className="pill bg-rose-50 text-rose-700 ring-rose-200">
                  {data.reports.length} open
                </span>
              </div>

              <div className="mt-4 space-y-4">
                {data.reports.map((report) => (
                  <article key={report.id} className="card p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <span className="pill bg-rose-50 text-rose-700 ring-rose-200">
                          <FlagIcon className="size-3.5" />
                          {report.reason}
                        </span>
                        <p className="mt-2 text-sm font-semibold text-ink">
                          {report.targetLabel}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-ink/55">
                          {report.detail || "No extra detail supplied."}
                        </p>
                        <p className="mt-2 text-[10px] text-ink/40">
                          Reported by {report.reporter.displayName} ·{" "}
                          {timeAgo(report.createdAt)}
                        </p>
                      </div>
                      {report.targetUrl ? (
                        <Link
                          href={report.targetUrl}
                          className="btn-secondary btn-small text-xs"
                        >
                          Open target
                        </Link>
                      ) : null}
                    </div>

                    <form
                      action={resolveReportAction}
                      className="mt-4 border-t border-ink/10 pt-3"
                    >
                      <input type="hidden" name="reportId" value={report.id} />
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          name="note"
                          className="input min-w-0 flex-1 text-xs"
                          placeholder="Resolution note (logged)"
                        />
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink/55">
                          <input
                            type="checkbox"
                            name="removeTarget"
                            className="size-3.5 accent-rose-700"
                          />
                          Remove target
                        </label>
                        <button
                          type="submit"
                          name="status"
                          value="resolved"
                          className="btn-primary btn-small"
                        >
                          Resolve
                        </button>
                        <button
                          type="submit"
                          name="status"
                          value="dismissed"
                          className="btn-secondary btn-small"
                        >
                          Dismiss
                        </button>
                      </div>
                    </form>
                  </article>
                ))}

                {data.reports.length === 0 ? (
                  <EmptyState
                    kind="search"
                    title="No open reports"
                    body="Nothing is waiting. Reports from readers appear here with the reporter's reason and the target."
                  />
                ) : null}
              </div>
            </section>
          </div>

          <aside className="space-y-5 lg:sticky lg:top-28 lg:self-start">
            <div className="card p-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink/40">
                Action history
              </p>
              <ul className="mt-3 space-y-4">
                {data.actionHistory.slice(0, 10).map((event) => (
                  <li key={event.id} className="flex gap-2.5">
                    <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-mint text-forest">
                      <ClockIcon className="size-3.5" />
                    </span>
                    <div>
                      <p className="text-[11px] font-semibold text-ink">
                        {event.action}
                      </p>
                      <p className="mt-0.5 text-[10px] leading-relaxed text-ink/45">
                        {event.note}
                      </p>
                      <p className="mt-0.5 text-[10px] text-ink/35">
                        {timeAgo(event.createdAt)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-forest/15 bg-mint/60 p-5">
              <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-forest">
                <ShieldIcon className="size-4" />
                Moderator principles
              </p>
              <ul className="mt-3 space-y-2 text-[11px] leading-relaxed text-forest/80">
                <li>
                  Remove content, not opinions. Criticism of a product is
                  allowed.
                </li>
                <li>
                  A risk signal is not a finding. Investigate before you act.
                </li>
                <li>
                  No automatic bans. Permanent penalties need a human decision
                  and an appeal path.
                </li>
                <li>
                  Log the reason. A short transparency note builds trust.
                </li>
              </ul>
            </div>

            <div className="card p-5">
              <p className="text-xs font-bold text-ink">Response target</p>
              <p className="mt-1 text-[11px] leading-relaxed text-ink/50">
                Flagged content within 24 hours. If the queue grows past one day
                of work, bring in a contracted moderator before launch traffic.
              </p>
              <div className="mt-3 flex items-center gap-2 text-[11px] font-semibold text-amber-700">
                <AlertIcon className="size-4" />
                {data.pending.length + data.reports.length + pendingEvidence.length}{" "}
                items in the queue
              </div>
            </div>
          </aside>
        </div>
      ) : null}

      {activeTab === "evidence" ? (
        <section className="mt-7">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-3xl text-ink">
                Evidence verification queue
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink/50">
                Compare the private reference with the review. Mark verified only
                when you have actually checked it. Rejecting evidence is not a
                dishonesty finding and does not automatically penalise the
                reviewer.
              </p>
            </div>
            <span className="pill bg-amber-50 text-amber-800 ring-amber-200">
              {pendingEvidence.length} waiting
            </span>
          </div>

          <div className="mt-5 space-y-4">
            {data.evidenceQueue.map((item) => (
              <article key={item.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Avatar
                      name={item.user.displayName}
                      size="sm"
                      imageUrl={item.user.avatarUrl}
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold text-ink">
                          {item.user.displayName}
                        </p>
                        <TrustBadge tier={item.user.tier} size="sm" />
                        <EvidenceStatusBadge status={item.status} size="sm" />
                      </div>
                      <p className="mt-1 text-[11px] text-ink/45">
                        {EVIDENCE_CATEGORY_META[item.category].label} ·{" "}
                        {item.productName} · {item.shopName}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] text-ink/35">
                    {timeAgo(item.createdAt)}
                  </span>
                </div>

                <div className="mt-3 rounded-xl bg-cream/60 p-3">
                  <p className="text-xs font-semibold text-ink">{item.title}</p>
                  <p className="mt-1 text-[11px] text-ink/55">
                    Review:{" "}
                    <Link
                      href={`/reviews/${item.reviewId}`}
                      className="font-semibold text-forest link-underline"
                    >
                      {item.reviewTitle}
                    </Link>
                  </p>
                  <p className="mt-1 text-[11px] text-ink/45">
                    Private reference: {maskReference(item.reference)}
                    {item.fileName ? " · private file attached" : ""}
                  </p>
                  {item.fileUrl ? (
                    <p className="mt-1 text-[11px]">
                      <a
                        href={item.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-forest link-underline"
                      >
                        Open private file (link expires in 5 minutes)
                      </a>
                    </p>
                  ) : null}
                  {item.notes ? (
                    <p className="mt-1 text-[11px] leading-relaxed text-ink/50">
                      Reviewer notes: {item.notes}
                    </p>
                  ) : null}
                  <p className="mt-1 text-[10px] text-ink/40">
                    Source:{" "}
                    {VERIFICATION_SOURCE_META[item.verificationSource].label} ·{" "}
                    {VERIFICATION_SOURCE_META[item.verificationSource].description}
                  </p>
                </div>

                <div className="mt-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-ink/40">
                    Audit history
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {item.audit.map((entry) => (
                      <li key={entry.id} className="text-[10px] text-ink/45">
                        <span className="font-semibold text-ink/60">
                          {entry.action}
                        </span>{" "}
                        · {entry.note} · {formatDate(entry.createdAt)}
                      </li>
                    ))}
                  </ul>
                </div>

                <form
                  action={reviewEvidenceAction}
                  className="mt-3 border-t border-ink/10 pt-3"
                >
                  <input type="hidden" name="evidenceId" value={item.id} />
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      name="note"
                      className="input min-w-0 flex-1 text-xs"
                      placeholder="What did you check? (logged)"
                    />
                    <button
                      type="submit"
                      name="action"
                      value="verify"
                      className="btn-primary btn-small"
                    >
                      Verify
                    </button>
                    <button
                      type="submit"
                      name="action"
                      value="needs_info"
                      className="btn-secondary btn-small text-amber-800"
                    >
                      Needs info
                    </button>
                    <button
                      type="submit"
                      name="action"
                      value="reject"
                      className="btn-secondary btn-small text-rose-700"
                    >
                      Reject
                    </button>
                  </div>
                </form>
              </article>
            ))}
            {data.evidenceQueue.length === 0 ? (
              <EmptyState
                kind="search"
                title="No evidence submitted"
                body="Evidence appears here when a reviewer attaches a receipt, order confirmation or photo to a review."
              />
            ) : null}
          </div>
        </section>
      ) : null}

      {activeTab === "investigations" ? (
        <section className="mt-7">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-3xl text-ink">
                Trust investigations
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink/50">
                Signals are grouped by account. Use the notes to record what you
                checked. Resolving an investigation does not automatically change
                a score; use a manual adjustment with a reason if one is needed.
              </p>
            </div>
            <span className="pill bg-orange-50 text-orange-800 ring-orange-200">
              {openInvestigations.length} open
            </span>
          </div>

          <div className="mt-5 space-y-4">
            {data.investigations.map((investigation) => (
              <article
                key={investigation.id}
                id={investigation.id}
                className="card scroll-mt-28 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Avatar
                      name={investigation.subject.displayName}
                      size="sm"
                      imageUrl={investigation.subject.avatarUrl}
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-ink">
                          {investigation.subject.displayName}
                        </p>
                        <RiskBadge level={investigation.riskLevel} size="sm" />
                        <span className="pill bg-cream text-ink/55 ring-ink/10">
                          {investigation.status}
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-ink/40">
                        {investigation.reviewCount} reviews ·{" "}
                        {investigation.evidenceCount} evidence ·{" "}
                        {investigation.subject.trustScore}/100 ·{" "}
                        {TIER_COPY[investigation.subject.tier].label}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] text-ink/35">
                    Last activity {timeAgo(investigation.lastActive)}
                  </span>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-ink/60">
                  {investigation.summary}
                </p>

                <ul className="mt-3 space-y-2">
                  {investigation.signals.map((signal) => (
                    <li
                      key={signal.id}
                      className="rounded-lg bg-cream/60 p-2.5 text-[11px] leading-relaxed text-ink/55"
                    >
                      <span className="font-semibold text-ink/75">
                        {signal.label} ({signal.weight})
                      </span>
                      : {signal.detail}
                      {signal.evidenceRefs.length > 0 ? (
                        <span className="ml-1 text-[10px] text-ink/35">
                          Refs: {signal.evidenceRefs.join(", ")}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>

                {investigation.notes.length > 0 ? (
                  <div className="mt-3">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-ink/40">
                      Investigation notes
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {investigation.notes.map((note) => (
                        <li key={note.id} className="text-[10px] text-ink/45">
                          {note.note} · {formatDate(note.createdAt)}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {investigation.appeal ? (
                  <div className="mt-3 rounded-lg bg-amber-50 p-2.5 text-[11px] text-amber-900">
                    Appeal ({investigation.appeal.status}):{" "}
                    {investigation.appeal.message}
                  </div>
                ) : null}

                <form
                  action={updateInvestigationAction}
                  className="mt-4 space-y-2 border-t border-ink/10 pt-3"
                >
                  <input
                    type="hidden"
                    name="investigationId"
                    value={investigation.id}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <select name="status" className="input w-auto text-xs">
                      <option value="reviewing">Mark reviewing</option>
                      <option value="resolved">Resolve</option>
                      <option value="dismissed">Dismiss</option>
                    </select>
                    <input
                      name="outcome"
                      className="input min-w-0 flex-1 text-xs"
                      placeholder="Outcome (e.g. no manipulation found)"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      name="note"
                      className="input min-w-0 flex-1 text-xs"
                      placeholder="What did you check? (logged)"
                    />
                    <button type="submit" className="btn-primary btn-small">
                      Save
                    </button>
                  </div>
                </form>
              </article>
            ))}
            {data.investigations.length === 0 ? (
              <EmptyState
                kind="search"
                title="No open investigations"
                body="The detector has not grouped any signals into an investigation. Reports and evidence checks still run as normal."
              />
            ) : null}
          </div>
        </section>
      ) : null}

      {activeTab === "accounts" ? (
        <section className="mt-7">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-3xl text-ink">
                Account behaviour
              </h2>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink/50">
                A compact history per account: activity, evidence, open
                investigations and recent reviews. Use it for context before any
                action.
              </p>
            </div>
            <span className="pill bg-cream text-ink/55 ring-ink/10">
              {data.accounts.length} accounts
            </span>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {data.accounts.map((account) => (
              <article key={account.profile.id} className="card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <Avatar
                      name={account.profile.displayName}
                      size="sm"
                      imageUrl={account.profile.avatarUrl}
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-ink">
                          {account.profile.displayName}
                        </p>
                        <TrustBadge tier={account.profile.tier} size="sm" />
                        <TrustStatusBadge status={account.trustStatus} />
                      </div>
                      <p className="mt-1 text-[10px] text-ink/40">
                        @{account.profile.handle} · joined{" "}
                        {formatDate(account.profile.joinedAt)} · last active{" "}
                        {timeAgo(account.lastActive)}
                      </p>
                    </div>
                  </div>
                  {account.riskLevel ? (
                    <RiskBadge level={account.riskLevel} size="sm" />
                  ) : (
                    <span className="pill bg-mint text-forest ring-forest/20">
                      No open risk
                    </span>
                  )}
                </div>

                <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
                  {[
                    { label: "Score", value: account.profile.trustScore },
                    { label: "Reviews", value: account.reviewCount },
                    { label: "Evidence", value: account.evidenceCount },
                    { label: "Verified", value: account.verifiedEvidenceCount },
                  ].map((stat) => (
                    <div key={stat.label} className="rounded-lg bg-cream/60 p-2">
                      <dt className="text-[9px] uppercase tracking-wide text-ink/40">
                        {stat.label}
                      </dt>
                      <dd className="font-display text-lg text-ink">
                        {stat.value}
                      </dd>
                    </div>
                  ))}
                </dl>

                <p className="mt-3 text-[10px] text-ink/45">
                  {account.reactionCount} reactions received ·{" "}
                  {account.codeCount} codes shared ·{" "}
                  {account.openInvestigations} open investigation
                  {account.openInvestigations === 1 ? "" : "s"}
                </p>

                <details className="mt-3 rounded-xl border border-ink/10 p-3">
                  <summary className="cursor-pointer text-[11px] font-semibold text-ink/60">
                    Recent reviews
                  </summary>
                  <ul className="mt-2 space-y-1.5">
                    {account.recentReviews.map((review) => (
                      <li
                        key={review.id}
                        className="flex items-center justify-between gap-2 text-[10px]"
                      >
                        <Link
                          href={`/reviews/${review.id}`}
                          className="truncate text-forest link-underline"
                        >
                          {review.title}
                        </Link>
                        <span className="shrink-0 text-ink/35">
                          {review.status} · {formatDate(review.createdAt)}
                        </span>
                      </li>
                    ))}
                    {account.recentReviews.length === 0 ? (
                      <li className="text-[10px] text-ink/40">
                        No reviews yet.
                      </li>
                    ) : null}
                  </ul>
                </details>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {activeTab === "appeals" ? (
        <section className="mt-7 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <h2 className="font-display text-3xl text-ink">Appeals</h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink/50">
              Every investigation can be appealed. Respond in plain language.
              Overturning an appeal dismisses the investigation; it does not
              erase the audit history.
            </p>

            <div className="mt-4 space-y-4">
              {data.appeals.map((appeal) => (
                <article key={appeal.id} className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <Avatar
                        name={appeal.user.displayName}
                        size="sm"
                        imageUrl={appeal.user.avatarUrl}
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-semibold text-ink">
                            {appeal.user.displayName}
                          </p>
                          <RiskBadge level={appeal.riskLevel} size="sm" />
                          <span className="pill bg-amber-50 text-amber-800 ring-amber-200">
                            {appeal.status}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] text-ink/40">
                          {timeAgo(appeal.createdAt)}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] text-ink/35">
                      Investigation: {appeal.investigationSummary}
                    </span>
                  </div>

                  <p className="mt-3 rounded-xl bg-cream/60 p-3 text-[11px] leading-relaxed text-ink/60">
                    {appeal.message}
                  </p>

                  <form
                    action={resolveAppealAction}
                    className="mt-3 space-y-2 border-t border-ink/10 pt-3"
                  >
                    <input type="hidden" name="appealId" value={appeal.id} />
                    <div className="flex flex-wrap items-center gap-2">
                      <select name="status" className="input w-auto text-xs">
                        <option value="upheld">Upheld</option>
                        <option value="overturned">Overturned</option>
                        <option value="needs_info">Needs more information</option>
                      </select>
                      <input
                        name="response"
                        className="input min-w-0 flex-1 text-xs"
                        placeholder="Response to the reviewer (logged)"
                      />
                      <button type="submit" className="btn-primary btn-small">
                        Save
                      </button>
                    </div>
                  </form>
                </article>
              ))}
              {data.appeals.length === 0 ? (
                <EmptyState
                  kind="search"
                  title="No open appeals"
                  body="Appeals from reviewers appear here. Each one can be upheld, overturned or sent back for more information."
                />
              ) : null}
            </div>
          </div>

          <div className="card p-5">
            <h2 className="font-display text-2xl text-ink">Action history</h2>
            <p className="mt-1 text-[11px] text-ink/45">
              Every moderation action is logged with the actor, target, reason
              and time.
            </p>
            <ul className="mt-4 space-y-3">
              {data.actionHistory.map((event) => (
                <li key={event.id} className="flex gap-2.5">
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-mint text-forest">
                    <ClockIcon className="size-3.5" />
                  </span>
                  <div>
                    <p className="text-[11px] font-semibold text-ink">
                      {event.action}
                    </p>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-ink/45">
                      {event.note}
                    </p>
                    <p className="mt-0.5 text-[10px] text-ink/35">
                      {formatDate(event.createdAt)} · {event.targetType}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ) : null}

      {activeTab === "adjustments" ? (
        <section className="mt-7 grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <h2 className="font-display text-3xl text-ink">
              Manual score adjustments
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink/50">
              Manual adjustments are capped at ±10 total per account, require a
              reason, and always write an audit row. They are for correcting a
              documented error, never for punishing a risk signal.
            </p>

            <form action={adjustScoreAction} className="card mt-4 space-y-3 p-5">
              <label className="block text-[11px] font-semibold text-ink/60">
                Account
                <select name="userId" className="input mt-1" required>
                  <option value="">Choose an account</option>
                  {data.accounts.map((account) => (
                    <option key={account.profile.id} value={account.profile.id}>
                      {account.profile.displayName} (@
                      {account.profile.handle}) — {account.profile.trustScore}
                      /100
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[11px] font-semibold text-ink/60">
                Points (−10 to +10)
                <input
                  type="number"
                  name="points"
                  min={-10}
                  max={10}
                  step={1}
                  className="input mt-1"
                  required
                />
              </label>
              <label className="block text-[11px] font-semibold text-ink/60">
                Reason (shown in the audit log)
                <textarea
                  name="reason"
                  className="input mt-1 min-h-20"
                  minLength={8}
                  maxLength={500}
                  placeholder="What was wrong, what did you check, and why does this adjustment correct it?"
                  required
                />
              </label>
              <button type="submit" className="btn-primary w-full text-xs">
                <ShieldIcon className="size-4" />
                Apply and log adjustment
              </button>
            </form>
          </div>

          <div className="card p-5">
            <h2 className="font-display text-2xl text-ink">
              Adjustment audit log
            </h2>
            <p className="mt-1 text-[11px] text-ink/45">
              Before and after scores, moderator, reason and timestamp.
            </p>
            <ul className="mt-4 space-y-3">
              {data.scoreAdjustments.map((adjustment) => (
                <li
                  key={adjustment.id}
                  className="rounded-xl border border-ink/10 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-bold",
                          adjustment.points >= 0
                            ? "bg-mint text-forest"
                            : "bg-rose-50 text-rose-700",
                        )}
                      >
                        {adjustment.points > 0 ? "+" : ""}
                        {adjustment.points}
                      </span>
                      <span className="text-xs font-semibold text-ink">
                        {adjustment.user.displayName}
                      </span>
                    </div>
                    <span className="text-[10px] text-ink/35">
                      {formatDate(adjustment.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-ink/55">
                    {adjustment.reason}
                  </p>
                  <p className="mt-1 text-[10px] text-ink/35">
                    {adjustment.scoreBefore} → {adjustment.scoreAfter} · by{" "}
                    {adjustment.moderator.displayName}
                  </p>
                </li>
              ))}
              {data.scoreAdjustments.length === 0 ? (
                <li className="text-xs text-ink/45">
                  No manual adjustments recorded.
                </li>
              ) : null}
            </ul>
          </div>
        </section>
      ) : null}
    </div>
  );
}
