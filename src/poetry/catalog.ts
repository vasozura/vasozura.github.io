import type { Song } from "../types/song";
import type { Portfolio } from "../data/portfolio";

export interface Poem { slug: string; title: string; text: string; sourceFile: string; sourceNotes: string[]; }
export interface Poet {
  slug: string; name: { ka: string; en: string }; birthYear: number | null; deathYear: number | null;
  bio: { ka: string; en: string }; poemCount: number; sources: string[]; poems?: Poem[];
}
export interface PoetryCatalog { poets: Poet[]; overrides: Record<string, string | null>; daily?: PoetryDaily; }
export interface DailyEntry { poet: string; poem: string; image: string; og: string; alt: string; song?: string; }
export type PoetryDaily = Record<string, DailyEntry>;

export function tbilisiDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tbilisi", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

export interface Recording { slug: string | null; title: string; poet: string; song?: Song; videoId?: string; coverUrl?: string; }
// Always ends in "/": the pages are folders (…/index.html), and GitHub Pages redirects the address without it.
export const poetryUrl = (poet?: string, poem?: string): string => "/poetry/" + [poet, poem].filter(Boolean).map(s => encodeURIComponent(s!) + "/").join("");
export const normalizeGeorgian = (text: string): string => text.normalize("NFC").toLocaleLowerCase("ka").replace(/[^\p{L}\p{N}]/gu, "");

function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (Math.min(a.length, b.length) < 8) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    previous = current;
  }
  return 1 - previous[b.length] / Math.max(a.length, b.length);
}

export function recordings(songs: Song[], portfolio: Portfolio | null): Recording[] {
  const visible = songs.filter(s => s.publicationStatus === "published" && !portfolio?.hidden.includes(s.slug));
  return [...visible.map(song => ({ slug: song.slug, title: song.title.ka ?? song.title.en ?? "", poet: song.lyricistOrPoet?.ka ?? song.lyricistOrPoet?.en ?? "", song, videoId: song.youtubeVideoId ?? undefined })),
    ...(portfolio?.videos ?? []).filter(v => !visible.some(s => s.slug === v.slug || s.youtubeVideoId === v.id)).map(v => ({ slug: v.slug, title: v.title, poet: v.poet, videoId: v.id, coverUrl: v.slug ? portfolio?.artwork[v.slug] : undefined }))];
}

export function matchPoem(recording: Recording, catalog: PoetryCatalog): { poet: Poet; poem: Poem } | null {
  const override = recording.slug ? catalog.overrides[recording.slug] : undefined;
  if (override === null) return null;
  if (override !== undefined) {
    for (const poet of catalog.poets) {
      const poem = poet.poems?.find(p => `${poet.slug}/${p.slug}` === override);
      if (poem) return { poet, poem };
    }
    return null;
  }
  const credit = normalizeGeorgian(recording.poet);
  if (!credit) return null;
  const candidates: { poet: Poet; poem: Poem; score: number }[] = [];
  for (const poet of catalog.poets) {
    if (![poet.name.ka, poet.name.en].some(n => normalizeGeorgian(n) === credit)) continue;
    for (const poem of poet.poems ?? []) {
      const score = similarity(normalizeGeorgian(recording.title), normalizeGeorgian(poem.title));
      if (score >= 0.9) candidates.push({ poet, poem, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  if (!candidates.length || (candidates[1] && candidates[0].score - candidates[1].score < 0.06)) return null;
  return candidates[0];
}

export function dailyPoem(catalog: PoetryCatalog, date = new Date()): { poet: Poet; poem: Poem; daily?: DailyEntry } | null {
  const daily = catalog.daily?.[tbilisiDate(date)];
  const poet = daily && catalog.poets.find(p => p.slug === daily.poet);
  const poem = poet?.poems?.find(p => p.slug === daily?.poem);
  if (poet && poem) return { poet, poem, daily };
  const poems = catalog.poets.flatMap(poet => (poet.poems ?? []).map(poem => ({ poet, poem })));
  poems.sort((a, b) => poetryUrl(a.poet.slug, a.poem.slug).localeCompare(poetryUrl(b.poet.slug, b.poem.slug)));
  return poems.length ? poems[Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86400000) % poems.length] : null;
}
