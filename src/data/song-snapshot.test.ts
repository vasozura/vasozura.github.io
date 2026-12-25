import { describe, expect, it } from "vitest";
import { cleanSnapshotRow, fetchPublishedRows, filterSnapshot, isSnapshot, serializeSnapshot, sortSnapshot } from "./song-snapshot";
import { songFromRow, withLearningFromRow } from "./song-row";

const rows = [
  { id: "b", slug: "tetri", status: "published", title_ka: "თეთრი", title_en: "White", lyricist: "ილია ჭავჭავაძე", language: "ka", audio_url: "https://example.com/a.mp3", lyrics_ka: null, lyrics_en: null, published_at: "2026-12-01T00:00:00Z" },
  { id: "a", slug: "lurji", status: "published", title_ka: "ლურჯი", title_en: "Blue", lyricist: "გალაკტიონ ტაბიძე", language: "en", audio_url: null, lyrics_ka: "ტექსტი", lyrics_en: null, published_at: "2026-12-20T00:00:00Z" },
  { id: "c", slug: "mtsvane", status: "published", title_ka: "მწვანე", title_en: null, lyricist: null, language: "ka", audio_url: null, lyrics_ka: null, lyrics_en: null, published_at: null },
];

describe("song snapshot", () => {
  it("orders newest published first, undated last", () => {
    expect(sortSnapshot(rows).map((row) => row.slug)).toEqual(["lurji", "tetri", "mtsvane"]);
  });

  it("applies the catalog filters like the Supabase query", () => {
    expect(filterSnapshot(rows, { query: "blue" }).map((row) => row.slug)).toEqual(["lurji"]);
    expect(filterSnapshot(rows, { lyricist: "ილია" }).map((row) => row.slug)).toEqual(["tetri"]);
    expect(filterSnapshot(rows, { language: "ka" }).map((row) => row.slug)).toEqual(["tetri", "mtsvane"]);
    expect(filterSnapshot(rows, { resource: "audio" }).map((row) => row.slug)).toEqual(["tetri"]);
    expect(filterSnapshot(rows, { resource: "lyrics" }).map((row) => row.slug)).toEqual(["lurji"]);
    expect(filterSnapshot(rows, {})).toHaveLength(3);
  });

  it("never keeps signed links", () => {
    const row = cleanSnapshotRow({ id: "x", slug: "x", cover_url: "https://p.supabase.co/storage/v1/object/sign/c.png?token=abcdefghijklmnopqrstuvwxyz", audio_url: "https://example.com/a.mp3" });
    expect(row.cover_url).toBeNull();
    expect(row.audio_url).toBe("https://example.com/a.mp3");
  });

  it("round-trips through the file format", () => {
    const parsed: unknown = JSON.parse(serializeSnapshot(rows));
    expect(isSnapshot(parsed)).toBe(true);
    expect(parsed).toEqual(rows);
    expect(isSnapshot([{ id: 1 }])).toBe(false);
  });

  it("maps learning columns from the snapshot row", () => {
    const row = { ...rows[0], learning_enabled: true, learning_instruments: ["piano", "drums"], learning_source_type: "midi" };
    const song = withLearningFromRow(songFromRow(row), row);
    expect(song.learningEnabled).toBe(true);
    expect(song.learningInstruments).toEqual(["piano"]);
    expect(song.learningSource).toBe("midi");
  });

  it("reads all pages and reports Supabase errors", async () => {
    const ok = (async () => new Response(JSON.stringify(rows), { status: 200 })) as typeof fetch;
    expect((await fetchPublishedRows("https://p.supabase.co", "k", ok)).map((row) => row.slug)).toEqual(["lurji", "tetri", "mtsvane"]);
    const down = (async () => new Response("", { status: 402, statusText: "Payment Required" })) as typeof fetch;
    await expect(fetchPublishedRows("https://p.supabase.co", "k", down)).rejects.toThrow("402");
  });
});
