import Link from "next/link";
import type { Metadata } from "next";
import {
  getHomeData,
  getSessionProfile,
  listCodes,
  listReviews,
  listShops,
} from "@/lib/db";
import type { CodeWithStats, ReviewCard as ReviewCardType } from "@/lib/types";
import { expiryLabel, pluralise } from "@/lib/format";
import { TIER_COPY } from "@/lib/trust";
import { visualOutcome, visualTier } from "@/lib/visuals";
import { Carousel } from "@/components/Carousel";
import { Tilt3D } from "@/components/Tilt3D";
import { Reveal } from "@/components/Reveal";
import { Marquee } from "@/components/Marquee";
import { DecorBackground, WaveDivider } from "@/components/Decor";
import { EmptyState } from "@/components/empty-state";
import { ShopBadge } from "@/components/ShopBadge";
import { RatingStars } from "@/components/RatingStars";
import { OutcomeIcon, TierBadge } from "@/components/TierBadge";
import { CopyCodeButton } from "@/components/copy-code-button";
import {
  AlertIcon,
  ArrowRightIcon,
  BookmarkIcon,
  CameraIcon,
  CheckIcon,
  SearchIcon,
  TagIcon,
  ThumbsUpIcon,
} from "@/components/icons";

export const metadata: Metadata = {
  title: "Proofly — Know it works. Before you pay.",
  description:
    "Evidence-first product reviews and working discount codes from real South African shoppers. Know if it works, and whether it's legit, before you pay.",
};

// Tier copy comes from the single source of truth so the home page can never
// drift from the rules the Trust Score actually applies.
const TIERS = (["new", "contributor", "trusted", "verified"] as const).map(
  (tier) => {
    const { label, description } = TIER_COPY[tier];
    return {
      tier,
      line: `${label} — ${description.charAt(0).toLowerCase()}${description.slice(1)}`,
    };
  },
);

const STEPS = [
  {
    icon: SearchIcon,
    title: "Read",
    body: "Search real outcomes before you spend. Every review states how long the product was used.",
  },
  {
    icon: CameraIcon,
    title: "Post",
    body: "Share what you bought, how long you used it and what actually happened.",
  },
  {
    icon: BookmarkIcon,
    title: "Save",
    body: "Copy a code that still works, then vote on it after checkout so stale codes drop off.",
  },
];

function HomeReviewCard({ review }: { review: ReviewCardType }) {
  const photo = review.media[0];

  return (
    <article className="pf-card flex h-full flex-col overflow-hidden">
      {photo ? (
        <Link href={`/reviews/${review.id}`} aria-label={review.title}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo.url}
            alt={review.product.name}
            width={1200}
            height={675}
            loading="lazy"
            className="aspect-[16/9] w-full object-cover"
          />
        </Link>
      ) : null}

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ShopBadge slug={review.shop.slug} name={review.shop.name} />
          <OutcomeIcon
            outcome={visualOutcome(review.outcome)}
            size={16}
            withLabel
          />
        </div>

        <h3 className="font-display text-lg leading-snug text-ink">
          <Link href={`/reviews/${review.id}`} className="hover:text-forest">
            {review.title}
          </Link>
        </h3>

        <div className="flex flex-wrap items-center gap-2 text-xs text-ink/65">
          <RatingStars value={review.rating} size={14} />
          <span className="font-semibold text-ink/70">
            {review.rating.toFixed(1)}
          </span>
          {review.durationUsed ? <span>· Used {review.durationUsed}</span> : null}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-ink/10 pt-3 text-xs text-ink/65">
          <span className="inline-flex items-center gap-1">
            <ThumbsUpIcon className="size-3.5" aria-hidden="true" />
            {review.helpfulCount} helpful
          </span>
          <span className="inline-flex items-center gap-1.5">
            <TierBadge tier={visualTier(review.author.tier)} size={16} />
            <span className="truncate font-semibold text-ink/70">
              {review.author.displayName}
            </span>
          </span>
        </div>
      </div>
    </article>
  );
}

