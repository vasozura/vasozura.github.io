import type { Poet, PoetryCatalog } from "./catalog";
import { loadPoetryDaily } from "./daily";

export async function loadPoetry(): Promise<PoetryCatalog> {
  const response = await fetch("/data/poetry/poets.json", { cache: "no-cache" });
  if (!response.ok) throw new Error("Poetry catalog unavailable");
  const index = await response.json() as Poet[];
  const poets = await Promise.all(index.map(async poet => {
    const result = await fetch(`/data/poetry/${encodeURIComponent(poet.slug)}.json`, { cache: "no-cache" });
    if (!result.ok) throw new Error("Poet unavailable");
    return result.json() as Promise<Poet>;
  }));
  const overrides = await fetch("/data/poetry-overrides.json", { cache: "no-cache" });
  return { poets, overrides: overrides.ok ? await overrides.json() as Record<string, string | null> : {}, daily: await loadPoetryDaily() };
}
