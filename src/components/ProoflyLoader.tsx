import {useId} from "react";
import {PROOFLY_P} from "./ProoflyMark";

type Props = {
  size?: number;          // height of the mark in px
  label?: string;         // shown under the mark and read by screen readers
  fullscreen?: boolean;   // overlay the whole page
  inline?: boolean;       // tiny version for buttons (no label)
};

/** Loading animation: the Proofly "p" fills with green. CSS only, no libraries. */
export function ProoflyLoader({ size = 72, label = "Loading", fullscreen = false, inline = false }: Props) {
  const id = "pf" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const cls = ["pf-loader", fullscreen && "pf-loader--full", inline && "pf-loader--inline"].filter(Boolean).join(" ");
  return (
    <div className={cls} role="status" aria-live="polite">
      <svg className="pf-loader-svg" width={(size * 258) / 357} height={size} viewBox="262 192 258 357" aria-hidden="true">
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
