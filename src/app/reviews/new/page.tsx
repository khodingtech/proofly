import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { getSessionProfile, listProducts, listShops } from "@/lib/db";
import { NewReviewForm } from "@/components/new-review-form";
import { Avatar } from "@/components/avatar";
import { TrustBadge } from "@/components/trust-badge";
import { CameraIcon, CheckIcon, ClockIcon, ShieldIcon } from "@/components/icons";

export const metadata: Metadata = {
  title: "Post a review",
  description:
    "Share evidence-first feedback on a product you actually bought, and help the next South African shopper decide.",
};

export default async function NewReviewPage() {
  const profile = await getSessionProfile();
  if (!profile) redirect("/login?next=/reviews/new");

  const [products, shops] = await Promise.all([listProducts(), listShops()]);

  return (
    <div className="container-page py-10 md:py-14">
      <div className="max-w-2xl">
        <p className="eyebrow">Post evidence, not hype</p>
        <h1 className="mt-2 font-display text-4xl text-ink sm:text-5xl">
          What did you actually use?
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink/60">
          The best review answers the question the listing avoids: did it work,
          how long did it take, and was the item what it claimed to be? Photos and
          a stated duration carry extra weight in the Trust Score.
        </p>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
        <NewReviewForm products={products} shops={shops} profile={profile} />

        <aside className="space-y-5 lg:sticky lg:top-28 lg:self-start">
          <div className="card p-5">
            <div className="flex items-center gap-3">
              <Avatar name={profile.displayName} size="lg" imageUrl={profile.avatarUrl} />
              <div className="min-w-0">
                <p className="truncate font-display text-lg text-ink">
                  {profile.displayName}
                </p>
                <div className="mt-1 flex items-center gap-1.5">
                  <TrustBadge tier={profile.tier} size="sm" />
                  <span className="text-[11px] font-semibold text-ink/40">
                    {profile.trustScore}/100
                  </span>
                </div>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-ink/50">
              {profile.tier === "new"
                ? "New accounts get a human check before publishing. It usually takes under 24 hours."
                : "Your review publishes immediately and carries your trust weight in the feed."}
            </p>
            <Link href="/dashboard" className="btn-secondary mt-4 w-full text-xs">
              View your trust profile
            </Link>
          </div>

          <div className="card p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-ink/40">
              What earns weight
            </p>
            <ul className="mt-3 space-y-3 text-xs leading-relaxed text-ink/65">
              <li className="flex gap-2.5">
                <CameraIcon className="mt-0.5 size-4 shrink-0 text-forest" />
                Photos or short video of the product in real life.
              </li>
              <li className="flex gap-2.5">
                <ClockIcon className="mt-0.5 size-4 shrink-0 text-forest" />
                A specific duration: “12 weeks”, not “a while”.
              </li>
              <li className="flex gap-2.5">
                <CheckIcon className="mt-0.5 size-4 shrink-0 text-forest" />
                Delivery time and condition — uniquely South African data.
              </li>
              <li className="flex gap-2.5">
                <ShieldIcon className="mt-0.5 size-4 shrink-0 text-forest" />
                Honest disclosure of free products or commission.
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
              Please do not
            </p>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-amber-900/75">
              <li>Accuse a person or company of fraud without evidence.</li>
              <li>Give medical advice or promise a cure.</li>
              <li>Post someone else&apos;s photos or words.</li>
              <li>Accept payment for a positive rating.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
