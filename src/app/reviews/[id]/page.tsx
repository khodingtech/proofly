import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import {
  canModerate,
  getDashboard,
  getReview,
  getSessionProfile,
} from "@/lib/db";
import { toggleReactionAction, postCommentAction, reportAction } from "@/app/actions";
import { SubmitButton } from "@/components/submit-button";
import { formatDate, OUTCOME_META, timeAgo } from "@/lib/format";
import { Avatar } from "@/components/avatar";
import { Stars } from "@/components/stars";
import { ShopBadge } from "@/components/ShopBadge";
import { OutcomeIcon, TierBadge } from "@/components/TierBadge";
import { PostCelebration } from "@/components/post-celebration";
import { visualOutcome, visualTier } from "@/lib/visuals";
import { OutcomePill } from "@/components/outcome-pill";
import { MediaTile } from "@/components/media-tile";
import { CodeCard } from "@/components/code-card";
import {
  AlertIcon,
  ArrowRightIcon,
  CameraIcon,
  CheckIcon,
  ClockIcon,
  FlagIcon,
  ShieldIcon,
  TagIcon,
  ThumbsUpIcon,
} from "@/components/icons";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const review = await getReview(id, null);
  if (!review) return { title: "Review not found" };
  return {
    title: review.title,
    description: review.body.slice(0, 155),
  };
}

