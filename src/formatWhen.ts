import type { Lang } from "./types";

export function formatWhen(iso: string, lang: Lang): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(lang === "zh" ? "zh-Hant-HK" : "en-HK", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
