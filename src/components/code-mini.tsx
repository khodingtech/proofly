import Link from "next/link";
import type { CodeWithStats } from "@/lib/types";
import { expiryLabel } from "@/lib/format";
import { CopyCodeButton } from "./copy-code-button";

export function CodeMini({ code }: { code: CodeWithStats }) {
  return (
    <div className="card flex flex-col p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-ink/45">
          {code.shop.name}
        </span>
        <span className="text-[10px] font-medium text-ink/40">
          {expiryLabel(code.expiresAt)}
        </span>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <code className="truncate font-mono text-base font-bold tracking-wider text-forest">
          {code.code}
        </code>
        <CopyCodeButton code={code.code} size="sm" />
      </div>

      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink/60">
        {code.discount}
      </p>

      <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-[10px] font-medium text-ink/45">
        <span>
          {code.worked} worked · {code.failed} failed
        </span>
        {code.sponsored ? (
          <span className="rounded-full bg-sand px-2 py-0.5 text-ink/65">
            Sponsored
          </span>
        ) : (
          <Link href="/codes" className="hover:text-forest">
            Vote →
          </Link>
        )}
      </div>
    </div>
  );
}
