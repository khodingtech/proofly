import Link from "next/link";

/**
 * Empty list placeholder from the Proofly visuals kit.
 * `kind` picks the matching illustration: reviews, codes or search.
 */
export function EmptyState({
  kind = "reviews",
  title,
  body,
  action,
}: {
  kind?: "reviews" | "codes" | "search";
  title: string;
  body?: string;
  action?: { href: string; label: string };
}) {
  return (
    <div className="pf-empty">
      {/* Fixed intrinsic size prevents layout shift while the SVG loads. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/visuals/empty-${kind}.svg`} width={240} height={173} alt="" />
      <h3>{title}</h3>
      {body ? <p>{body}</p> : null}
      {action ? (
        <Link href={action.href} className="btn-primary mt-2 text-xs">
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}
