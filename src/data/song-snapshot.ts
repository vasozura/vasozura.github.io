import type { SongFilters } from "../types/song";
import { learningSelect, stringOrNull, type SongRow } from "./song-row";
import { songSelect } from "./song-row";

// A copy of the published song rows, kept in the repository at public/data/songs.json
// and refreshed from Supabase by scripts/export-songs.ts. The public site and the
// static song pages read it first, so they keep working while Supabase is unavailable.
export const songSnapshotFile = "public/data/songs.json";
export const songSnapshotUrl = "/data/songs.json";
export const snapshotSelect = `${songSelect},${learningSelect}`;

const signedQuery = /[?&](?:token|signature|x-amz-signature)=/i;

/** Drops signed (expiring, credential-bearing) URLs so they never land in the repository. */
export function cleanSnapshotRow(row: SongRow): SongRow {
  const clean: SongRow = {};
  for (const [key, value] of Object.entries(row)) clean[key] = typeof value === "string" && /^https?:\/\//i.test(value) && signedQuery.test(value) ? null : value;
  return clean;
}

export function isSnapshot(value: unknown): value is SongRow[] {
  return Array.isArray(value) && value.every((row) => row !== null && typeof row === "object" && typeof (row as SongRow).id !== "undefined" && typeof (row as SongRow).slug === "string");
}

/** Newest published first, then id: the same order as the Supabase query. */
export function sortSnapshot(rows: SongRow[]): SongRow[] {
  const date = (row: SongRow): string => stringOrNull(row.published_at) ?? "";
  return [...rows].sort((a, b) => {
    const left = date(a), right = date(b);
    if (left !== right) return !left ? 1 : !right ? -1 : left < right ? 1 : -1;
    return String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0;
  });
}

function contains(value: unknown, term: string): boolean {
  return typeof value === "string" && value.toLocaleLowerCase().includes(term.toLocaleLowerCase());
}

function safeTerm(value: string | undefined): string {
  return (value ?? "").normalize("NFC").trim().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").slice(0, 120);
}

/** The catalog filters of loadPublishedSongPage, applied to snapshot rows. */
export function filterSnapshot(rows: SongRow[], filters?: Partial<SongFilters>): SongRow[] {
  const search = safeTerm(filters?.query);
  const lyricist = safeTerm(filters?.lyricist);
  const composer = safeTerm(filters?.composer);
  const resource = filters?.resource === "audio" ? "audio_url" : filters?.resource === "midi" ? "midi_url" : filters?.resource === "musicxml" ? "musicxml_url" : filters?.resource === "score" ? "score_pdf_url" : null;
  return rows.filter((row) => {
    if (row.status !== undefined && row.status !== "published") return false;
    if (search && !["title_ka", "title_en", "display_credit", "composer", "lyricist"].some((column) => contains(row[column], search))) return false;
    if (filters?.language && row.language !== filters.language) return false;
    if (lyricist && !contains(row.lyricist, lyricist)) return false;
    if (composer && !contains(row.composer, composer)) return false;
    if (filters?.difficulty && row.difficulty !== filters.difficulty) return false;
    if (resource && !stringOrNull(row[resource])) return false;
    if (filters?.resource === "lyrics" && !stringOrNull(row.lyrics_ka) && !stringOrNull(row.lyrics_en)) return false;
    return true;
  });
}

/** Reads every published row through Supabase's REST API (anon key, public rows only). */
export async function fetchPublishedRows(url: string, key: string, fetchImpl: typeof fetch = fetch): Promise<SongRow[]> {
  const rows: SongRow[] = [];
  for (let offset = 0; offset < 10_000; offset += 500) {
    const query = new URLSearchParams({ select: snapshotSelect, status: "eq.published", order: "published_at.desc.nullslast,id.asc", limit: "500", offset: String(offset) });
    const response = await fetchImpl(`${url}/rest/v1/songs?${query}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!response.ok) throw new Error(`Songs: Supabase answered ${response.status} ${response.statusText}.`);
    const page = await response.json() as SongRow[];
    rows.push(...page);
    if (page.length < 500) break;
  }
  return sortSnapshot(rows.map(cleanSnapshotRow));
}

export function serializeSnapshot(rows: SongRow[]): string {
  return `[\n${rows.map((row) => JSON.stringify(row)).join(",\n")}\n]\n`;
}
