export const PROOFLY_P =
  "M262,537L262,321A129,129 0 0 1 391,192A129,129 0 0 1 520,321A121,112 0 0 1 399,433L399.00,447.34Q399,457 392.17,450.17L349.66,407.66Q344,402 349.66,396.34L392.17,353.83Q399,347 399.00,356.66L399,371A50,50 0 0 0 449,321A58,58 0 0 0 391,263A58,58 0 0 0 333,321L333,490A59,59 0 0 1 274,549A12,12 0 0 1 262,537Z";

type Props = { size?: number; color?: string; title?: string };

/** The Proofly "p" mark as inline SVG. `size` is the height in px. */
export function ProoflyMark({ size = 40, color = "var(--pf-green, #01B403)", title = "Proofly" }: Props) {
  return (
    <svg
      width={(size * 258) / 357}
      height={size}
      viewBox="262 192 258 357"
      role="img"
      aria-label={title}
    >
      <path d={PROOFLY_P} fill={color} />
    </svg>
  );
}