export default async function ReviewPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  const profile = await getSessionProfile();
  const review = await getReview(id, profile?.id ?? null);

  if (!review) notFound();

  const authorDashboard = await getDashboard(review.author.id);
  const isOwn = profile?.id === review.author.id;
  const paragraphs = review.body.split(/\n+/).filter(Boolean);
  const productCodes = review.codes.filter(
    (code) => code.productId === review.productId,
  );
  const isPending = review.status === "pending";

  return (
    <div className="container-page py-8 md:py-12">
      <PostCelebration show={query.posted === "1"} />
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-ink/45">
        <Link href="/" className="hover:text-forest">Home</Link>
        <span aria-hidden="true">/</span>
        <Link href="/reviews" className="hover:text-forest">Reviews</Link>
        <span aria-hidden="true">/</span>
        <span className="truncate text-ink/65">{review.product.name}</span>
      </nav>

      {query.posted === "1" ? (
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-forest/20 bg-mint p-4 text-sm text-forest">
          <CheckIcon className="mt-0.5 size-5 shrink-0" />
          <p>
            <span className="font-semibold">Review published.</span> It now
            carries your trust weight. Readers can mark it Helpful or Suspicious,
            and that feeds back into your score.
          </p>
        </div>
      ) : null}

      {query.reported === "1" ? (
        <div className="mt-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <FlagIcon className="mt-0.5 size-5 shrink-0" />
          <p>
            <span className="font-semibold">Report received.</span> A moderator
            will look at it within 24 hours. You will not see who else reported it.
          </p>
        </div>
      ) : null}

      {isPending ? (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p className="inline-flex items-center gap-2">
            <AlertIcon className="size-5" />
            <span className="font-semibold">Pending moderation.</span> New
            accounts get a human check before a review goes public.
          </p>
          {canModerate(profile) ? (
            <Link href="/moderation" className="btn-secondary text-xs">Open the queue</Link>
          ) : null}
        </div>
      ) : null}

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <article>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full bg-white px-3 py-1 text-ink ring-1 ring-ink/10">
              <OutcomeIcon
                outcome={visualOutcome(review.outcome)}
                size={18}
                withLabel
              />
            </span>
            <ShopBadge slug={review.shop.slug} name={review.shop.name} />
            <span className="pill bg-white text-ink/60 ring-ink/10">
              {review.product.category}
            </span>
            {review.media.length > 0 ? (
              <span className="pill bg-white text-ink/60 ring-ink/10">
                <CameraIcon className="size-3.5" />
                {review.media.length} evidence item{review.media.length === 1 ? "" : "s"}
              </span>
            ) : null}
          </div>

          <h1 className="mt-4 text-balance font-display text-3xl leading-tight text-ink sm:text-4xl">
            {review.title}
          </h1>

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink/55">
            <span className="inline-flex items-center gap-2 font-medium text-ink">
              <Stars rating={review.rating} showValue />
            </span>
            <span>{formatDate(review.createdAt)}</span>
            {review.durationUsed ? (
              <span className="inline-flex items-center gap-1.5">
                <ClockIcon className="size-4" />
                Used for {review.durationUsed}
              </span>
            ) : null}
            <Link
              href={`/products/${review.product.slug}`}
              className="inline-flex items-center gap-1.5 font-semibold text-forest hover:underline"
            >
              <TagIcon className="size-4" />
              {review.product.name}
            </Link>
          </div>

          {review.media.length > 0 ? (
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {review.media.map((media, index) => (
                <div
                  key={media.id}
                  className={
                    index === 0 && review.media.length > 1
                      ? "sm:col-span-2 aspect-[16/9] overflow-hidden rounded-2xl bg-sand"
                      : "aspect-[4/3] overflow-hidden rounded-2xl bg-sand"
                  }
                >
                  <MediaTile
                    src={media.url}
                    alt={`${review.product.name} evidence ${index + 1}`}
                    label={review.product.name}
                    type={media.type}
                  />
                </div>
              ))}
            </div>
          ) : null}

          <div className="review-body mt-7 text-[15px] leading-7 text-ink/80">
            {paragraphs.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>

          <dl className="mt-8 grid gap-4 rounded-2xl border border-ink/10 bg-white p-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-wide text-ink/40">How long used</dt>
              <dd className="mt-1 font-medium text-ink">{review.durationUsed ?? "Not stated"}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-wide text-ink/40">Price paid</dt>
              <dd className="mt-1 font-medium text-ink">{review.pricePaid ?? "Not shared"}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-wide text-ink/40">Delivery</dt>
              <dd className="mt-1 font-medium text-ink">
                {review.deliveryDays !== null ? `${review.deliveryDays} days` : "Not shared"}
                {review.deliveryCondition ? ` · ${review.deliveryCondition}` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-bold uppercase tracking-wide text-ink/40">Disclosure</dt>
              <dd className="mt-1 font-medium text-ink">
                {review.disclosure
                  ? "Link or code may earn the reviewer commission"
                  : "No affiliate link declared"}
              </dd>
            </div>
            {review.productUrl ? (
              <div className="sm:col-span-2">
                <a
                  href={review.productUrl}
                  target="_blank"
                  rel="nofollow sponsored noopener noreferrer"
                  className="btn-secondary text-xs"
                >
                  Open the product at {review.shop.name}
                  <ArrowRightIcon className="size-4" />
                </a>
                <p className="mt-2 text-[11px] text-ink/40">
                  Outbound links may be tagged with an affiliate code. Proofly
                  never ranks reviews by commission.
                </p>
              </div>
            ) : null}
          </dl>

          {productCodes.length > 0 ? (
            <section className="mt-10">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-2xl text-ink">Codes for this product</h2>
                <Link href="/codes" className="text-xs font-semibold text-forest link-underline">
                  All codes
                </Link>
              </div>
              <div className="mt-4 grid gap-4">
                {productCodes.map((code) => (
                  <CodeCard key={code.id} code={code} signedIn={Boolean(profile)} />
                ))}
              </div>
            </section>
          ) : null}

          <section className="mt-10 rounded-2xl border border-ink/10 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-ink">Was this review useful?</h2>
                <p className="mt-0.5 text-xs text-ink/50">
                  Reactions change the reviewer&apos;s Trust Score and how highly
                  their next post ranks.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <form action={toggleReactionAction}>
                  <input type="hidden" name="reviewId" value={review.id} />
                  <SubmitButton
                    name="type"
                    value="helpful"
                    disabled={isOwn}
                    pendingLabel="Saving…"
                    className={
                      review.viewerReaction === "helpful"
                        ? "pill bg-forest text-white ring-forest"
                        : "pill bg-white text-forest ring-forest/25 hover:bg-mint disabled:opacity-50"
                    }
                  >
                    <ThumbsUpIcon className="size-4" />
                    Helpful · {review.helpfulCount}
                  </SubmitButton>
                </form>
                <form action={toggleReactionAction}>
                  <input type="hidden" name="reviewId" value={review.id} />
                  <SubmitButton
                    name="type"
                    value="suspicious"
                    disabled={isOwn}
                    pendingLabel="Saving…"
                    className={
                      review.viewerReaction === "suspicious"
                        ? "pill bg-rose-700 text-white ring-rose-700"
                        : "pill bg-white text-rose-700 ring-rose-200 hover:bg-rose-50 disabled:opacity-50"
                    }
                  >
                    <AlertIcon className="size-4" />
                    Suspicious · {review.suspiciousCount}
                  </SubmitButton>
                </form>
              </div>
            </div>
            {isOwn ? (
              <p className="mt-3 text-[11px] text-ink/40">
                You cannot react to your own review. That would be a vote ring of one.
              </p>
            ) : null}

            <details className="mt-4 border-t border-ink/10 pt-3">
              <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-xs font-semibold text-ink/45 hover:text-rose-700">
                <FlagIcon className="size-3.5" />
                Report this review
              </summary>
              {profile ? (
                <form action={reportAction} className="mt-3 grid gap-2.5">
                  <input type="hidden" name="targetType" value="review" />
                  <input type="hidden" name="targetId" value={review.id} />
                  <input type="hidden" name="path" value={`/reviews/${review.id}`} />
                  <div className="grid gap-2.5 sm:grid-cols-[1fr_1.4fr]">
                    <select name="reason" required className="select" aria-label="Report reason">
                      <option value="">Choose a reason</option>
                      <option>Suspected fake review</option>
                      <option>Undisclosed sponsorship</option>
                      <option>Abuse or harassment</option>
                      <option>Personal information</option>
                      <option>Copyright</option>
                    </select>
                    <input
                      name="detail"
                      maxLength={1000}
                      placeholder="What should the moderator know?"
                      className="input"
                    />
                  </div>
                  <SubmitButton className="btn-secondary w-fit text-xs" pendingLabel="Sending…">
                    Send report
                  </SubmitButton>
                </form>
              ) : (
                <p className="mt-2 text-xs text-ink/50">
                  <Link href="/login" className="link-underline font-semibold text-forest">Sign in</Link>{" "}
                  to report content.
                </p>
              )}
            </details>
          </section>

          <section id="comments" className="mt-10">
            <h2 className="font-display text-2xl text-ink">
              Conversation <span className="text-base text-ink/40">({review.comments.length})</span>
            </h2>

            <div className="mt-4 space-y-4">
              {review.comments.map((comment) => (
                <div key={comment.id} className="card p-4">
                  <div className="flex items-start gap-3">
                    <Avatar name={comment.author.displayName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-ink">
                          {comment.author.displayName}
                        </span>
                        <TierBadge tier={visualTier(comment.author.tier)} size={16} />
                        <span className="text-[10px] text-ink/40">
                          {timeAgo(comment.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-ink/70">
                        {comment.body}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
              {review.comments.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-ink/15 p-5 text-sm text-ink/50">
                  No replies yet. Ask about sizing, delivery or how the product
                  held up.
                </p>
              ) : null}
            </div>

            {profile ? (
              <form action={postCommentAction} className="card mt-4 p-4">
                <input type="hidden" name="reviewId" value={review.id} />
                <label htmlFor="comment" className="label">Add a reply</label>
                <textarea
                  id="comment"
                  name="body"
                  required
                  minLength={2}
                  maxLength={2000}
                  rows={3}
                  className="textarea min-h-24"
                  placeholder="Ask a question or share your own experience with this product."
                />
                <div className="mt-3 flex items-center justify-between gap-3">
                  <p className="text-[11px] text-ink/40">
                    No personal information. No medical advice. Be useful.
                  </p>
                  <SubmitButton className="btn-primary text-xs" pendingLabel="Posting…">
                    Post reply
                  </SubmitButton>
                </div>
              </form>
            ) : (
              <div className="card mt-4 flex flex-wrap items-center justify-between gap-3 p-4">
                <p className="text-sm text-ink/60">Sign in to join the conversation.</p>
                <Link href="/login" className="btn-primary text-xs">Sign in</Link>
              </div>
            )}
          </section>
        </article>

        <aside className="space-y-5 lg:sticky lg:top-28 lg:self-start">
          <div className="card p-5">
            <div className="flex items-center gap-3">
              <Avatar name={review.author.displayName} size="lg" imageUrl={review.author.avatarUrl} />
              <div className="min-w-0">
                <p className="truncate font-display text-xl text-ink">
                  {review.author.displayName}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <TierBadge tier={visualTier(review.author.tier)} size={22} />
                  <span className="text-[11px] font-semibold text-ink/40">
                    {review.author.trustScore}/100
                  </span>
                </div>
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-ink/60">{review.author.bio}</p>
            <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-ink/10 pt-4 text-center">
              <div>
                <dt className="text-[10px] uppercase tracking-wide text-ink/40">Reviews</dt>
                <dd className="font-display text-xl text-forest">
                  {authorDashboard?.breakdown.reviewCount ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wide text-ink/40">Helpful</dt>
                <dd className="font-display text-xl text-forest">
                  {authorDashboard?.breakdown.helpful ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] uppercase tracking-wide text-ink/40">Since</dt>
                <dd className="mt-1 text-xs font-semibold text-ink/70">
                  {new Date(review.author.joinedAt).getFullYear()}
                </dd>
              </div>
            </dl>
          </div>

          <div className="card p-5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-ink/40">
              The verdict
            </p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="font-display text-2xl text-ink">
                {OUTCOME_META[review.outcome].label}
              </span>
              <OutcomePill outcome={review.outcome} />
            </div>
            <Stars rating={review.rating} size="lg" className="mt-2" />
            <p className="mt-3 text-xs leading-relaxed text-ink/50">
              One buyer&apos;s experience after {review.durationUsed ?? "unknown use"}.
              Check the product page for the full outcome split before you decide.
            </p>
            <Link
              href={`/products/${review.product.slug}`}
              className="btn-secondary mt-4 w-full text-xs"
            >
              See all reviews of this product
            </Link>
          </div>

          <div className="rounded-2xl border border-forest/15 bg-mint/60 p-5">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-forest">
              <ShieldIcon className="size-4" />
              Why this ranks here
            </p>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-forest/80">
              <li>Reviewer trust carries the most weight (60%).</li>
              <li>Photos, video and a stated duration add evidence.</li>
              <li>Helpful reactions lift it; Suspicious reactions pull it down.</li>
              <li>Shops and brands cannot pay for a higher position.</li>
            </ul>
          </div>

          {canModerate(profile) ? (
            <div className="rounded-2xl border border-ink/10 bg-white p-5">
              <p className="text-xs font-bold uppercase tracking-wide text-ink/40">
                Moderator
              </p>
              <p className="mt-2 text-xs leading-relaxed text-ink/55">
                This review is {review.status}. Open the queue to approve, remove
                or handle reports.
              </p>
              <Link href="/moderation" className="btn-secondary mt-3 w-full text-xs">
                Open moderation queue
              </Link>
            </div>
          ) : null}

          <p className="px-1 text-[10px] leading-relaxed text-ink/35">
            Results vary. This is not medical advice. If a product caused harm,
            stop using it and speak to a professional.
          </p>
        </aside>
      </div>
    </div>
  );
}
