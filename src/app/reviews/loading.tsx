import { ReviewCardSkeleton } from "@/components/Skeleton";
import { LoadingBeam } from "@/components/LoadingBeam";

export default function Loading() {
  return (
    <div className="container-page py-10 md:py-14" aria-busy="true">
      <LoadingBeam />
      <p className="pf-sr">Loading reviews</p>
      <div className="h-10 w-48 rounded-lg bg-ink/5" />
      <div className="mt-3 h-4 w-full max-w-xl rounded bg-ink/5" />
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <ReviewCardSkeleton key={key} />
        ))}
      </div>
    </div>
  );
}
