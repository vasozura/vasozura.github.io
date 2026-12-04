import type { DailyEntry, PoetryDaily } from "./catalog";

// Accept only the local image namespace managed by Claude; never render arbitrary URLs.
export function parsePoetryDaily(value: unknown): PoetryDaily {
  const days = value && typeof value === "object" ? (value as { days?: unknown }).days : null;
  if (!days || typeof days !== "object" || Array.isArray(days)) return {};
  return Object.fromEntries(Object.entries(days).filter(([date, entry]) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !entry || typeof entry !== "object") return false;
    const item = entry as DailyEntry;
    return [item.poet, item.poem, item.alt].every(v => typeof v === "string" && v.trim().length > 0)
      && typeof item.image === "string" && /^\/poetry\/daily\/\d{4}-\d{2}-\d{2}\.webp$/.test(item.image)
      && typeof item.og === "string" && /^\/poetry\/daily\/\d{4}-\d{2}-\d{2}\.jpg$/.test(item.og)
      && (item.song === undefined || (typeof item.song === "string" && /^[\w-]+$/.test(item.song)));
  })) as PoetryDaily;
}

export async function loadPoetryDaily(): Promise<PoetryDaily> {
  try {
    const response = await fetch("/data/poetry-daily.json", { cache: "no-cache" });
    return response.ok ? parsePoetryDaily(await response.json()) : {};
  } catch { return {}; }
}

