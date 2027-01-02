import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { inspectKaraokePackages, statusHtml, writeStatusReport } from "./karaoke-status";

const roots: string[] = [];
afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
async function fixture(overrides = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), "karaoke-status-")); roots.push(root);
  const packages = path.join(root, "packages"); const song = path.join(packages, "song");
  await mkdir(song, { recursive: true });
  const manifest = { version: 1, slug: "song", audio: { originalUrl: "./original.mp3", instrumentalUrl: "./minus.mp3" }, alignment: { lines: [{ text: "Exercise", startSeconds: 1, endSeconds: 2 }] }, exports: {}, melodySource: "supplied-midi", ...overrides };
  await writeFile(path.join(song, "manifest.json"), JSON.stringify(manifest));
  for (const name of ["original.mp3", "minus.mp3"]) await writeFile(path.join(song, name), "fixture only, no media");
  const index = path.join(packages, "index.json");
  const entry = { folder: "song", title: "სატესტო", slug: "song", status: "ready", package: "song" };
  const setRows = (report: unknown[]) => writeFile(index, JSON.stringify({ generatedAt: "2027-01-02", report }));
  await setRows([entry]);
  return { root, packages, song, index, entry, setRows };
}
describe("offline karaoke status inventory", () => {
  it("records supplied source and draft-score review without declaring approval", async () => {
    const f = await fixture({ exports: { leadSheetMusicXml: "./score.xml", leadSheetPdf: "./draft.pdf" }, leadSheet: { status: "review" } });
    for (const file of ["score.xml", "draft.pdf"]) await writeFile(path.join(f.song, file), "fixture");
    const [row] = (await inspectKaraokePackages(f.index)).rows;
    expect(row).toMatchObject({ karaoke: "files-present", score: "files-present", scoreReview: "review", source: "supplied-midi", errors: [] });
    expect(row.warnings.join()).toContain("not certified");
  });
  it("retains held/unknown entries and Winter without inspecting their package paths", async () => {
    const f = await fixture();
    await f.setRows([{ ...f.entry, status: "held", reason: "Identity unresolved", package: "//unreachable/share" }, { ...f.entry, slug: "winter", package: "//unreachable/share" }, { folder: "pending" }]);
    const rows = (await inspectKaraokePackages(f.index)).rows;
    expect(rows.map(row => row.karaoke)).toEqual(["held", "held", "held"]);
    expect(rows[0].warnings).toContain("Identity unresolved");
    expect(rows.every(row => row.score === "unknown" && row.errors.length === 0)).toBe(true);
  });
  it("reports missing audio, malformed timing and partial scores per row", async () => {
    const f = await fixture({ audio: { originalUrl: "./missing.mp3" }, alignment: { lines: [{ text: "x", startSeconds: 3, endSeconds: 1 }] }, exports: { leadSheetMusicXml: "./missing.xml" } });
    const [row] = (await inspectKaraokePackages(f.index)).rows;
    expect(row.karaoke).toBe("incomplete"); expect(row.score).toBe("incomplete"); expect(row.errors).toHaveLength(5);
  });
  it("does not fetch remote files or follow encoded traversal and directory links", async () => {
    const f = await fixture({ audio: { originalUrl: "https://example.invalid/audio", instrumentalUrl: "./%2e%2e/%2e%2e/outside.mp3" } });
    await writeFile(path.join(f.root, "outside.mp3"), "fixture");
    const first = (await inspectKaraokePackages(f.index)).rows[0];
    expect(first.karaoke).toBe("incomplete"); expect(first.errors.join()).toContain("outside package");
    const linked = path.join(f.packages, "linked");
    await symlink(f.root, linked, process.platform === "win32" ? "junction" : "dir");
    await f.setRows([{ ...f.entry, package: "linked" }, { ...f.entry, package: "../" }]);
    expect((await inspectKaraokePackages(f.index)).rows.every(row => row.karaoke === "error")).toBe(true);
  });
  it("isolates corrupt/mismatched packages and keeps later good entries", async () => {
    const f = await fixture(); await mkdir(path.join(f.packages, "bad"));
    await writeFile(path.join(f.packages, "bad/manifest.json"), "{broken");
    await f.setRows([{ ...f.entry, package: "bad" }, { ...f.entry, slug: "other" }, f.entry]);
    expect((await inspectKaraokePackages(f.index)).rows.map(row => row.karaoke)).toEqual(["error", "error", "files-present"]);
  });
  it("escapes indexed metadata in the standalone dashboard", async () => {
    const f = await fixture(); await f.setRows([{ ...f.entry, title: '<script>alert("x")</script>', warnings: ["<img onerror='x'>"] }]);
    const html = statusHtml(await inspectKaraokePackages(f.index));
    expect(html).not.toContain('<script>alert'); expect(html).not.toContain("<img onerror");
    expect(html).toContain("&lt;script&gt;"); expect(html).toContain("default-src 'none'");
  });
  it("writes outside source packages, refuses replacement and preserves source bytes", async () => {
    const f = await fixture(); const before = await readFile(path.join(f.song, "manifest.json"));
    await expect(writeStatusReport(f.index, path.join(f.packages, "report"))).rejects.toThrow("outside the package root");
    const output = path.join(f.root, "report"); await writeStatusReport(f.index, output);
    expect((await readdir(output)).sort()).toEqual(["index.html", "status.json"]);
    await expect(writeStatusReport(f.index, output)).rejects.toMatchObject({ code: "EEXIST" });
    expect(await readFile(path.join(f.song, "manifest.json"))).toEqual(before);
  });
});
