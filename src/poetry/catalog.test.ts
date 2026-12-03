import { describe, expect, it } from "vitest";
import { dailyPoem, matchPoem, normalizeGeorgian, recordings, type PoetryCatalog, type Recording } from "./catalog";
import { renderPoetry } from "./pages";
const catalog: PoetryCatalog = { overrides: {}, poets: [{ slug: "akaki", name: { ka: "აკაკი წერეთელი", en: "Akaki Tsereteli" }, birthYear: 1840, deathYear: 1915, bio: { ka: "ბიო", en: "Bio" }, sources: [], poemCount: 1, poems: [{ slug: "suliko", title: "სულიკო", text: "სად ხარ, ჩემო\n\nსულიკო?", sourceFile: "source.docx", sourceNotes: [] }] }] };
const record: Recording = { slug: "song", title: "სულიკო!", poet: "აკაკი წერეთელი" };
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
