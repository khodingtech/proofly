export function Skeleton({ w = "100%", h = 14, r = 8 }: { w?: number | string; h?: number; r?: number }) {
  return <span className="pf-skel" style={{ width: w, height: h, borderRadius: r }} aria-hidden="true" />;
}

/** Placeholder while review cards load. */
export function ReviewCardSkeleton() {
  return (
    <div className="pf-skel-card" aria-busy="true" aria-label="Loading review">
      <div className="pf-skel-row">
        <Skeleton w={40} h={40} r={20} />
        <div className="pf-skel-col"><Skeleton w="45%" /><Skeleton w="30%" h={10} /></div>
      </div>
      <Skeleton w="35%" h={16} />
      <Skeleton h={160} r={14} />
      <Skeleton /><Skeleton w="80%" />
    </div>
  );
}

export function CodeCardSkeleton() {
  return (
    <div className="pf-skel-card" aria-busy="true" aria-label="Loading code">
      <Skeleton w="30%" h={16} /><Skeleton h={44} r={12} /><Skeleton w="55%" h={10} />
    </div>
  );
}
