import { mkdtemp, readFile, writeFile, rm, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { planSunoIntake, runIntakeCli } from "./plan-suno-intake";

const a = "00000000-0000-4000-8000-000000000001";
const b = "11111111-0000-4000-8000-000000000002";
const c = "22222222-0000-4000-8000-000000000003";
const song = (id = a, title = "Sample one", visibility = "public") => ({ id, title, visibility, lyrics: "Exercise text", style: "acoustic", duration: 60 });
const snapshot = (songs: unknown[] = [song()]) => ({ schema: "zura-suno-snapshot/v1", owner: "vazinte2", observedAt: "2027-01-02T00:00:00Z", songs });
const known = (songs: unknown[] = []) => ({ schema: "zura-suno-known/v1", songs });
const portfolio = { order: {}, hidden: [], videos: [] };
const seen = (songs: unknown[] = []) => ({ schema: "zura-suno-seen/v1", songs });
const queue = (songs: unknown[] = []) => ({ schema: "zura-suno-queue/v1", songs });
const plan = (overrides = {}) => planSunoIntake({ snapshot: snapshot(), known: known(), portfolio, ...overrides });

describe("offline Public Suno intake", () => {
  it("puts first-run Public songs in review without fabricating download/import receipts", () => {
    const result = plan();
    expect(result.queueAdditions).toMatchObject([{ suno_id: a, status: "review", draft_slug: null, audio: null, lyrics: "Exercise text" }]);
    expect(result.seenCandidates).toEqual([]);
    expect(result.dryRun).toBe(true);
  });
  it("classifies later discoveries as new but requires identity review for same-title takes", () => {
    const result = plan({ seen: seen(), snapshot: snapshot([song(a, "Same title"), song(b, "Same title"), song(c, "Unique")]) });
    expect(result.queueAdditions.map((s) => s.status)).toEqual(["review", "review", "new"]);
    expect(result.queueAdditions[0].candidates).toEqual([`snapshot:${b}`]);
  });
  it("excludes private and unverified generations before catalog/seen matching", () => {
    const result = plan({ snapshot: snapshot([song(a, "Private", "private"), song(b, "Unknown", "unknown")]), seen: seen([{ suno_id: a }]) });
    expect(result.queueAdditions).toEqual([]);
    expect(result.seenCandidates).toEqual([]);
    expect(result.unchanged).toEqual([]);
    expect(result.excluded).toHaveLength(2);
  });
  it("deduplicates exact generation IDs/URLs across site, DistroKid and Spotify", () => {
    const result = plan({ snapshot: snapshot([song(a), song(b), song(c)]), known: known([
      { source: "site", ref: "draft-song", suno_id: a.toUpperCase() },
      { source: "distrokid", ref: "release", suno_url: `https://suno.com/song/${b}/` },
      { source: "spotify", ref: "track", suno_id: c },
    ]) });
    expect(result.seenCandidates).toHaveLength(3);
    expect(result.queueAdditions).toEqual([]);
  });
  it("holds title-only and hidden-slug matches instead of silently marking them seen", () => {
    const result = plan({ seen: seen(), known: known([{ source: "site", ref: "different-take", title: "SAMPLE ONE!" }]),
      portfolio: { order: {}, hidden: ["source-001-00000000"], videos: [{ id: "video", title: "Sample one", slug: null }] } });
    expect(result.queueAdditions[0]).toMatchObject({ status: "review", candidates: ["portfolio:video:video", "site:different-take", "slug:source-001-00000000"] });
    expect(result.seenCandidates).toEqual([]);
  });
  it("preserves queued rows and existing review/import state on retries", () => {
    const input = { snapshot: snapshot([song(a), song(b)]), known: known(), portfolio,
      seen: seen([{ suno_id: b }]), queue: queue([{ suno_id: a, status: "review", draft_slug: "owner-draft", custom: "keep" }]) };
    const before = JSON.stringify(input);
    const result = planSunoIntake(input);
    expect(result.unchanged).toHaveLength(2);
    expect(result.queueAdditions).toEqual([]);
    expect(JSON.stringify(input)).toBe(before);
  });
  it("rejects malformed or ambiguous identity evidence before producing a plan", () => {
    expect(() => plan({ snapshot: snapshot([song(a), song(a)]) })).toThrow("duplicate ID");
    expect(() => plan({ snapshot: snapshot([song(a.slice(0, 8))]) })).toThrow("full Suno UUID");
    expect(() => plan({ snapshot: snapshot([song(a, "title", "published")]) })).toThrow("visibility");
    expect(() => plan({ snapshot: { ...snapshot(), owner: "other-owner" } })).toThrow("owner");
    expect(() => plan({ snapshot: { ...snapshot(), observedAt: "2027-01-02" } })).toThrow("timestamp");
    expect(() => plan({ known: known([{ source: "site", ref: "x", suno_id: a, suno_url: `https://suno.com/song/${b}` }]) })).toThrow("disagree");
    expect(() => plan({ known: known([{ source: "site", ref: "x", suno_url: `https://suno.com.evil/song/${a}` }]) })).toThrow("canonical");
    expect(() => plan({ queue: queue([{ suno_id: a }, { suno_id: a }]) })).toThrow("duplicate ID");
  });
  it("retains missing metadata as blockers and never derives lyrics or a poet from titles", () => {
    const result = plan({ snapshot: snapshot([{ id: a, title: "Exercise - Someone", visibility: "public" }]) });
    expect(result.queueAdditions[0]).toMatchObject({ lyrics: "", poet: null, duration: null, blockers: ["WAV/cover acquisition and draft import not performed", "missing supplied lyrics"] });
  });
  it("CLI is read-only by default and refuses to replace any output, queue or snapshot", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "suno-plan-"));
    try {
      const files: Record<string, unknown> = { snapshot: snapshot(), known: known(), portfolio, seen: seen(), queue: queue() };
      const args: string[] = [];
      for (const [name, value] of Object.entries(files)) {
        const filename = path.join(dir, `${name}.json`);
        await writeFile(filename, JSON.stringify(value));
        args.push(`--${name}=${filename}`);
      }
      const before = await Promise.all(Object.keys(files).map((name) => readFile(path.join(dir, `${name}.json`), "utf8")));
      expect((await runIntakeCli(args)).queueAdditions[0].status).toBe("new");
      expect(await readdir(dir)).toHaveLength(5);
      const output = path.join(dir, "proposal.json");
      await runIntakeCli([...args, `--output=${output}`]);
      await expect(runIntakeCli([...args, `--output=${output}`])).rejects.toThrow("EEXIST");
      await expect(runIntakeCli([...args, `--output=${path.join(dir, "queue.json")}`])).rejects.toThrow("EEXIST");
      await expect(runIntakeCli([...args, "--publish"])).rejects.toThrow("Unsupported");
      const after = await Promise.all(Object.keys(files).map((name) => readFile(path.join(dir, `${name}.json`), "utf8")));
      expect(after).toEqual(before);
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
