import Link from "next/link";
import type { CodeWithStats } from "@/lib/types";
import { cn, expiryLabel } from "@/lib/format";
import { voteCodeAction } from "@/app/actions";
import { CopyCodeButton } from "./copy-code-button";
import { SubmitButton } from "./submit-button";
import { AlertIcon, CheckIcon, TagIcon, ThumbsUpIcon } from "./icons";

export function CodeCard({
  code,
  signedIn = true,
  className = "",
}: {
  code: CodeWithStats;
  signedIn?: boolean;
  className?: string;
}) {
  const totalVotes = code.worked + code.failed;

  return (
    <article
      className={cn(
        "card flex flex-col p-5",
        code.expired && "bg-white/60",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="pill bg-cream text-ink/70 ring-ink/10">
            {code.shop.name}
          </span>
          {code.sponsored ? (
            <span className="pill bg-sand text-ink/70 ring-ink/10">Sponsored</span>
          ) : null}
          {code.expired ? (
            <span className="pill bg-rose-50 text-rose-700 ring-rose-200">
              Expired
            </span>
          ) : null}
        </div>
        <span className="text-right text-[11px] font-medium leading-tight text-ink/45">
          {code.worked} of {totalVotes || 0} worked
          <span className="block font-normal">{expiryLabel(code.expiresAt)}</span>
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <code className="rounded-lg border border-dashed border-forest/30 bg-mint/60 px-3 py-1.5 font-mono text-lg font-bold tracking-wider text-forest">
          {code.code}
        </code>
        <CopyCodeButton code={code.code} size="sm" />
      </div>

      <p className="mt-3 text-sm font-semibold text-ink">{code.discount}</p>
      {code.product ? (
        <p className="mt-1 text-xs text-ink/65">
          Applies to{" "}
          <Link
            href={`/products/${code.product.slug}`}
            className="link-underline font-medium"
          >
            {code.product.name}
          </Link>
        </p>
      ) : null}
      {code.notes ? (
        <p className="mt-2 text-xs leading-relaxed text-ink/65">{code.notes}</p>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-4">
        {signedIn ? (
          <form action={voteCodeAction} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="codeId" value={code.id} />
            <SubmitButton
              name="worked"
              value="true"
              pendingLabel="Saving…"
              className={cn(
                "pill transition-colors",
                code.viewerVote === true
                  ? "bg-forest text-white ring-forest"
                  : "bg-white text-forest ring-forest/25 hover:bg-mint",
              )}
            >
              <CheckIcon className="size-3.5" />
              Worked <span className="opacity-70">{code.worked}</span>
            </SubmitButton>
            <SubmitButton
              name="worked"
              value="false"
              pendingLabel="Saving…"
              className={cn(
                "pill transition-colors",
                code.viewerVote === false
                  ? "bg-rose-700 text-white ring-rose-700"
                  : "bg-white text-rose-700 ring-rose-200 hover:bg-rose-50",
              )}
            >
              <AlertIcon className="size-3.5" />
              Didn&apos;t work <span className="opacity-70">{code.failed}</span>
            </SubmitButton>
          </form>
        ) : (
          <Link href="/login" className="text-xs font-semibold text-forest link-underline">
            Sign in to vote on this code
          </Link>
        )}

        <span className="inline-flex items-center gap-1.5 text-[11px] text-ink/45">
          {code.owner ? (
            <>
              <ThumbsUpIcon className="size-3.5" />
              Shared by {code.owner.displayName}
            </>
          ) : (
            <>
              <TagIcon className="size-3.5" />
              Listed by Proofly
            </>
          )}
        </span>
      </div>
    </article>
  );
}
