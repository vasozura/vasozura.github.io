import type { Song } from "../types/song";
import { songPath } from "../router";

export const siteOrigin = "https://zuraalexandria.com";
export const siteName = "Zura Alexandria";

export const songUrl = (slug: string): string => siteOrigin + songPath(slug);

export function songTitle(song: Song): string {
  return song.title.ka ?? song.title.en ?? song.slug;
}

export function songPoet(song: Song): string | null {
  return song.lyricistOrPoet?.ka ?? song.lyricistOrPoet?.en ?? song.displayCredit?.ka ?? song.displayCredit?.en ?? null;
}

/** „<ქართული სათაური> — <პოეტი> | Zura Alexandria“ */
export function songPageTitle(song: Song): string {
  const poet = songPoet(song);
  return `${songTitle(song)}${poet ? ` — ${poet}` : ""} | ${siteName}`;
}

function clip(text: string, limit: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit - 1);
  const space = cut.lastIndexOf(" ");
  return (space > limit * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:—–-]+$/u, "") + "…";
}

/** The first lyric lines (section tags removed), at most 155 characters, or a short credit line. */
export function songDescription(song: Song): string {
  const lyrics = song.lyrics?.ka ?? song.lyrics?.en ?? "";
  const lines = lyrics.split(/\r?\n/).map(line => line.trim()).filter(line => line && !/^\[[^\]]*\]$/.test(line) && !/^\(.*\)$/.test(line));
  if (lines.length) return clip(lines.slice(0, 4).join(" / "), 155);
  const description = song.description?.ka ?? song.description?.en;
  if (description) return clip(description, 155);
  const poet = songPoet(song);
  return clip(`${songTitle(song)}${poet ? ` — ${poet}` : ""}. სიმღერა: ${siteName}.`, 155);
}

export interface SongPageLinks { cover?: string | null; spotify?: string | null; apple?: string | null; poemUrl?: string | null; }

/** schema.org MusicRecording for one song page. */
export function songJsonLd(song: Song, links: SongPageLinks = {}): Record<string, unknown> {
  const artist = { "@type": "MusicGroup", name: siteName, url: siteOrigin + "/" };
  const poet = songPoet(song);
  const sameAs = [song.youtubeVideoId ? `https://www.youtube.com/watch?v=${song.youtubeVideoId}` : null, links.spotify, links.apple].filter((value): value is string => Boolean(value));
  return {
    "@context": "https://schema.org",
    "@type": "MusicRecording",
    name: songTitle(song),
    alternateName: song.title.en && song.title.en !== songTitle(song) ? song.title.en : undefined,
    url: songUrl(song.slug),
    byArtist: artist,
    inLanguage: song.language?.toLowerCase() === "ka" || song.lyrics?.ka ? "ka" : song.language?.toLowerCase() ?? undefined,
    image: links.cover ?? undefined,
    duration: song.durationSeconds ? `PT${Math.floor(song.durationSeconds / 60)}M${song.durationSeconds % 60}S` : undefined,
    recordingOf: {
      "@type": "MusicComposition",
      name: songTitle(song),
      composer: { "@type": "Person", name: siteName },
      lyricist: poet ? { "@type": "Person", name: poet, url: links.poemUrl ?? undefined } : undefined,
      lyrics: song.lyrics?.ka ? { "@type": "CreativeWork", text: song.lyrics.ka, inLanguage: "ka" } : undefined,
    },
    sameAs: sameAs.length ? sameAs : undefined,
  };
}

/** schema.org VideoObject for the song's YouTube clip, or null when the song has no clip. */
export function songVideoJsonLd(song: Song, uploadDate: string | null): Record<string, unknown> | null {
  const id = song.youtubeVideoId;
  if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  const date = uploadDate ?? song.publicationDate ?? song.createdAt ?? null;
  if (!date) return null;
  const poet = songPoet(song);
  return {
    "@type": "VideoObject",
    name: `${songTitle(song)}${poet ? ` — ${poet}` : ""} | ${siteName}`,
    description: songDescription(song),
    thumbnailUrl: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    uploadDate: date,
    embedUrl: `https://www.youtube.com/embed/${id}`,
    url: songUrl(song.slug),
    duration: song.durationSeconds ? `PT${Math.floor(song.durationSeconds / 60)}M${song.durationSeconds % 60}S` : undefined,
    inLanguage: "ka",
  };
}
