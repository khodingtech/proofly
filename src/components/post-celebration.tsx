"use client";

import { useEffect, useState } from "react";
import { ConfettiBurst } from "./Decor";

/**
 * Plays the confetti overlay once after a review is published, then removes
 * the ?posted=1 marker so a refresh does not replay it.
 */
export function PostCelebration({ show }: { show: boolean }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!show) return;
    setVisible(true);

    const url = new URL(window.location.href);
    if (url.searchParams.get("posted") === "1") {
      url.searchParams.delete("posted");
      window.history.replaceState(
        null,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }

    const timer = window.setTimeout(() => setVisible(false), 2000);
    return () => window.clearTimeout(timer);
  }, [show]);

  return visible ? <ConfettiBurst /> : null;
}
