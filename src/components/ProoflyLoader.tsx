import { useId } from "react";
import { PROOFLY_P } from "./ProoflyMark";
import { PROOFLY_LOGO_VIEWBOX, PROOFLY_LOGO_RATIO, PROOFLY_WORDMARK } from "./ProoflyLogo";

type Props = {
  size?: number;          // height in px (defaults to 18 inline, 72 otherwise)
  label?: string;         // shown under the mark and read by screen readers
  fullscreen?: boolean;   // overlay the whole page
  inline?: boolean;       // tiny version for buttons (no label)
  logo?: boolean;         // full official lockup instead of just the "p"
};

/**
 * Proofly loading animation. Two variants:
 * - mark: the "p" fills with green (buttons, compact spots)
 * - logo: the official lockup, swept by the brand green over a muted ghost
 * CSS only, no libraries.
 */
export function ProoflyLoader({ size, label = "Loading", fullscreen = false, inline = false, logo = false }: Props) {
  const px = size ?? (inline ? 18 : 72);
  const raw = useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = "pf" + raw;
  const cls = ["pf-loader", fullscreen && "pf-loader--full", inline && "pf-loader--inline", logo && "pf-loader--brand"]
    .filter(Boolean)
    .join(" ");

  if (logo) {
    return (
      <div className={cls} role="status" aria-live="polite" aria-busy="true">
        <svg
          className="pf-brand"
          viewBox={PROOFLY_LOGO_VIEWBOX}
          width={Math.round(px * PROOFLY_LOGO_RATIO)}
          height={px}
          aria-hidden="true"
        >
          <defs>
            <clipPath id={id} clipPathUnits="userSpaceOnUse">
              <rect className="pf-brand-wipe" x="192" y="0" width="1713" height="700" />
            </clipPath>
          </defs>
          <g className="pf-brand-ghost">
            <path d={PROOFLY_P} />
            <path d={PROOFLY_WORDMARK} />
          </g>
          <g className="pf-brand-ink" clipPath={`url(#${id})`}>
            <path className="pf-brand-mark" d={PROOFLY_P} />
            <path className="pf-brand-word" d={PROOFLY_WORDMARK} />
          </g>
        </svg>
        <span className="pf-brand-rail" aria-hidden="true">
          <span className="pf-brand-rail-fill" />
        </span>
        <span className="pf-loader-label">{label}</span>
      </div>
    );
  }

  return (
    <div className={cls} role="status" aria-live="polite">
      <svg className="pf-loader-svg" width={(px * 258) / 357} height={px} viewBox="262 192 258 357" aria-hidden="true">
        <defs>
          <clipPath id={id}><path d={PROOFLY_P} /></clipPath>
        </defs>
        <path d={PROOFLY_P} fill="var(--pf-mint, #E6F6EF)" />
        <g clipPath={`url(#${id})`}>
          <rect className="pf-fill" x="250" y="188" width="290" height="365" fill="var(--pf-green, #01B403)" />
        </g>
      </svg>
      {inline ? <span className="pf-sr">{label}</span> : <span className="pf-loader-label">{label}</span>}
    </div>
  );
}
