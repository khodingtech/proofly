import { ProoflyLoader } from "./ProoflyLoader";

/** Use as app/loading.tsx:  export { PageLoading as default } from "@/components/PageLoading"; */
export function PageLoading() {
  return (
    <div className="pf-page-loading" aria-busy="true">
      <ProoflyLoader logo size={64} label="Loading…" />
    </div>
  );
}
