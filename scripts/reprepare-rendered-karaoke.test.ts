import { describe, expect, it } from "vitest";
import { manifestFromRenderedTiming, type RenderedTiming } from "../src/karaoke/rendered-timing";
import { repairRenderedManifest } from "./reprepare-rendered-karaoke";

const timing: RenderedTiming = { title: "Test", source: "owner editor", chords: [], lines: [
  { text: "Hello!", start: 1, end: 2, syllables: [{ s: "Hello", t: 1.2, d: .7 }] },
  { text: "Hello!", start: 4, end: 5, syllables: [{ s: "Hello", t: 4.1, d: .8 }] },
] };
const previous = manifestFromRenderedTiming(timing, { id: "id", slug: "slug", lyrics: "Old lyrics" }, "abc123", 10).manifest;
const song = { id: "id", slug: "slug", status: "published", lyrics_ka: "Hello.\r\n\r\n---\r\nHello." };
describe("local rendered karaoke repair", () => {
  it("uses the exact normalized row text while preserving all editor times, syllables and repeats", () => {
    const before = structuredClone(timing);
    const result = repairRenderedManifest(previous, timing, song);
    expect(result.manifest.alignment.authoritativeText).toBe("Hello.\n\n---\nHello.");
    expect(result.mapping).toEqual([{ editorLine: 1, authoritativeLines: [1, 4] }, { editorLine: 2, authoritativeLines: [1, 4] }]);
    expect(result.manifest.alignment.lines.map(line => [line.startSeconds, line.endSeconds, line.words[0].syllables[0].startSeconds])).toEqual([[1, 2, 1.2], [4, 5, 4.1]]);
    expect(timing).toEqual(before);
    expect(previous.alignment.authoritativeText).toBe("Old lyrics");
  });
  it("rejects a wrong song, draft, missing lyrics, unknown editor text and incomplete coverage", () => {
    for (const change of [{ id: "other" }, { slug: "other" }, { status: "draft" }, { lyrics_ka: null }, { lyrics_ka: "Unrelated" }, { lyrics_ka: "Hello\nMissing verse" }]) {
      expect(() => repairRenderedManifest(previous, timing, { ...song, ...change })).toThrow();
    }
  });
});
