import { ReviewCardSkeleton, Skeleton } from "@/components/Skeleton";
import { LoadingBeam } from "@/components/LoadingBeam";

export default function Loading() {
  return (
    <div className="container-page py-8 md:py-12" aria-busy="true">
      <LoadingBeam />
      <p className="pf-sr">Loading product</p>
      <div className="grid gap-6 rounded-3xl border border-ink/10 bg-white p-5 md:grid-cols-[260px_1fr] md:p-7">
        <Skeleton h={260} r={16} />
        <div className="grid content-start gap-3">
          <Skeleton w="30%" h={16} />
          <Skeleton w="70%" h={32} />
          <Skeleton w="45%" h={14} />
          <Skeleton h={64} r={12} />
        </div>
      </div>
      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        <ReviewCardSkeleton />
        <ReviewCardSkeleton />
      </div>
    </div>
  );
}
