// Refreshes public/data/songs.json, the repository copy of the published songs.
// Run by .github/workflows/songs-snapshot.yml. If Supabase does not answer, the
// file is left as it is and the script exits with an error.
import { readFile, writeFile } from "node:fs/promises";
import { fetchPublishedRows, serializeSnapshot, songSnapshotFile } from "../src/data/song-snapshot";

const url = process.env.VITE_SUPABASE_URL?.trim();
const key = process.env.VITE_SUPABASE_ANON_KEY?.trim();
if (!url || !key || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) throw new Error("Songs snapshot: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required.");

const rows = await fetchPublishedRows(url, key);
if (!rows.length) throw new Error("Songs snapshot: Supabase returned no published songs; the existing file was kept.");
const next = serializeSnapshot(rows);
const previous = await readFile(songSnapshotFile, "utf8").catch(() => "");
if (previous === next) console.log(`Songs snapshot: ${rows.length} published songs, no change.`);
else {
  await writeFile(songSnapshotFile, next);
  console.log(`Songs snapshot: wrote ${rows.length} published songs to ${songSnapshotFile}.`);
}
