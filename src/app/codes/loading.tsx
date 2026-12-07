import { CodeCardSkeleton } from "@/components/Skeleton";
import { LoadingBeam } from "@/components/LoadingBeam";

export default function Loading() {
  return (
    <div className="container-page py-10 md:py-14" aria-busy="true">
      <LoadingBeam />
      <p className="pf-sr">Loading discount codes</p>
      <div className="h-10 w-56 rounded-lg bg-ink/5" />
      <div className="mt-3 h-4 w-full max-w-xl rounded bg-ink/5" />
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {[0, 1, 2, 3].map((key) => (
          <CodeCardSkeleton key={key} />
        ))}
      </div>
    </div>
  );
}
