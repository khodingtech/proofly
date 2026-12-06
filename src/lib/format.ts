import type { Outcome, Tier } from "./types";

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-ZA", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function timeAgo(value: string) {
  const then = new Date(value).getTime();
  const now = Date.now();
  const minutes = Math.max(0, Math.round((now - then) / 60000));
  if (minutes < 60) return `${minutes || 1} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months} month${months === 1 ? "" : "s"} ago`;
  const years = Math.round(months / 12);
  return `${years} year${years === 1 ? "" : "s"} ago`;
}

export function daysUntil(value: string | null) {
  if (!value) return null;
  const diff = new Date(value).getTime() - Date.now();
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

export function expiryLabel(value: string | null) {
  if (!value) return "No expiry listed";
  const days = daysUntil(value);
  if (days === null) return "No expiry listed";
  if (days < 0) return `Expired ${formatDate(value)}`;
  if (days === 0) return "Expires today";
  if (days <= 14) return `Expires in ${days} day${days === 1 ? "" : "s"}`;
  return `Expires ${formatDate(value)}`;
}

export const OUTCOME_META: Record<
  Outcome,
  { label: string; short: string; className: string; dot: string }
> = {
  worked: {
    label: "Worked",
    short: "Works",
    className: "bg-mint text-forest ring-forest/20",
    dot: "bg-forest",
  },
  partly: {
    label: "Partly worked",
    short: "Partly",
    className: "bg-amber-50 text-amber-800 ring-amber-200",
    dot: "bg-amber-500",
  },
  didnt_work: {
    label: "Didn't work",
    short: "No",
    className: "bg-rose-50 text-rose-700 ring-rose-200",
    dot: "bg-rose-500",
  },
  looks_fake: {
    label: "Looks fake",
    short: "Fake?",
    className: "bg-violet-50 text-violet-700 ring-violet-200",
    dot: "bg-violet-500",
  },
};

export const OUTCOME_ORDER: Outcome[] = [
  "worked",
  "partly",
  "didnt_work",
  "looks_fake",
];

export const TIER_ORDER: Tier[] = [
  "new",
  "contributor",
  "trusted",
  "verified",
  "exceptional",
];

export function pluralise(count: number, singular: string, plural?: string) {
  return `${count} ${count === 1 ? singular : (plural ?? `${singular}s`)}`;
}

export function excerpt(text: string, max = 180) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max).trimEnd()}…`;
}
