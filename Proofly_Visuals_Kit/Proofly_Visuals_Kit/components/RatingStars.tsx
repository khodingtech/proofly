import {useId} from "react";

const STAR = "M12 1.8l3 6.3 6.9.9-5 4.8 1.2 6.9L12 17.4 5.9 20.7l1.2-6.9-5-4.8 6.9-.9z";

/** Star rating with half-star support. value is 0 to 5. */
export function RatingStars({ value, size = 18 }: { value: number; size?: number }) {
  const uid = "st" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <span className="pf-stars" role="img" aria-label={`${value} out of 5`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, value - i));
        return (
          <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
            <defs>
              <clipPath id={`${uid}${i}`}><rect x="0" y="0" width={24 * fill} height="24" /></clipPath>
            </defs>
            <path d={STAR} fill="var(--pf-line, #E4E7EC)" />
            <path d={STAR} fill="#F5A524" clipPath={`url(#${uid}${i})`} />
          </svg>
        );
      })}
    </span>
  );
}
