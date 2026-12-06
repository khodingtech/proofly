"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { createCodeAction, type ActionState } from "@/app/actions";
import type { Product, Profile, Shop } from "@/lib/types";
import { AlertIcon, CheckIcon, PlusIcon } from "./icons";
import { SubmitButton } from "./submit-button";
import { TrustBadge } from "./trust-badge";
import { tierRank } from "@/lib/trust";

const INITIAL: ActionState = {};

export function AddCodeForm({
  shops,
  products,
  profile,
}: {
  shops: Shop[];
  products: Product[];
  profile: Profile;
}) {
  const [state, formAction] = useActionState(createCodeAction, INITIAL);
  const [shopId, setShopId] = useState(shops[0]?.id ?? "");
  const formRef = useRef<HTMLFormElement>(null);

  const shopProducts = useMemo(
    () => products.filter((product) => product.shopId === shopId),
    [products, shopId],
  );

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state.ok]);

  const canPost = tierRank(profile.tier) >= 1;

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink/40">
            Share a code
          </p>
          <h2 className="mt-1 font-display text-xl text-ink">Found one that works?</h2>
        </div>
        <TrustBadge tier={profile.tier} size="sm" />
      </div>

      {!canPost ? (
        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">
          Code sharing opens at Contributor tier: three approved reviews. It keeps
          the board from being flooded by brand-new accounts.
        </p>
      ) : null}

      {state.error ? (
        <div role="alert" className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-800">
          <AlertIcon className="mt-0.5 size-4 shrink-0" />
          {state.error}
        </div>
      ) : null}
      {state.ok && state.message ? (
        <div className="mt-3 flex items-start gap-2 rounded-xl bg-mint p-3 text-xs text-forest">
          <CheckIcon className="mt-0.5 size-4 shrink-0" />
          {state.message}
        </div>
      ) : null}

      <form ref={formRef} action={formAction} className="mt-4 space-y-3">
        <div>
          <label htmlFor="codeShop" className="label">Shop</label>
          <select
            id="codeShop"
            name="shopId"
            value={shopId}
            onChange={(event) => setShopId(event.target.value)}
            className="select"
            required
            disabled={!canPost}
          >
            {shops.map((shop) => (
              <option key={shop.id} value={shop.id}>{shop.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="codeValue" className="label">Code</label>
          <input
            id="codeValue"
            name="code"
            className="input font-mono uppercase"
            placeholder="SHEIN15"
            maxLength={40}
            required
            disabled={!canPost}
          />
        </div>

        <div>
          <label htmlFor="codeDiscount" className="label">What it gives</label>
          <input
            id="codeDiscount"
            name="discount"
            className="input"
            placeholder="15% off sitewide"
            maxLength={100}
            required
            disabled={!canPost}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="codeExpiry" className="label">Expiry</label>
            <input
              id="codeExpiry"
              name="expiresAt"
              type="date"
              className="input"
              disabled={!canPost}
            />
          </div>
          <div>
            <label htmlFor="codeProduct" className="label">Product (optional)</label>
            <select
              id="codeProduct"
              name="productId"
              className="select"
              disabled={!canPost}
            >
              <option value="">Shop-wide</option>
              {shopProducts.map((product) => (
                <option key={product.id} value={product.id}>{product.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="codeNotes" className="label">Note (optional)</label>
          <input
            id="codeNotes"
            name="notes"
            className="input"
            placeholder="Minimum spend, new accounts only, tested on two orders…"
            maxLength={200}
            disabled={!canPost}
          />
        </div>

        <SubmitButton
          disabled={!canPost}
          pendingLabel="Adding…"
          className="btn-primary w-full text-xs"
        >
          <PlusIcon className="size-4" />
          Add to the board
        </SubmitButton>
        <p className="text-[10px] leading-relaxed text-ink/40">
          Only post a code you have used. If it earns you commission, say so in
          the note. Hidden commission is removed.
        </p>
      </form>
    </div>
  );
}
