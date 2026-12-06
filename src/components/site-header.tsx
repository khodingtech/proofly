import Link from "next/link";
import type { Profile } from "@/lib/types";
import { canModerate, isSupabaseConfigured } from "@/lib/db";
import { LogoLink } from "./logo";
import { Avatar } from "./avatar";
import { PlusIcon } from "./icons";

const NAV = [
  { href: "/reviews", label: "Reviews" },
  { href: "/codes", label: "Codes" },
];

export function SiteHeader({ profile }: { profile: Profile | null }) {
  return (
    <>
      {/* Demo notice scrolls away; only the nav itself stays sticky. */}
      {!isSupabaseConfigured ? (
        <div className="bg-ink px-4 py-1.5 text-center text-[11px] font-medium tracking-wide text-cream/80">
          Demo mode — running on seeded data.{" "}
          <Link
            href="/dashboard"
            className="underline decoration-cream/30 underline-offset-2 hover:text-white"
          >
            Explore the prototype
          </Link>
        </div>
      ) : null}

      <header className="pf-nav pf-glass">
        <div className="container-page flex h-16 items-center justify-between gap-4">
          <LogoLink />

          <nav className="hidden items-center gap-1 sm:flex" aria-label="Main">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-full px-3.5 py-2 text-sm font-medium text-ink/70 transition-colors hover:bg-ink/5 hover:text-ink"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {canModerate(profile) ? (
              <Link
                href="/moderation"
                className="hidden rounded-full px-3 py-2 text-sm font-medium text-ink/70 hover:bg-ink/5 hover:text-ink sm:inline-flex"
              >
                Queue
              </Link>
            ) : null}
            <Link href="/reviews/new" className="pf-btn hidden sm:inline-flex">
              <PlusIcon className="size-4" aria-hidden="true" />
              Post a review
            </Link>
            {profile ? (
              <Link
                href="/dashboard"
                className="ml-0.5 inline-flex items-center gap-1.5 rounded-full transition-opacity hover:opacity-80"
              >
                <Avatar
                  name={profile.displayName}
                  size="md"
                  imageUrl={profile.avatarUrl}
                />
                {/* The initials are the visible label, so the name lives in text. */}
                <span className="pf-sr">{profile.displayName} — your dashboard</span>
              </Link>
            ) : (
              <Link href="/login" className="pf-btn pf-btn--glass">
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
