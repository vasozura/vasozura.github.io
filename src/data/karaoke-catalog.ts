import { getSupabase } from "../lib/supabase";
import { loadPortfolio } from "./portfolio";
import { songFromRow, songSelect, type SongRow } from "./song-row";
import { collectKaraoke } from "../karaoke/catalog";
import type { Song } from "../types/song";

export async function loadKaraokeCatalog() {
  const client = getSupabase();
  const portfolio = await loadPortfolio();
  const songs: Song[] = [];
  if (client) {
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await client.from("songs").select(`${songSelect},learning_mapping`).eq("status", "published")
        .not("learning_mapping->>karaokeManifestUrl", "is", null).order("id").range(offset, offset + 499);
      if (error) throw error;
      for (const row of data as SongRow[]) songs.push({ ...songFromRow(row), learningMapping: row.learning_mapping as Record<string, unknown> });
      if (data.length < 500) break;
    }
  } else {
    const response = await fetch("/data/demo-songs.json");
    if (!response.ok) throw new Error("Karaoke catalog unavailable");
    songs.push(...await response.json() as Song[]);
  }
  return collectKaraoke(songs, portfolio);
}
