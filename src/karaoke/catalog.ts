import type { Song } from "../types/song";
import { orderForPortfolio, releaseCoverFor, type Portfolio } from "../data/portfolio";
import { safeHttpUrl } from "../utils/safe-url";

export interface KaraokeEntry {
  slug: string;
  title: Song["title"];
  poet: Song["lyricistOrPoet"];
  cover: string | null;
  original: boolean;
  instrumental: boolean;
}

/** The explicit published reference is the authority; never probe guessed Storage paths. */
export function publishedKaraokeUrl(song: Song): string | null {
  const value = song.learningMapping?.karaokeManifestUrl;
  // Owner hold (2026-12-13): do not promote Winter while its owner-run reference removal is pending.
  if (song.slug === "winter") return null;
  return song.publicationStatus === "published" && typeof value === "string" ? safeHttpUrl(value) : null;
}

export async function collectKaraoke(songs: Song[], portfolio: Portfolio, request: typeof fetch = fetch): Promise<{ entries: KaraokeEntry[]; unavailable: number }> {
  const seen = new Set<string>();
  const candidates = orderForPortfolio(songs.map(song => ({ ...song, created_at: song.createdAt })), portfolio).filter(song => {
    if (!publishedKaraokeUrl(song) || seen.has(song.slug)) return false;
    seen.add(song.slug);
    return true;
  });
  const entries: Array<KaraokeEntry | null> = candidates.map(() => null);
  let next = 0;
  let unavailable = 0;
  await Promise.all(Array.from({ length: Math.min(6, candidates.length) }, async () => {
    while (next < candidates.length) {
      const index = next++;
      const song = candidates[index];
      try {
        const response = await request(publishedKaraokeUrl(song)!, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
        if (!response.ok) throw new Error(`Manifest ${response.status}`);
        const manifest = await response.json();
        const lyrics = [song.lyrics?.ka, song.lyrics?.en].filter(Boolean).map(text => text!.replace(/\r\n/g, "\n").trim());
        if (manifest?.version !== 1 || manifest.slug !== song.slug || !lyrics.includes(manifest.alignment?.authoritativeText)) throw new Error("Manifest identity mismatch");
        // Published manifests use relative artifact names as well as absolute URLs.
        const base = new URL(publishedKaraokeUrl(song)!, "https://zuraalexandria.com");
        const hasAudio = (value: unknown): boolean => typeof value === "string" && Boolean(value.trim()) && Boolean(safeHttpUrl(new URL(value, base).href));
        const original = hasAudio(manifest.audio?.originalUrl) || Boolean(safeHttpUrl(song.audioUrl));
        const instrumental = hasAudio(manifest.audio?.instrumentalUrl);
        if (!original && !instrumental) throw new Error("No karaoke audio");
        entries[index] = { slug: song.slug, title: song.title, poet: song.lyricistOrPoet, cover: safeHttpUrl(song.coverUrl ?? releaseCoverFor(song.slug)), original, instrumental };
      } catch {
        unavailable++;
      }
    }
  }));
  return { entries: entries.filter((entry): entry is KaraokeEntry => entry !== null), unavailable };
}
