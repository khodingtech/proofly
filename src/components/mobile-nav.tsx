import Link from "next/link";
import { GridIcon, PlusIcon, TagIcon, UserIcon } from "./icons";

const ITEMS = [
  { href: "/", label: "Home", icon: null, brand: true },
  { href: "/reviews", label: "Reviews", icon: GridIcon },
  { href: "/reviews/new", label: "Post", icon: PlusIcon, accent: true },
  { href: "/codes", label: "Codes", icon: TagIcon },
  { href: "/dashboard", label: "You", icon: UserIcon },
];

export function MobileNav() {
  return (
    <nav
      aria-label="Primary"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/10 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                className="flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold text-ink/65 hover:text-forest"
              >
                <span
                  className={
                    item.accent
                      ? "grid size-9 -translate-y-1 place-items-center rounded-full bg-forest text-white shadow"
                      : "grid size-6 place-items-center"
                  }
                >
                  {item.brand ? (
                    <img
                      src="/brand/proofly-icon.svg"
                      alt=""
                      width={20}
                      height={20}
                      className="size-5"
                    />
                  ) : Icon ? (
                    <Icon className="size-5" />
                  ) : null}
                </span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
