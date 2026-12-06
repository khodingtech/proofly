import Link from "next/link";
import type { Metadata } from "next";
import { getSessionProfile } from "@/lib/db";
import { isSupabaseConfigured } from "@/lib/config";
import { signOutAction } from "@/app/actions";
import { LoginForm } from "@/components/login-form";
import { Avatar } from "@/components/avatar";
import { Logo } from "@/components/logo";
import { TrustBadge } from "@/components/trust-badge";
import { ArrowRightIcon, CameraIcon, ShieldIcon, ThumbsUpIcon } from "@/components/icons";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to post evidence-first reviews, vote on codes and build your trust profile.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const profile = await getSessionProfile();
  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  return (
    <div className="container-page py-12 md:py-20">
      <div className="mx-auto grid max-w-4xl gap-8 md:grid-cols-2 md:items-start">
        <div>
          <Logo className="mb-6" size="lg" />
          <p className="eyebrow">Welcome back</p>
          <h1 className="mt-2 font-display text-4xl text-ink sm:text-5xl">
            {profile ? "You're signed in." : "Sign in to Proofly."}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-ink/60">
            Reviews, votes and codes are tied to an account so the community can
            spot vote rings and reward evidence.
          </p>

          {error ? (
            <p className="mt-4 rounded-xl bg-rose-50 p-3 text-xs text-rose-800">{error}</p>
          ) : null}

          <div className="card mt-6 p-6">
            {profile ? (
              <div>
                <div className="flex items-center gap-3">
                  <Avatar name={profile.displayName} size="lg" imageUrl={profile.avatarUrl} />
                  <div>
                    <p className="font-display text-xl text-ink">{profile.displayName}</p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <TrustBadge tier={profile.tier} />
                      <span className="text-[11px] font-semibold text-ink/40">
                        {profile.trustScore}/100
                      </span>
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-ink/50">
                  {isSupabaseConfigured
                    ? "Your session is active. Head to your dashboard to see your reviews and score."
                    : "Demo mode signs you in as the community moderator so every flow can be tested without an account."}
                </p>
                <Link href="/dashboard" className="btn-primary mt-4 w-full">
                  Open your dashboard
                  <ArrowRightIcon className="size-4" />
                </Link>
                {isSupabaseConfigured ? (
                  <form action={signOutAction} className="mt-2">
                    <button type="submit" className="btn-secondary w-full text-xs">
                      Sign out
                    </button>
                  </form>
                ) : null}
              </div>
            ) : (
              <LoginForm />
            )}
          </div>
        </div>

        <aside className="space-y-5 md:pt-16">
          <div className="card p-6">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-ink/40">
              What signing in unlocks
            </p>
            <ul className="mt-4 space-y-4 text-sm leading-relaxed text-ink/65">
              <li className="flex gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-mint text-forest">
                  <CameraIcon className="size-5" />
                </span>
                Post photo and video reviews with the timeline that matters.
              </li>
              <li className="flex gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-mint text-forest">
                  <ThumbsUpIcon className="size-5" />
                </span>
                Rate other reviews Helpful or Suspicious and shape the ranking.
              </li>
              <li className="flex gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-mint text-forest">
                  <ShieldIcon className="size-5" />
                </span>
                Build a Trust Score and earn tiers and badges honestly.
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-ink/10 bg-white p-5">
            <p className="text-xs font-bold text-ink">POPIA, plainly</p>
            <p className="mt-2 text-[11px] leading-relaxed text-ink/50">
              We collect the minimum needed for an account and a review. Purchase
              proof is stored privately and kept only while it is needed for
              verification or a dispute. You can request access, correction or
              deletion. Read the{" "}
              <Link href="/privacy" className="font-semibold text-forest link-underline">
                privacy notice
              </Link>
              .
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
