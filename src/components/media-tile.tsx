"use client";

import { useState } from "react";
import { CameraIcon } from "./icons";
import { cn } from "@/lib/format";

const GRADIENTS = [
  "from-emerald-900 via-forest to-emerald-700",
  "from-amber-900 via-amber-700 to-orange-600",
  "from-slate-900 via-slate-700 to-slate-500",
  "from-rose-950 via-rose-800 to-rose-600",
  "from-teal-950 via-teal-800 to-emerald-600",
  "from-violet-950 via-violet-800 to-indigo-600",
];

export function MediaTile({
  src,
  alt,
  label,
  type = "image",
  className = "",
}: {
  src?: string | null;
  alt: string;
  label?: string;
  type?: "image" | "video";
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const palette =
    GRADIENTS[
      (label ?? alt).split("").reduce((sum, char) => sum + char.charCodeAt(0), 0) %
        GRADIENTS.length
    ];

  if (!src || failed) {
    return (
      <div
        className={cn(
          "grid h-full w-full place-items-center bg-gradient-to-br text-white/85",
          palette,
          className,
        )}
      >
        <div className="flex flex-col items-center gap-2 p-4 text-center">
          <CameraIcon className="size-7 opacity-80" />
          <span className="max-w-[16rem] text-[11px] font-semibold uppercase tracking-wide opacity-80">
            {label ?? "Photo evidence"}
          </span>
        </div>
      </div>
    );
  }

  if (type === "video") {
    return (
      <video
        src={src}
        controls
        preload="metadata"
        width={1200}
        height={675}
        className={cn("h-full w-full object-cover", className)}
      />
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={src}
      alt={alt}
      width={1200}
      height={675}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn("h-full w-full object-cover", className)}
    />
  );
}
