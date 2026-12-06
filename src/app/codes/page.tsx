import Link from "next/link";
import type { Metadata } from "next";
import { getSessionProfile, listCodes, listProducts, listShops } from "@/lib/db";
import { CodeCard } from "@/components/code-card";
import { AddCodeForm } from "@/components/add-code-form";
import { EmptyState } from "@/components/empty-state";
import { AlertIcon, CheckIcon, TagIcon } from "@/components/icons";
import { cn, pluralise } from "@/lib/format";

export const metadata: Metadata = {
  title: "Discount codes",
  description:
    "Community-checked discount codes for Takealot, SHEIN, Temu and Amazon. Vote worked or failed so stale codes drop off the board.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CodesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const shopSlug = one(params.shop) ?? "";

  const [profile, shops, products] = await Promise.all([
    getSessionProfile(),
    listShops(),
    listProducts(),
  ]);
  const codes = await listCodes(shopSlug || null, profile?.id ?? null);

  const active = codes.filter((code) => !code.expired);
  const expired = codes.filter((code) => code.expired);

  return (
    <div className="container-page py-10 md:py-14">
      <div className="max-w-2xl">
        <p className="eyebrow">The code board</p>
        <h1 className="mt-2 font-display text-4xl text-ink sm:text-5xl">
          Codes that still work
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink/60">
          Shoppers vote <span className="font-semibold text-forest">Worked</span> or{" "}
          <span className="font-semibold text-rose-700">Didn&apos;t work</span>. Codes
          with repeated failures drop off automatically. Copy, use, then come back
          and vote.
        </p>
      </div>

      <div className="mt-7 flex flex-wrap items-center gap-2">
        <Link
          href="/codes"
          className={cn(
            "pill",
            !shopSlug
              ? "bg-forest text-white ring-forest"
              : "bg-white text-ink/60 ring-ink/10 hover:text-forest",
          )}
        >
          All shops
        </Link>
        {shops.map((shop) => (
          <Link
            key={shop.id}
            href={`/codes?shop=${shop.slug}`}
            className={cn(
              "pill",
              shopSlug === shop.slug
                ? "bg-forest text-white ring-forest"
                : "bg-white text-ink/60 ring-ink/10 hover:text-forest",
            )}
          >
            {shop.name}
          </Link>
        ))}
        <span className="ml-auto text-xs text-ink/45">
          {pluralise(active.length, "live code")}
          {expired.length > 0 ? ` · ${expired.length} expired` : ""}
        </span>
      </div>

      <div className="mt-7 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div>
          {active.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {active.map((code) => (
                <CodeCard key={code.id} code={code} signedIn={Boolean(profile)} />
              ))}
            </div>
          ) : (
            <EmptyState
              kind="codes"
              title="No live codes here yet"
              body="If you have a code that worked at checkout, add it. If a listed code failed, vote it down so the next shopper does not waste a cart."
              action={{ href: "/reviews", label: "Read reviews instead" }}
            />
          )}

          {expired.length > 0 ? (
            <section className="mt-10">
              <div className="flex items-center gap-2">
                <AlertIcon className="size-4 text-ink/40" />
                <h2 className="text-sm font-bold text-ink/50">Recently expired</h2>
              </div>
              <p className="mt-1 text-xs text-ink/40">
                Kept visible for two weeks so shoppers can confirm the expiry.
              </p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {expired.map((code) => (
                  <CodeCard key={code.id} code={code} signedIn={Boolean(profile)} />
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="space-y-5 lg:sticky lg:top-28 lg:self-start">
          {profile ? (
            <AddCodeForm shops={shops} products={products} profile={profile} />
          ) : (
            <div className="card p-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink/40">
                Share a code
              </p>
              <h2 className="mt-1 font-display text-xl text-ink">Sign in to contribute</h2>
              <p className="mt-2 text-xs leading-relaxed text-ink/55">
                Voting and sharing codes needs an account so the community can
                spot vote rings.
              </p>
              <Link href="/login" className="btn-primary mt-4 w-full text-xs">Sign in</Link>
            </div>
          )}

          <div className="card p-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink/40">
              How codes stay fresh
            </p>
            <ul className="mt-3 space-y-3 text-xs leading-relaxed text-ink/65">
              <li className="flex gap-2.5">
                <CheckIcon className="mt-0.5 size-4 shrink-0 text-forest" />
                A code with repeated &ldquo;didn&apos;t work&rdquo; votes drops out automatically.
              </li>
              <li className="flex gap-2.5">
                <AlertIcon className="mt-0.5 size-4 shrink-0 text-amber-600" />
                Expiry dates come from the shop or the person who shared it. Always check the cart.
              </li>
              <li className="flex gap-2.5">
                <TagIcon className="mt-0.5 size-4 shrink-0 text-forest" />
                Sponsored and affiliate codes carry a visible label. Hidden commission is not allowed.
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-ink/10 bg-white p-5">
            <p className="text-xs font-bold text-ink">Working an affiliate code?</p>
            <p className="mt-2 text-xs leading-relaxed text-ink/55">
              Each shop&apos;s programme has its own rules on codes and promotion.
              Read the terms before you share, and disclose the commission in the note.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
