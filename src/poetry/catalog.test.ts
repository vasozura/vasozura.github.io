import { loadPoetryDaily, parsePoetryDaily } from "./daily";
import { afterEach, describe, expect, it, vi } from "vitest";
import { dailyPoem, tbilisiDate, matchPoem, normalizeGeorgian, recordings, type PoetryCatalog, type Recording } from "./catalog";
import { poetryTeaser, renderPoetry } from "./pages";
const catalog: PoetryCatalog = { overrides: {}, poets: [{ slug: "akaki", name: { ka: "აკაკი წერეთელი", en: "Akaki Tsereteli" }, birthYear: 1840, deathYear: 1915, bio: { ka: "ბიო", en: "Bio" }, sources: [], poemCount: 1, poems: [{ slug: "suliko", title: "სულიკო", text: "სად ხარ, ჩემო\n\nსულიკო?", sourceFile: "source.docx", sourceNotes: [] }] }] };
const record: Recording = { slug: "song", title: "სულიკო!", poet: "აკაკი წერეთელი" };
const illustration = { poet: "akaki", poem: "suliko", image: "/poetry/daily/2026-12-05.webp", og: "/poetry/daily/2026-12-05.jpg", alt: 'ბაღი "სულიკო"', song: "song" };
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
describe("daily poetry illustrations", () => {
  it("uses a prefilled entry at midnight in Tbilisi, preserving rotation before it", () => {
    const selected = { ...catalog, daily: { "2026-12-05": illustration } };
    const before = new Date("2026-12-04T19:59:59Z");
    const after = new Date("2026-12-04T20:00:00Z");
    expect(tbilisiDate(before)).toBe("2026-12-04");
    expect(tbilisiDate(after)).toBe("2026-12-05");
    expect(dailyPoem(selected, before)).toEqual(dailyPoem(catalog, before));
    expect(dailyPoem(selected, after)?.daily).toEqual(illustration);
    expect(dailyPoem({ ...selected, daily: { "2026-12-05": { ...illustration, poem: "missing" } } }, after)).toEqual(dailyPoem(catalog, after));
  });
  it("discards malformed entries and unsafe image/song paths", () => {
    for (const invalid of [null, [], { days: [] }, { days: { bad: illustration } }, { days: { "2026-12-05": null } }]) expect(parsePoetryDaily(invalid)).toEqual({});
    for (const invalid of [{ image: "https://example.com/image.webp" }, { og: "javascript:alert(1)" }, { alt: null }, { song: "../bad" }, { poet: 7 }]) {
      expect(parsePoetryDaily({ days: { "2026-12-05": { ...illustration, ...invalid } } })).toEqual({});
    }
    expect(parsePoetryDaily({ days: { "2026-12-05": illustration } })).toEqual({ "2026-12-05": illustration });
  });
  it("loads without caching and tolerates 404, malformed JSON and network failure", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ days: { "2026-12-05": illustration } }) })
      .mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true, json: async () => { throw new Error("bad JSON"); } }).mockRejectedValueOnce(new Error("offline"));
    vi.stubGlobal("fetch", fetcher);
    expect(await loadPoetryDaily()).toEqual({ "2026-12-05": illustration });
    expect(fetcher).toHaveBeenCalledWith("/data/poetry-daily.json", { cache: "no-cache" });
    for (let i = 0; i < 3; i++) expect(await loadPoetryDaily()).toEqual({});
  });
  it("renders bilingual teasers with dimensions, escaped alt, loading policy and song links", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-05T10:00Z"));
    const selected = { ...catalog, daily: { "2026-12-05": illustration } };
    const home = poetryTeaser(selected, "ka", true);
    expect(home).toContain('width="1200" height="800"');
    expect(home).toContain('alt="ბაღი &quot;სულიკო&quot;"');
    expect(home).toContain("მოუსმინე");
    expect(home).toContain('href="/#/song/song"');
    expect(home).not.toContain('loading="lazy"');
    expect(home).toContain("</div></section>");
    expect(poetryTeaser(selected, "en")).toContain('loading="lazy"');
    expect(poetryTeaser(selected, "en")).toContain("Listen");
  });
  it("uses any dated illustration on the poem page, with a recording cover taking priority for metadata", () => {
    const selected = { ...catalog, daily: { "2026-12-05": illustration } };
    const page = renderPoetry(selected, "/poetry/akaki/suliko", "ka");
    expect(page.html.indexOf(illustration.image)).toBeLessThan(page.html.indexOf('class="poem-text"'));
    expect(page.cover).toBe("https://zuraalexandria.com" + illustration.og);
    expect(renderPoetry(selected, "/poetry/akaki/suliko", "en", [{ ...record, coverUrl: "/covers/song.webp" }]).cover).toBe("https://zuraalexandria.com/covers/song.webp");
    expect(renderPoetry(selected, "/poetry/akaki", "en").html).not.toContain(illustration.image);
  });
});
describe("poetry matching", () => {
  it("normalizes Georgian case/punctuation and requires the poet", () => {
    expect(normalizeGeorgian("ᲡᲣᲚᲘᲙᲝ!")).toBe("სულიკო");
    expect(matchPoem(record, catalog)?.poem.slug).toBe("suliko");
    expect(matchPoem({ ...record, poet: "სხვა" }, catalog)).toBeNull();
    expect(matchPoem({ ...record, poet: "" }, catalog)).toBeNull();
  });
  it("allows only close fuzzy titles and rejects ambiguous matches", () => {
    const long = { ...catalog, poets: [{ ...catalog.poets[0], poems: [{ ...catalog.poets[0].poems![0], title: "აღმართ აღმართ მივდიოდი" }] }] };
    expect(matchPoem({ ...record, title: "აღმართ აღმართ მივდიოდ" }, long)).not.toBeNull();
    expect(matchPoem({ ...record, title: "სრულიად სხვა სათაური" }, long)).toBeNull();
    const ambiguous = { ...catalog, poets: [{ ...catalog.poets[0], poems: [...catalog.poets[0].poems!, { ...catalog.poets[0].poems![0], slug: "variant" }] }] };
    expect(matchPoem(record, ambiguous)).toBeNull();
  });
  it("honors explicit matches, suppression and invalid overrides", () => {
    expect(matchPoem({ ...record, poet: "" }, { ...catalog, overrides: { song: "akaki/suliko" } })?.poem.slug).toBe("suliko");
    expect(matchPoem(record, { ...catalog, overrides: { song: null } })).toBeNull();
    expect(matchPoem(record, { ...catalog, overrides: { song: "missing" } })).toBeNull();
  });
  it("uses UTC daily rotation without changing within a day", () => {
    expect(dailyPoem(catalog, new Date("2026-12-03T00:01Z"))).toEqual(dailyPoem(catalog, new Date("2026-12-03T23:59Z")));
    expect(dailyPoem({ poets: [], overrides: {} })).toBeNull();
    expect(recordings([], null)).toEqual([]);
  });
  it("renders real paths, preserved stanzas, bilingual UI and escaped content", () => {
    const result = renderPoetry(catalog, "/poetry/akaki/suliko", "en", [record]);
    expect(result.found).toBe(true);
    expect(result.html).toContain('lang="ka"');
    expect(result.html).toContain("სად ხარ, ჩემო\n\nსულიკო?");
    expect(result.html).toContain("Songs");
    expect(result.canonical).toBe("https://zuraalexandria.com/poetry/akaki/suliko");
    expect(renderPoetry(catalog, "/poetry/akaki/missing", "ka").found).toBe(false);
    expect(renderPoetry(catalog, "/poetry/%ZZ", "ka").found).toBe(false);
    expect(renderPoetry(catalog, "/poetry/", "en").html).toContain("Search poets");
  });
});
