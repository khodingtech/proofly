/** Soft background shapes. Purely decorative (hidden from screen readers). */
export function DecorBackground({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`pf-decor ${className}`}>
      <span className="pf-decor-blob pf-decor-blob--a" aria-hidden="true" />
      <span className="pf-decor-blob pf-decor-blob--b" aria-hidden="true" />
      <span className="pf-decor-dots" aria-hidden="true" />
      <div className="pf-decor-content">{children}</div>
    </div>
  );
}

export function WaveDivider() {
  return <div className="pf-wave" aria-hidden="true" />;
}

/** Celebration overlay, e.g. after posting a review. Plays once. */
export function ConfettiBurst() {
  return <div className="pf-confetti" aria-hidden="true" />;
}
