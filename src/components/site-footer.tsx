import Link from "next/link";
import type { Profile } from "@/lib/types";
import { canModerate, isSupabaseConfigured } from "@/lib/db";
import { Logo } from "./logo";

export function SiteFooter({ profile }: { profile: Profile | null }) {
  return (
    <footer className="mt-20 bg-ink text-cream">
      <div className="container-page grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo tone="light" />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-cream/65">
            Real reviews. Real results. Buy with confidence. Evidence-first
            product reviews and working discount codes for South African online
            shoppers.
          </p>
          <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-cream/15 px-3 py-1 text-[11px] font-medium text-cream/60">
            <span className="size-1.5 rounded-full bg-leaf" />
            Built in South Africa · POPIA-minded
          </p>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-cream/60">
            Explore
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm text-cream/70">
            <li><Link href="/reviews" className="hover:text-white">Reviews</Link></li>
            <li><Link href="/codes" className="hover:text-white">Discount codes</Link></li>
            <li><Link href="/reviews/new" className="hover:text-white">Post a review</Link></li>
            <li><Link href="/dashboard" className="hover:text-white">Your dashboard</Link></li>
            {canModerate(profile) ? (
              <li><Link href="/moderation" className="hover:text-white">Moderation queue</Link></li>
            ) : null}
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-bold uppercase tracking-[0.16em] text-cream/60">
            The rules
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm text-cream/70">
            <li><Link href="/#independence" className="hover:text-white">Independence rule</Link></li>
            <li><Link href="/#how-it-works" className="hover:text-white">How the Trust Score works</Link></li>
            <li><Link href="/#community-rules" className="hover:text-white">Community rules</Link></li>
            <li><Link href="/privacy" className="hover:text-white">Privacy notice</Link></li>
            <li><Link href="/login" className="hover:text-white">Sign in</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-cream/10">
        <div className="container-page flex flex-col gap-2 py-6 pb-20 text-[11px] text-cream/60 sm:flex-row sm:items-center sm:justify-between md:pb-6">
          <p>© {new Date().getFullYear()} Proofly (working name). All rights reserved.</p>
          <p>
            Reviews are user-generated. Results vary and nothing here is medical
            advice.
            {!isSupabaseConfigured ? " Scaffold demo — no live payments or ads." : null}
          </p>
          <p className="sm:text-right">
            Shop names and logos are trademarks of their respective owners.
          </p>
        </div>
      </div>
    </footer>
  );
}
