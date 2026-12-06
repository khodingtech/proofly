/** Endless horizontal strip, for example the shop chips. Pauses on hover, static on reduced motion. */
export function Marquee({ children, seconds = 30, label }: { children: React.ReactNode; seconds?: number; label?: string }) {
  return (
    <div className="pf-marquee" aria-label={label} style={{ ["--pf-marquee-s" as string]: `${seconds}s` }}>
      <div className="pf-marquee-track">
        {[0, 1].map((k) => (
          <div className="pf-marquee-group" key={k} aria-hidden={k === 1}>
            {children}
          </div>
        ))}
      </div>
    </div>
  );
}
