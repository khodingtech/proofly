"use client";
import { Children, useCallback, useEffect, useRef, useState } from "react";

type Props = {
  children: React.ReactNode;
  label: string;                 // accessible name, e.g. "Top reviews this week"
  variant?: "hero" | "cards";    // hero = one slide at a time, cards = peeking cards
  autoplayMs?: number;           // 0 = off. Pauses on hover, focus, touch, offscreen, hidden tab
  className?: string;
};

export function Carousel({ children, label, variant = "cards", autoplayMs = 0, className = "" }: Props) {
  const slides = Children.toArray(children);
  const n = slides.length;
  const track = useRef<HTMLDivElement>(null);
  const indexRef = useRef(0);
  const hold = useRef(false);
  const inView = useRef(true);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(autoplayMs > 0);
  const [reduce, setReduce] = useState(false);

  const goTo = useCallback((i: number) => {
    const el = track.current;
    const s = el?.children[i] as HTMLElement | undefined;
    if (!el || !s) return;
    el.scrollTo({ left: s.offsetLeft - (el.clientWidth - s.offsetWidth) / 2, behavior: "smooth" });
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(mq.matches);
    const on = () => setReduce(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const mid = el.scrollLeft + el.clientWidth / 2;
        let best = 0, dist = Infinity;
        Array.from(el.children).forEach((c, i) => {
          const h = c as HTMLElement;
          const d = Math.abs(h.offsetLeft + h.offsetWidth / 2 - mid);
          if (d < dist) { dist = d; best = i; }
        });
        indexRef.current = best;
        setIndex(best);
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    const io = new IntersectionObserver(([e]) => { inView.current = e.isIntersecting; }, { threshold: 0.3 });
    io.observe(el);
    return () => { el.removeEventListener("scroll", onScroll); io.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  useEffect(() => {
    if (!autoplayMs || !playing || reduce || n < 2) return;
    const t = setInterval(() => {
      if (hold.current || !inView.current || document.hidden) return;
      goTo((indexRef.current + 1) % n);
    }, autoplayMs);
    return () => clearInterval(t);
  }, [autoplayMs, playing, reduce, n, goTo]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); goTo(Math.min(n - 1, index + 1)); }
    if (e.key === "ArrowLeft") { e.preventDefault(); goTo(Math.max(0, index - 1)); }
  };

  return (
    <section
      className={`pf-carousel ${className}`}
      data-variant={variant}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      onPointerEnter={() => (hold.current = true)}
      onPointerLeave={() => (hold.current = false)}
      onFocus={() => (hold.current = true)}
      onBlur={() => (hold.current = false)}
    >
      <div className="pf-track" ref={track} tabIndex={0} onKeyDown={onKey} aria-live={playing && autoplayMs ? "off" : "polite"}>
        {slides.map((s, i) => (
          <div className="pf-slide" key={i} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${n}`}>
            {s}
          </div>
        ))}
      </div>
      {n > 1 && (
        <div className="pf-carousel-ui">
          <button type="button" className="pf-arrow pf-glass" aria-label="Previous slide" onClick={() => goTo(Math.max(0, index - 1))} disabled={index === 0}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          <div className="pf-dots">
            {slides.map((_, i) => (
              <button key={i} type="button" className="pf-dot" aria-label={`Go to slide ${i + 1}`} aria-current={i === index} onClick={() => goTo(i)} />
            ))}
          </div>
          {autoplayMs > 0 && (
            <button type="button" className="pf-arrow pf-glass" aria-label={playing ? "Pause slideshow" : "Play slideshow"} onClick={() => setPlaying((p) => !p)}>
              {playing ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
              )}
            </button>
          )}
          <button type="button" className="pf-arrow pf-glass" aria-label="Next slide" onClick={() => goTo(Math.min(n - 1, index + 1))} disabled={index === n - 1}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
          </button>
        </div>
      )}
    </section>
  );
}
