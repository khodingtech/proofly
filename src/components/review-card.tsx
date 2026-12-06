import Link from "next/link";
import type { ReviewCard as ReviewCardType } from "@/lib/types";
import { OUTCOME_META, excerpt, timeAgo, cn } from "@/lib/format";
import { visualOutcome, visualTier } from "@/lib/visuals";
import { Avatar } from "./avatar";
import { RatingStars } from "./RatingStars";
import { ShopBadge } from "./ShopBadge";
import { OutcomeIcon, TierBadge } from "./TierBadge";
import { MediaTile } from "./media-tile";
import { ClockIcon, ThumbsUpIcon } from "./icons";

export function ReviewCard({
  review,
  className = "",
}: {
  review: ReviewCardType;
  className?: string;
}) {
  return (
    <article
      className={cn(
        "card group flex flex-col overflow-hidden transition-shadow hover:shadow-md",
        className,
      )}
    >
      <Link
        href={`/reviews/${review.id}`}
        className="relative block aspect-[16/9] overflow-hidden bg-sand"
        aria-label={`Read the review: ${review.title}`}
      >
        <MediaTile
          src={review.media[0]?.url}
          alt={review.product.name}
          label={review.product.name}
          type={review.media[0]?.type}
          className="transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <span className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <span className="inline-flex items-center rounded-full bg-white/95 px-2.5 py-1 text-ink shadow-sm ring-1 ring-black/5">
            <OutcomeIcon
              outcome={visualOutcome(review.outcome)}
              size={16}
              withLabel
            />
          </span>
          <ShopBadge slug={review.shop.slug} name={review.shop.name} />
        </span>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink/65">
          {review.product.category}
          <span className="mx-1.5 text-ink/25">·</span>
          {review.brand.name}
        </p>
        <h3 className="mt-1.5 font-display text-xl leading-snug text-ink">
          <Link href={`/reviews/${review.id}`} className="hover:text-forest">
            {review.title}
          </Link>
        </h3>
        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-ink/65">
          {excerpt(review.body, 150)}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink/65">
          <span className="inline-flex items-center gap-1.5">
            <RatingStars value={review.rating} size={14} />
            <span className="font-semibold text-ink/70">
              {review.rating.toFixed(1)}
            </span>
          </span>
          {review.durationUsed ? (
            <span className="inline-flex items-center gap-1">
              <ClockIcon className="size-3.5" />
              Used {review.durationUsed}
            </span>
          ) : null}
          <span>{timeAgo(review.createdAt)}</span>
        </div>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-ink/10 pt-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={review.author.displayName} size="sm" />
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                <span className="truncate">{review.author.displayName}</span>
                <TierBadge tier={visualTier(review.author.tier)} size={16} />
              </p>
              <p className="mt-0.5 text-[10px] font-semibold text-ink/65">
                {review.author.trustScore} trust
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3 text-xs text-ink/65">
            <span className="inline-flex items-center gap-1">
              <ThumbsUpIcon className="size-3.5" />
              {review.helpfulCount}
            </span>
            <span>{review.commentCount} replies</span>
          </div>
        </div>
      </div>
    </article>
  );
}

export function OutcomeSplit({
  counts,
  total,
}: {
  counts: Record<string, number>;
  total: number;
}) {
  const rows = (["worked", "partly", "didnt_work", "looks_fake"] as const).map(
    (outcome) => ({
      outcome,
      count: counts[outcome] ?? 0,
      meta: OUTCOME_META[outcome],
    }),
  );

  return (
    <div className="space-y-2.5">
      {rows.map(({ outcome, count, meta }) => {
        const pct = total === 0 ? 0 : Math.round((count / total) * 100);
        return (
          <div key={outcome} className="flex items-center gap-3 text-xs">
            <span className="w-28 shrink-0 font-medium text-ink/70">
              <OutcomeIcon
                outcome={visualOutcome(outcome)}
                size={14}
                withLabel
              />
            </span>
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-ink/5">
              <span
                className={cn("block h-full rounded-full", meta.dot)}
                style={{ width: `${pct}%` }}
              />
            </span>
            <span className="w-10 shrink-0 text-right font-semibold text-ink/65">
              {pct}%
            </span>
          </div>
        );
      })}
    </div>
  );
}
