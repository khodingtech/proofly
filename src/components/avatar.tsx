import { cn, initials } from "@/lib/format";

const PALETTES = [
  "bg-forest text-white",
  "bg-amber-700 text-white",
  "bg-rose-700 text-white",
  "bg-sky-800 text-white",
  "bg-violet-800 text-white",
  "bg-teal-800 text-white",
];

const SIZES = {
  sm: "size-7 text-[10px]",
  md: "size-9 text-xs",
  lg: "size-14 text-lg",
} as const;

const PIXELS = { sm: 28, md: 36, lg: 56 } as const;

export function Avatar({
  name,
  size = "md",
  imageUrl,
  className = "",
}: {
  name: string;
  size?: keyof typeof SIZES;
  imageUrl?: string | null;
  className?: string;
}) {
  const palette =
    PALETTES[
      name.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0) %
        PALETTES.length
    ];

  if (imageUrl) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={imageUrl}
        alt=""
        width={PIXELS[size]}
        height={PIXELS[size]}
        className={cn(
          "shrink-0 rounded-full object-cover ring-2 ring-white",
          SIZES[size],
          className,
        )}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-bold ring-2 ring-white",
        palette,
        SIZES[size],
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
