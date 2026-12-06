import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getProductPage, getSessionProfile } from "@/lib/db";
import { OUTCOME_META, pluralise } from "@/lib/format";
import { Stars } from "@/components/stars";
import { RatingStars } from "@/components/RatingStars";
import { ShopBadge } from "@/components/ShopBadge";
import { OutcomeIcon } from "@/components/TierBadge";
import { visualOutcome } from "@/lib/visuals";
import { OutcomeSplit } from "@/components/review-card";
import { ReviewCard } from "@/components/review-card";
import { CodeCard } from "@/components/code-card";
import { MediaTile } from "@/components/media-tile";
import { EmptyState } from "@/components/empty-state";
import {
  CameraIcon,
  CheckIcon,
  ShieldIcon,
  TagIcon,
} from "@/components/icons";

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const data = await getProductPage(slug, null);
  if (!data) return { title: "Product not found" };
  return {
    title: `Is ${data.product.name} legit? Reviews & codes`,
    description: `${pluralise(data.reviews.length, "review")} of ${data.product.name} from South African buyers. Outcomes, delivery times and working codes.`,
  };
}

export default async function ProductPage({ params }: PageProps) {
  const { slug } = await params;
  const profile = await getSessionProfile();
  const data = await getProductPage(slug, profile?.id ?? null);

  if (!data) notFound();

  const {
    product,
    brand,
    shop,
    reviews,
    codes,
    averageRating,
    outcomeCounts,
    evidenceCount,
    shopReviews,
  } = data;

  const total = reviews.length;
  const workedShare = total === 0 ? 0 : Math.round((outcomeCounts.worked / total) * 100);
  const fakeCount = outcomeCounts.looks_fake;

  return (
    <div className="container-page py-8 md:py-12">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-ink/45">
        <Link href="/" className="hover:text-forest">Home</Link>
        <span aria-hidden="true">/</span>
        <Link href="/reviews" className="hover:text-forest">Reviews</Link>
        <span aria-hidden="true">/</span>
        <span className="truncate text-ink/65">{product.name}</span>
      </nav>

      <section className="mt-6 grid gap-6 rounded-3xl border border-ink/10 bg-white p-5 md:grid-cols-[260px_1fr] md:p-7">
        <div className="aspect-square overflow-hidden rounded-2xl bg-sand">
          <MediaTile
            src={reviews.find((review) => review.media.length > 0)?.media[0]?.url ?? product.imageUrl}
            alt={product.name}
            label={product.name}
          />
        </div>

        <div className="flex flex-col">
          <div className="flex flex-wrap items-center gap-2">
            <span className="pill bg-cream text-ink/60 ring-ink/10">{product.category}</span>
            <ShopBadge slug={shop.slug} name={shop.name} />
            {brand.verified ? (
              <span className="pill bg-mint text-forest ring-forest/20">
                <CheckIcon className="size-3.5" />
                Verified brand
              </span>
            ) : null}
          </div>

          <h1 className="mt-3 text-balance font-display text-3xl leading-tight text-ink sm:text-4xl">
            {product.name}
          </h1>
          <p className="mt-1.5 text-sm text-ink/50">
            by {brand.name} · sold on {shop.name}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <span className="inline-flex items-center gap-2">
              <RatingStars value={averageRating} size={18} />
              <span className="text-xs text-ink/45">
                {averageRating.toFixed(1)} · from {pluralise(total, "review")}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs text-ink/50">
              <CameraIcon className="size-4" />
              {evidenceCount} with photo, video or duration
            </span>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-mint/70 p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-forest/60">
                Said it worked
              </p>
              <p className="mt-0.5 font-display text-2xl text-forest">{workedShare}%</p>
            </div>
            <div className="rounded-xl bg-cream p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-ink/40">
                Avg. rating
              </p>
              <p className="mt-0.5 font-display text-2xl text-ink">
                {total === 0 ? "—" : averageRating.toFixed(1)}
              </p>
            </div>
            <div className="rounded-xl bg-cream p-3">
              <p className="text-[10px] font-bold uppercase tracking-wide text-ink/40">
                Looked fake
              </p>
              <p className={fakeCount > 0 ? "mt-0.5 font-display text-2xl text-rose-700" : "mt-0.5 font-display text-2xl text-ink"}>
                {fakeCount}
              </p>
              <span className="mt-1 inline-flex text-ink/60">
                <OutcomeIcon outcome="looks-fake" size={14} withLabel />
              </span>
            </div>
          </div>

          <div className="mt-auto flex flex-wrap items-center gap-3 pt-5">
            <Link href="/reviews/new" className="btn-primary text-xs">
              <CameraIcon className="size-4" />
              Review this product
            </Link>
            {codes.length > 0 ? (
              <Link href="#codes" className="btn-secondary text-xs">
                <TagIcon className="size-4" />
                {pluralise(codes.length, "code")}
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">The evidence</p>
              <h2 className="mt-1 font-display text-3xl text-ink">
                What buyers reported
              </h2>
            </div>
            <Link href={`/reviews?q=${encodeURIComponent(product.name)}`} className="text-xs font-semibold text-forest link-underline">
              Search all mentions
            </Link>
          </div>

          {reviews.length > 0 ? (
            <div className="mt-5 grid gap-5 sm:grid-cols-2">
              {reviews.map((review) => (
                <ReviewCard key={review.id} review={review} />
              ))}
            </div>
          ) : (
            <div className="mt-5">
              <EmptyState
                kind="reviews"
                title="No reviews for this product yet"
                body="Be the first. A clear timeline and one honest photo are worth more than a perfect write-up."
                action={{ href: "/reviews/new", label: "Review this product" }}
              />
            </div>
          )}

          {codes.length > 0 ? (
            <section id="codes" className="mt-10">
              <p className="eyebrow">Codes for this product</p>
              <h2 className="mt-1 font-display text-3xl text-ink">Still working?</h2>
              <div className="mt-5 grid gap-4">
                {codes.map((code) => (
                  <CodeCard key={code.id} code={code} signedIn={Boolean(profile)} />
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="space-y-5 lg:sticky lg:top-28 lg:self-start">
          <div className="card p-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink/40">
              The short answer
            </p>
            <p className="mt-2 text-sm leading-relaxed text-ink/70">
              {total === 0
                ? "No community evidence yet. Treat the listing as unproven."
                : fakeCount > 0
                  ? `${fakeCount} of ${total} reviewers said the item or listing looked counterfeit. Check the seller and the serial number before ordering.`
                  : workedShare >= 70
                    ? `${workedShare}% of reviewers said it worked after real use. Read the timelines before you buy — results are rarely instant.`
                    : `Only ${workedShare}% of reviewers said it clearly worked. Read the caveats and the delivery notes first.`}
            </p>
            <div className="mt-4">
              <OutcomeSplit counts={outcomeCounts} total={total} />
            </div>
          </div>

          <div className="card p-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink/40">
              At a glance
            </p>
            <dl className="mt-3 space-y-3 text-xs">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-ink/45">Category</dt>
                <dd className="text-right font-medium text-ink">{product.category}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-ink/45">Brand</dt>
                <dd className="text-right font-medium text-ink">{brand.name}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-ink/45">Shop</dt>
                <dd className="text-right font-medium text-ink">{shop.name}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-ink/45">Affiliate programme</dt>
                <dd className="text-right font-medium text-ink">
                  {shop.affiliate ? "Active, always disclosed" : "Not confirmed"}
                </dd>
              </div>
            </dl>
            <Link href={`/reviews?shop=${shop.slug}`} className="btn-secondary mt-4 w-full text-xs">
              More from {shop.name}
            </Link>
          </div>

          {shopReviews.length > 0 ? (
            <div className="card p-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink/40">
                Also from {shop.name}
              </p>
              <ul className="mt-3 divide-y divide-ink/10">
                {shopReviews.map((review) => (
                  <li key={review.id} className="py-3 first:pt-0 last:pb-0">
                    <Link href={`/reviews/${review.id}`} className="group block">
                      <p className="text-xs font-semibold leading-snug text-ink group-hover:text-forest">
                        {review.title}
                      </p>
                      <p className="mt-1 text-[10px] text-ink/40">
                        {review.product.name} · {review.outcome === "worked" ? "Worked" : OUTCOME_META[review.outcome].label}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="rounded-2xl border border-forest/15 bg-mint/60 p-5">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-forest">
              <ShieldIcon className="size-4" />
              How this page is ranked
            </p>
            <p className="mt-2 text-xs leading-relaxed text-forest/80">
              Reviews are ordered by reviewer trust, evidence and community
              reactions. The shop cannot pay for placement, and every sponsored
              code is labelled.
            </p>
          </div>

          <p className="px-1 text-[10px] leading-relaxed text-ink/35">
            Prices and availability change. Always check the current listing
            before paying. Nothing here is medical advice.
          </p>
        </aside>
      </div>
    </div>
  );
}
