import { describe, expect, it, vi } from "vitest";
import type { Song } from "../types/song";
import type { CatalogPage } from "../data/song-repository";
import { loadKaraokeCatalog, preparedKaraokeSongs, renderKaraokeCatalog } from "./catalog";
import { parseLocation } from "../router";

const song = (overrides: Partial<Song> = {}): Song => ({
  id: "one", slug: "one", publicationStatus: "published", audioUrl: "/song.mp3",
  title: { ka: "ერთი", en: "One" }, lyricistOrPoet: { ka: "პოეტი", en: "Poet" },
  lyrics: { ka: "ტექსტი", en: null }, learningMapping: { karaokeManifestUrl: "/karaoke/one/manifest.json" },
  ...overrides,
} as Song);
const page = (songs: Song[], hasMore = false, offset = 0): CatalogPage => ({ songs, hasMore, offset, limit: 48, total: 49 });

describe("prepared karaoke catalog", () => {
  it("excludes drafts, hidden rows, Winter's hold, missing packages, audio and lyrics, and duplicate slugs", () => {
    const ready = song();
    const rows = [ready, song(), song({ slug: "winter" }), song({ slug: "hidden" }), song({ slug: "draft", publicationStatus: "draft" }), song({ slug: "no-package", learningMapping: {} }), song({ slug: "no-audio", audioUrl: null }), song({ slug: "no-text", lyrics: null }), song({ slug: "blank-text", lyrics: { ka: " ", en: null } })];
    expect(preparedKaraokeSongs(rows, ["hidden"])).toEqual([ready]);
  });
  it("rejects unsafe manifest or audio schemes and permits English-only lyrics", () => {
    expect(preparedKaraokeSongs([song({ audioUrl: "javascript:alert(1)" }), song({ learningMapping: { karaokeManifestUrl: "data:text/html,x" } })])).toEqual([]);
    expect(preparedKaraokeSongs([song({ lyrics: { ka: null, en: "Words" } })])).toHaveLength(1);
  });
  it("loads later pages so packages beyond the initial page are included", async () => {
    const first = Array.from({ length: 48 }, (_, i) => song({ id: String(i), slug: String(i), learningMapping: {} }));
    const loader = vi.fn().mockResolvedValueOnce(page(first, true)).mockResolvedValueOnce(page([song()], false, 48));
    const result = await loadKaraokeCatalog(loader, vi.fn());
    expect(preparedKaraokeSongs(result)).toHaveLength(1);
    expect(loader).toHaveBeenLastCalledWith({ offset: 48, limit: 48 });
  });
  it("uses local data only for an unconfigured first page and surfaces remote failures", async () => {
    const local = vi.fn().mockResolvedValue([song()]);
    expect(await loadKaraokeCatalog(async () => null, local)).toHaveLength(1);
    const remote = vi.fn().mockResolvedValueOnce(page([song()], true)).mockRejectedValueOnce(new Error("offline"));
    await expect(loadKaraokeCatalog(remote, local)).rejects.toThrow("offline");
    expect(local).toHaveBeenCalledTimes(1);
  });
  it("refuses stalled or disappearing pagination instead of reporting a complete catalog", async () => {
    await expect(loadKaraokeCatalog(async () => page([], true), vi.fn())).rejects.toThrow("no progress");
    const loader = vi.fn().mockResolvedValueOnce(page([song()], true)).mockResolvedValueOnce(null);
    await expect(loadKaraokeCatalog(loader, vi.fn())).rejects.toThrow("during pagination");
  });
  it("renders both languages, escaped titles/credits and encoded song links without loading media", () => {
    const row = song({ slug: "ქართული", title: { ka: "<ერთი>", en: "<One>" }, lyricistOrPoet: { ka: "<პოეტი>", en: "<Poet>" } });
    const ka = renderKaraokeCatalog([row], "ka");
    const en = renderKaraokeCatalog([row], "en");
    expect(ka).toContain("&lt;ერთი&gt;");
    expect(en).toContain("&lt;Poet&gt;");
    expect(en).toContain(`/song/${encodeURIComponent(row.slug)}/#vocal-karaoke`);
    expect(en).not.toMatch(/<audio|<iframe|<script/);
    expect(renderKaraokeCatalog([], "en")).toContain("No karaoke songs found.");
  });
  it("routes only the karaoke index and preserves owner admin access", () => {
    expect(parseLocation("/karaoke/", "")).toEqual({ name: "karaoke" });
    expect(parseLocation("/karaoke", "#main-content")).toEqual({ name: "karaoke" });
    expect(parseLocation("/karaoke/", "#/admin")).toEqual({ name: "admin" });
    expect(parseLocation("/karaoke/one/manifest.json", "").name).toBe("home");
  });
});
