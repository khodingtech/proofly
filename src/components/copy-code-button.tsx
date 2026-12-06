"use client";

import { useState } from "react";
import { CopyIcon, CheckIcon } from "./icons";
import { cn } from "@/lib/format";

export function CopyCodeButton({
  code,
  size = "md",
  className = "",
}: {
  code: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Older browsers: fall back to a temporary textarea.
      const area = document.createElement("textarea");
      area.value = code;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <button
      type="button"
      onClick={copy}
      className={cn(
        "btn shrink-0 bg-ink text-white hover:bg-forest",
        size === "sm" ? "px-3 py-1.5 text-xs" : "",
        className,
      )}
      aria-live="polite"
    >
      {copied ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}