function HomeCodeCard({ code }: { code: CodeWithStats }) {
  return (
    <article className="pf-card flex h-full flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ShopBadge slug={code.shop.slug} name={code.shop.name} />
        <span className="text-[11px] font-medium text-ink/65">
          {expiryLabel(code.expiresAt)}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded-lg border border-dashed border-forest/30 bg-mint/60 px-2.5 py-1 font-mono text-base font-bold tracking-wider text-forest">
          {code.code}
        </code>
        <CopyCodeButton code={code.code} size="sm" />
      </div>

      <p className="text-sm font-semibold text-ink">{code.discount}</p>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 pt-3 text-xs">
        <span className="inline-flex items-center gap-1 font-semibold text-forest">
          <CheckIcon className="size-3.5" aria-hidden="true" />
          Worked {code.worked}
        </span>
        <span className="inline-flex items-center gap-1 font-semibold text-rose-700">
          <AlertIcon className="size-3.5" aria-hidden="true" />
          Failed {code.failed}
        </span>
      </div>
    </article>
  );
}

export default async function HomePage() {
  const profile = await getSessionProfile();
  const viewerId = profile?.id ?? null;

  const [data, shops, helpful, allCodes] = await Promise.all([
    getHomeData(viewerId),
    listShops(),
    listReviews({ sort: "helpful" }, viewerId),
    listCodes(null, viewerId),
  ]);

  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const topReviews = helpful
    .filter((review) => new Date(review.createdAt).getTime() >= cutoff)
    .slice(0, 8);

  const freshCodes = allCodes
    .filter((code) => !code.expired)
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
    .slice(0, 8);

  return (
    <div>
      {/* 1. Hero on the aurora background */}
      <section className="pf-aurora border-b border-ink/10">
        <span
          aria-hidden="true"
          className="pf-parallax pointer-events-none absolute right-8 top-10 hidden size-44 rounded-full border border-forest/15 md:block"
        />
        <div className="container-page relative grid gap-10 py-12 md:py-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
          <div>
            <p className="eyebrow">South African · cross-shop · evidence-first</p>
            <h1 className="mt-4 text-balance font-display text-5xl leading-[1.02] tracking-tight text-ink sm:text-6xl">
              Know it works.
              <br />
              Before you pay.
            </h1>
            <p className="mt-5 max-w-xl text-pretty text-lg leading-relaxed text-ink/70">
              Evidence-first reviews and working discount codes from real South
              African shoppers.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/reviews" className="pf-btn">
                Browse reviews
                <ArrowRightIcon className="size-4" aria-hidden="true" />
              </Link>
              <Link href="/codes" className="pf-btn pf-btn--glass">
                <TagIcon className="size-4" aria-hidden="true" />
                Share a code
              </Link>
            </div>

            <p className="mt-5 inline-flex items-center gap-2 text-xs font-medium text-ink/60">
              <span className="size-1.5 rounded-full bg-forest" aria-hidden="true" />
              {pluralise(data.stats.reviews, "published review")} ·{" "}
              {pluralise(data.stats.codes, "live code")} · {data.stats.shops} shops
            </p>
          </div>

          <div className="relative mx-auto w-full max-w-md">
            <Tilt3D>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/visuals/hero-phone.svg"
                alt="The Proofly app showing a verified product review"
                width={720}
                height={670}
                loading="eager"
                fetchPriority="high"
                className="h-auto w-full"
              />
            </Tilt3D>

            <div
              className="pf-glass pf-float absolute -left-1 top-6 px-4 py-3 sm:left-2"
              style={{ animationDelay: "0s" }}
            >
              <p className="font-display text-2xl leading-none text-ink">
                {data.stats.reviews}
              </p>
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-ink/65">
                Published reviews
              </p>
            </div>

            <div
              className="pf-glass pf-float absolute -right-1 bottom-10 px-4 py-3 sm:right-2"
              style={{ animationDelay: "1.6s" }}
            >
              <p className="font-display text-2xl leading-none text-ink">
                {data.stats.codes}
              </p>
              <p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-ink/65">
                Live codes
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Hero carousel */}
      <section className="container-page pt-10">
        <Carousel label="What Proofly gives you" variant="hero" autoplayMs={6000}>
          <div className="pf-card flex min-h-[260px] flex-col justify-center gap-4 p-6 sm:p-8">
            <p className="eyebrow">Real reviews, real results</p>
            <h2 className="font-display text-2xl leading-tight text-ink sm:text-3xl">
              Every review states how long the product was used.
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-ink/65">
              Photos, delivery notes and outcomes — worked, partly worked,
              didn&apos;t work or looks fake. Search before you spend.
            </p>
            <div className="grid grid-cols-3 gap-3 text-center">
              {[
                { value: data.stats.reviews, label: "Reviews" },
                { value: data.stats.shops, label: "Shops" },
                { value: data.stats.helpful, label: "Helpful votes" },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl bg-cream p-3">
                  <p className="font-display text-2xl text-forest">{stat.value}</p>
                  <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink/70">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="pf-card flex min-h-[260px] flex-col gap-4 p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="eyebrow">Working discount codes</p>
                <h2 className="mt-1 font-display text-2xl leading-tight text-ink sm:text-3xl">
                  Codes that still work.
                </h2>
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/decor/ticket.svg"
                alt=""
                width={160}
                height={60}
                loading="lazy"
                className="h-auto w-32 sm:w-40"
              />
            </div>
            <ul className="grid gap-2">
              {data.codes.slice(0, 3).map((code) => (
                <li
                  key={code.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-cream px-3 py-2"
                >
                  <span className="inline-flex items-center gap-2">
                    <ShopBadge slug={code.shop.slug} name={code.shop.name} />
                    <code className="font-mono text-sm font-bold tracking-wider text-forest">
                      {code.code}
                    </code>
                  </span>
                  <span className="text-xs text-ink/60">{code.discount}</span>
                </li>
              ))}
            </ul>
            <Link href="/codes" className="text-xs font-semibold text-forest link-underline">
              Open the code board
            </Link>
          </div>

          <div className="pf-card flex min-h-[260px] flex-col gap-4 p-6 sm:p-8">
            <div>
              <p className="eyebrow">Verified reviewers</p>
              <h2 className="mt-1 font-display text-2xl leading-tight text-ink sm:text-3xl">
                Trust you can see at a glance.
              </h2>
            </div>
            <ul className="grid gap-2.5">
              {TIERS.map((item) => (
                <li key={item.tier} className="flex items-center gap-3 text-sm text-ink/70">
                  <TierBadge tier={item.tier} size={22} />
                  <span>{item.line}</span>
                </li>
              ))}
            </ul>
          </div>
        </Carousel>
      </section>

      {/* 3. Shop marquee */}
      <section className="mt-8 border-y border-ink/10 bg-white/60 py-5">
        <Marquee label="Shops covered by Proofly">
          {shops.map((shop) => (
            <ShopBadge key={shop.id} slug={shop.slug} name={shop.name} />
          ))}
        </Marquee>
      </section>

      {/* 4. Top reviews this week */}
      <Reveal>
        <section className="container-page py-14 md:py-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Most helpful</p>
              <h2 className="mt-2 font-display text-3xl text-ink sm:text-4xl">
                Top reviews this week
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink/60">
                The most helpful published reviews from the last 30 days.
              </p>
            </div>
            <Link href="/reviews?sort=helpful" className="btn-secondary text-xs">
              All reviews
              <ArrowRightIcon className="size-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-7">
            {topReviews.length >= 3 ? (
              <Carousel label="Top reviews this week" variant="cards">
                {topReviews.map((review) => (
                  <HomeReviewCard key={review.id} review={review} />
                ))}
              </Carousel>
            ) : (
              <EmptyState
                kind="reviews"
                title="Not enough helpful reviews yet"
                body="Once at least three published reviews collect helpful votes in the last 30 days, they will appear here."
                action={{ href: "/reviews", label: "Browse all reviews" }}
              />
            )}
          </div>
        </section>
      </Reveal>

      {/* 5. Fresh discount codes */}
      <Reveal>
        <section className="border-y border-ink/10 bg-white/60">
          <div className="container-page py-14 md:py-16">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="eyebrow">Codes with proof</p>
                <h2 className="mt-2 font-display text-3xl text-ink sm:text-4xl">
                  Fresh discount codes
                </h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink/60">
                  The newest active codes, voted on by shoppers after checkout.
                </p>
              </div>
              <Link href="/codes" className="btn-secondary text-xs">
                <TagIcon className="size-4" aria-hidden="true" />
                Open the code board
              </Link>
            </div>

            <div className="mt-7">
              {freshCodes.length > 0 ? (
                <Carousel label="Fresh discount codes" variant="cards">
                  {freshCodes.map((code) => (
                    <HomeCodeCard key={code.id} code={code} />
                  ))}
                </Carousel>
              ) : (
                <EmptyState
                  kind="codes"
                  title="No live codes right now"
                  body="If you used a code that worked, add it. If one failed, vote it down so the next shopper does not waste a cart."
                  action={{ href: "/codes", label: "Visit the code board" }}
                />
              )}
            </div>
          </div>
        </section>
      </Reveal>

      {/* 6. How Proofly works */}
      <Reveal>
        <section id="how-it-works" className="container-page scroll-mt-24 py-14 md:py-20">
          <div className="max-w-2xl">
            <p className="eyebrow">Trust is the product</p>
            <h2 className="mt-2 font-display text-3xl text-ink sm:text-4xl">
              How Proofly works
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink/60">
              Read the evidence, post your own, and save with codes the community
              keeps honest.
            </p>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <Reveal key={step.title} delay={index * 120}>
                  <div className="pf-card h-full p-6">
                    <div className="flex items-center justify-between">
                      <span className="grid size-11 place-items-center rounded-full bg-mint text-forest">
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <span className="font-display text-2xl text-ink/55">
                        0{index + 1}
                      </span>
                    </div>
                    <h3 className="mt-5 font-display text-xl text-ink">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink/65">
                      {step.body}
                    </p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </section>
      </Reveal>

      {/* 7. Trust tiers strip */}
      <Reveal>
        <section id="community-rules" className="container-page scroll-mt-24 pb-14 md:pb-20">
          <div className="pf-card grid gap-6 p-6 sm:p-8 lg:grid-cols-[0.7fr_1.3fr] lg:items-center">
            <div>
              <p className="eyebrow">Trust tiers</p>
              <h2 className="mt-2 font-display text-3xl text-ink">
                Earned, never bought.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-ink/60">
                Tiers come from approved reviews, verified evidence, account age
                and community reactions — with a human check at the top.
              </p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {TIERS.map((item) => (
                <li
                  key={item.tier}
                  className="flex items-start gap-2.5 rounded-xl bg-cream p-3 text-xs leading-relaxed text-ink/70"
                >
                  <TierBadge tier={item.tier} size={22} />
                  <span>{item.line}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </Reveal>

      {/* 8. Closing call to action */}
      <Reveal>
        <section id="independence" className="scroll-mt-24">
          <DecorBackground className="pf-decor--ink bg-forest text-white">
            <div className="container-page py-14 text-center md:py-20">
              <h2 className="mx-auto max-w-2xl text-balance font-display text-3xl leading-tight text-white sm:text-4xl">
                Ready to buy with evidence?
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-white/80">
                Money never changes a rating. Sponsored codes are labelled, and
                brands can reply but never rewrite a review.
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <Link href="/reviews" className="pf-btn">
                  Browse reviews
                  <ArrowRightIcon className="size-4" aria-hidden="true" />
                </Link>
                <Link href="/reviews/new" className="pf-btn pf-btn--glass">
                  <CameraIcon className="size-4" aria-hidden="true" />
                  Post a review
                </Link>
              </div>
            </div>
          </DecorBackground>
          <WaveDivider />
        </section>
      </Reveal>
    </div>
  );
}
