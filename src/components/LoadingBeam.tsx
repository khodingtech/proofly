/**
 * Slim indeterminate brand bar pinned to the top of the viewport while a route
 * streams in. Pairs with the skeleton layouts so the page keeps its shape and
 * still says "working" in brand green. Decorative: the page keeps the
 * screen-reader loading text.
 */
export function LoadingBeam() {
  return (
    <div className="pf-beam" aria-hidden="true">
      <span className="pf-beam-fill" />
    </div>
  );
}
