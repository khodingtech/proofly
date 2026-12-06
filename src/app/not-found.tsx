import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRightIcon, SearchIcon, ShieldIcon } from "@/components/icons";

export const metadata: Metadata = {
  title: "Page not found",
  description: "That page is not here. Browse reviews or the code board instead.",
};

export default function NotFound() {
  return (
    <div className="container-page py-16 md:py-24">
      <div className="mx-auto max-w-xl text-center">
        <p className="eyebrow">404 · Nothing here</p>
        <h1 className="mt-3 font-display text-5xl leading-tight text-ink sm:text-6xl">
          This page moved on.
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-ink/60">
          The review may have been removed, the link may be old, or the product
          page may not exist yet. The evidence library and the code board are
          still open.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link href="/reviews" className="btn-primary text-xs">
            <SearchIcon className="size-4" />
            Browse reviews
            <ArrowRightIcon className="size-4" />
          </Link>
          <Link href="/codes" className="btn-secondary text-xs">
            Check working codes
          </Link>
        </div>
        <p className="mt-8 inline-flex items-center gap-2 text-[11px] text-ink/40">
          <ShieldIcon className="size-4 text-forest" />
          If you followed a link from a review, report it and a moderator will
          take a look.
        </p>
      </div>
    </div>
  );
}
