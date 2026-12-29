import { describe, expect, it, vi } from "vitest";
import demo from "../../public/data/demo-songs.json";
import type { Song } from "../types/song";
import { parsePortfolio } from "../data/portfolio";
import { parseLocation } from "../router";
import { renderNavigation } from "../components/navigation";
import { collectKaraoke } from "./catalog";
import { renderKaraokeCatalog } from "./catalog-page";
import { openLinkedKaraoke } from "./deep-link";

const song = (slug: string, changes: Partial<Song> = {}): Song => ({ ...demo[0], publicationStatus: "published", slug, lyrics: { ka: "Example lyric", en: null }, learningMapping: { karaokeManifestUrl: `https://cdn.example.com/${slug}/manifest.json` }, ...changes } as Song);
const portfolio = parsePortfolio({ hidden: ["hidden"], order: { two: "2026-12-29", one: "2026-12-28" } });
const manifest = (slug: string, instrumental: string | null = "instrumental.mp3") => ({ version: 1, slug, audio: { originalUrl: "original.mp3", instrumentalUrl: instrumental }, alignment: { authoritativeText: "Example lyric" } });

describe("published karaoke catalog", () => {
  it("uses all visible explicit references, preserving order and excluding drafts, duplicates and generic fallback songs", async () => {
    const request = vi.fn(async (url: string | URL | Request) => Response.json(manifest(String(url).split("/")[3]))) as unknown as typeof fetch;
    const result = await collectKaraoke([song("one"), song("two"), song("one"), song("hidden"), song("winter"), song("draft", { publicationStatus: "draft" }), song("unprepared", { learningMapping: {} })], portfolio, request);
    expect(result.entries.map(entry => entry.slug)).toEqual(["two", "one"]);
    expect(request).toHaveBeenCalledTimes(2);
    expect(result.unavailable).toBe(0);
    expect(result.entries[0]).toMatchObject({ original: true, instrumental: true });
  });

  it("does not advertise missing instruments or broken/mismatched manifests; continues after failures", async () => {
    const request = vi.fn(async (url: string | URL | Request) => {
      const slug = String(url).split("/")[3];
      if (slug === "offline") throw new Error("offline");
      if (slug === "missing") return new Response("", { status: 404 });
      if (slug === "wrong") return Response.json(manifest("different-song"));
      if (slug === "stale") return Response.json({ ...manifest(slug), alignment: { authoritativeText: "Old text" } });
      return Response.json(manifest(slug, null));
    }) as unknown as typeof fetch;
    const result = await collectKaraoke(["offline", "missing", "wrong", "stale", "working"].map(slug => song(slug)), portfolio, request);
    expect(result.unavailable).toBe(4);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]).toMatchObject({ slug: "working", instrumental: false });
  });

  it("skips unsafe references and escapes card fields; renders useful empty and retry states", async () => {
    const request = vi.fn();
    expect((await collectKaraoke([song("bad", { learningMapping: { karaokeManifestUrl: "javascript:alert(1)" } })], portfolio, request)).entries).toEqual([]);
    expect(request).not.toHaveBeenCalled();
    const html = renderKaraokeCatalog([{ slug: "one", title: { ka: "<script>", en: "One" }, poet: null, cover: null, original: true, instrumental: false }], "ka");
    expect(html).toContain('href="/song/one/#karaoke"');
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("ვოკალით");
    expect(html).not.toContain("<span>მინუსი</span>");
    expect(renderKaraokeCatalog([], "en")).toContain("will appear here");
    expect(renderKaraokeCatalog([], "en", "error")).toContain("data-retry-karaoke");
  });

  it("routes both slash forms and keeps bilingual navigation", () => {
    expect(parseLocation("/karaoke/", "")).toEqual({ name: "karaoke" });
    expect(parseLocation("/karaoke", "#top")).toEqual({ name: "karaoke" });
    expect(parseLocation("/karaoke/", "#/admin")).toEqual({ name: "admin" });
    expect(renderNavigation("ka")).toContain('href="/karaoke/">კარაოკე');
    expect(renderNavigation("en")).toContain('href="/karaoke/">Karaoke');
  });

  it("opens a linked panel once and never starts audio", () => {
    const click = vi.fn();
    const scrollIntoView = vi.fn();
    const panel = { dataset: { mounted: "false" }, scrollIntoView, querySelector: () => ({ click }) };
    const root = { querySelector: () => panel } as unknown as ParentNode;
    expect(openLinkedKaraoke(root, "")).toBe(false);
    expect(openLinkedKaraoke(root, "#karaoke")).toBe(true);
    expect(click).toHaveBeenCalledTimes(1);
    panel.dataset.mounted = "true";
    openLinkedKaraoke(root, "#karaoke");
    expect(click).toHaveBeenCalledTimes(1);
    expect(scrollIntoView).toHaveBeenCalled();
  });
});
