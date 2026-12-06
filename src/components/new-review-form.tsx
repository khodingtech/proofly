"use client";

import { useActionState, useState } from "react";
import { postReviewAction, type ActionState } from "@/app/actions";
import type { Product, Profile, Shop } from "@/lib/types";
import { OUTCOME_META } from "@/lib/format";
import { cn } from "@/lib/format";
import { StarIcon, CheckIcon, AlertIcon, CameraIcon } from "./icons";
import { SubmitButton } from "./submit-button";
import { TrustBadge } from "./trust-badge";
import { tierRank } from "@/lib/trust";

const INITIAL: ActionState = {};

const OUTCOME_HELP: Record<string, string> = {
  worked: "It did what the listing promised.",
  partly: "Some benefit, with real caveats.",
  didnt_work: "It failed, broke or did not deliver.",
  looks_fake: "The item or listing looks counterfeit.",
};

export function NewReviewForm({
  products,
  shops,
  profile,
}: {
  products: Product[];
  shops: Shop[];
  profile: Profile;
}) {
  const [state, formAction] = useActionState(postReviewAction, INITIAL);
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [shopId, setShopId] = useState(
    products[0]?.shopId ?? shops[0]?.id ?? "",
  );
  const [rating, setRating] = useState(5);
  const [outcome, setOutcome] = useState("worked");
  const [bodyLength, setBodyLength] = useState(0);
  const [showCode, setShowCode] = useState(false);

  const canShareCode = tierRank(profile.tier) >= 1;

  function chooseProduct(id: string) {
    setProductId(id);
    const next = products.find((item) => item.id === id);
    if (next) setShopId(next.shopId);
  }

  return (
    <form action={formAction} className="space-y-6">
      {state.error ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          <AlertIcon className="mt-0.5 size-5 shrink-0" />
          <p>{state.error}</p>
        </div>
      ) : null}

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow">Step 1 · The product</p>
            <h2 className="mt-1 font-display text-2xl text-ink">What did you buy?</h2>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full bg-mint px-3 py-1.5 text-[11px] font-semibold text-forest">
            <TrustBadge tier={profile.tier} size="sm" />
            <span>{profile.trustScore} trust</span>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="productId" className="label">Product</label>
            <select
              id="productId"
              name="productId"
              value={productId}
              onChange={(event) => chooseProduct(event.target.value)}
              className="select"
              required
            >
              {products.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} — {item.category}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] text-ink/40">
              Product missing? The “Other shop” flow lands with the catalogue
              importer in Phase 2.
            </p>
          </div>
          <div>
            <label htmlFor="shopId" className="label">Shop</label>
            <select
              id="shopId"
              name="shopId"
              value={shopId}
              onChange={(event) => setShopId(event.target.value)}
              className="select"
              required
            >
              {shops.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <p className="eyebrow">Step 2 · The verdict</p>
        <h2 className="mt-1 font-display text-2xl text-ink">
          Did it work, and is it legit?
        </h2>

        <div className="mt-5">
          <span className="label">Your rating</span>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setRating(value)}
                aria-label={`${value} star${value === 1 ? "" : "s"}`}
                aria-pressed={rating === value}
                className="rounded-lg p-1 text-3xl leading-none transition-transform hover:scale-110"
              >
                <StarIcon
                  className={cn(
                    value <= rating ? "text-amber-500" : "text-ink/15",
                  )}
                />
              </button>
            ))}
            <span className="ml-2 text-sm font-semibold text-ink/50">
              {rating}/5
            </span>
          </div>
          <input type="hidden" name="rating" value={rating} />
        </div>

        <div className="mt-5">
          <span className="label">Outcome</span>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {Object.entries(OUTCOME_META).map(([value, meta]) => (
              <button
                key={value}
                type="button"
                onClick={() => setOutcome(value)}
                aria-pressed={outcome === value}
                className={cn(
                  "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors",
                  outcome === value
                    ? "border-forest bg-mint/70 ring-1 ring-forest/20"
                    : "border-ink/10 bg-white hover:border-ink/20",
                )}
              >
                <span
                  className={cn(
                    "mt-1 size-2.5 shrink-0 rounded-full",
                    meta.dot,
                  )}
                />
                <span>
                  <span className="block text-sm font-semibold text-ink">
                    {meta.label}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-relaxed text-ink/50">
                    {OUTCOME_HELP[value]}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <input type="hidden" name="outcome" value={outcome} />
        </div>

        <div className="mt-5">
          <label htmlFor="title" className="label">Review title</label>
          <input
            id="title"
            name="title"
            required
            minLength={8}
            maxLength={120}
            className="input"
            placeholder="For example: Temple regrowth after 12 weeks — slow start, real result"
          />
        </div>

        <div className="mt-4">
          <div className="flex items-center justify-between">
            <label htmlFor="body" className="label">Your experience</label>
            <span className={cn("mb-1.5 text-[11px]", bodyLength < 40 ? "text-rose-600" : "text-ink/35")}>
              {bodyLength}/6000 · at least 40
            </span>
          </div>
          <textarea
            id="body"
            name="body"
            required
            minLength={40}
            maxLength={6000}
            rows={8}
            onChange={(event) => setBodyLength(event.target.value.length)}
            className="textarea"
            placeholder="What did you buy, what did you expect, and what actually happened? Include the timeline, side effects, sizing, delivery — the details the next shopper cannot get from the listing."
          />
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="durationUsed" className="label">How long did you use it?</label>
            <input
              id="durationUsed"
              name="durationUsed"
              className="input"
              placeholder="e.g. 12 weeks, 2 months, 1 week"
            />
            <p className="mt-1.5 text-[11px] text-ink/40">
              Critical for hair, skin, supplements and anything with results over time.
            </p>
          </div>
          <div>
            <label htmlFor="pricePaid" className="label">Price paid (optional)</label>
            <input
              id="pricePaid"
              name="pricePaid"
              className="input"
              placeholder="e.g. R289"
            />
          </div>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <p className="eyebrow">Step 3 · The evidence</p>
        <h2 className="mt-1 font-display text-2xl text-ink">Show your working</h2>

        <div className="mt-5">
          <label htmlFor="imageUrls" className="label">
            Photo or short video links
          </label>
          <textarea
            id="imageUrls"
            name="imageUrls"
            rows={3}
            className="textarea min-h-20 font-mono text-xs"
            placeholder={"https://…/before.jpg\nhttps://…/after-12-weeks.jpg"}
          />
          <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink/40">
            <CameraIcon className="mt-0.5 size-3.5 shrink-0" />
            One link per line, up to 4. Direct phone upload and 60-second video
            encoding are Phase 2; this scaffold accepts hosted URLs so the review
            flow can be tested end to end.
          </p>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="deliveryDays" className="label">Delivery days (optional)</label>
            <input
              id="deliveryDays"
              name="deliveryDays"
              type="number"
              min={0}
              max={365}
              className="input"
              placeholder="e.g. 9"
            />
          </div>
          <div>
            <label htmlFor="deliveryCondition" className="label">Delivery condition (optional)</label>
            <input
              id="deliveryCondition"
              name="deliveryCondition"
              className="input"
              placeholder="Sealed, dented box, opened…"
            />
          </div>
        </div>

        <div className="mt-4">
          <label htmlFor="productUrl" className="label">Product link (optional)</label>
          <input
            id="productUrl"
            name="productUrl"
            type="url"
            className="input"
            placeholder="https://www.takealot.com/…"
          />
        </div>

        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-ink/10 bg-cream/60 p-3.5">
          <input
            type="checkbox"
            name="disclosure"
            className="mt-0.5 size-4 shrink-0 accent-forest"
          />
          <span className="text-xs leading-relaxed text-ink/60">
            <span className="font-semibold text-ink">Disclosure.</span> This link
            or code may earn me a commission, or I received the product for free.
            Tick this and the label appears on the review.
          </span>
        </label>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="eyebrow">Optional</p>
            <h2 className="mt-1 font-display text-2xl text-ink">Add a working code</h2>
            <p className="mt-1 text-xs text-ink/50">
              Only share a code you have actually used. Hidden commission is not allowed.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCode((value) => !value)}
            disabled={!canShareCode}
            className="btn-secondary text-xs disabled:opacity-50"
          >
            {canShareCode
              ? showCode
                ? "Remove code"
                : "Add a code"
              : "Contributor tier needed"}
          </button>
        </div>

        {!canShareCode ? (
          <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
            Code sharing opens at Contributor tier: three approved reviews. Your
            review still posts as normal.
          </p>
        ) : null}

        {showCode && canShareCode ? (
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="codeText" className="label">Code</label>
              <input
                id="codeText"
                name="codeText"
                className="input font-mono uppercase"
                maxLength={40}
                placeholder="SHEIN15"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="codeDiscount" className="label">What does it give?</label>
              <input
                id="codeDiscount"
                name="codeDiscount"
                className="input"
                maxLength={100}
                placeholder="15% off sitewide"
              />
            </div>
            <div>
              <label htmlFor="codeExpiry" className="label">Expiry (optional)</label>
              <input
                id="codeExpiry"
                name="codeExpiry"
                type="date"
                className="input"
              />
            </div>
          </div>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-ink/10 bg-white p-5">
        <p className="max-w-md text-[11px] leading-relaxed text-ink/45">
          By posting you confirm this is your own experience. Reviews from new
          accounts go to a human moderator first. One review per person per
          product; edits keep a visible history.
        </p>
        <SubmitButton pendingLabel="Publishing…">
          <CheckIcon className="size-4" />
          Publish review
        </SubmitButton>
      </div>
    </form>
  );
}
