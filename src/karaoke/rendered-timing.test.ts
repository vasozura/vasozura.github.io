import { describe, expect, it } from "vitest";
import { manifestFromRenderedTiming, type RenderedTiming } from "./rendered-timing";
import { resolveTimeline } from "./timeline";
import { planKaraokeUpload } from "../../scripts/publish-karaoke-artifacts";

const timing = (): RenderedTiming => ({ title: "Test", source: "lead-sheet MusicXML", lines: [
  { text: "გამარჯობა შენ", start: 2, end: 5, syllables: [{ s: "გამარ", t: 2, d: .5 }, { s: "ჯობა", t: 2.6, d: .7 }, { s: "შენ", t: 4, d: 1 }] },
], chords: [{ t: 0, name: "Am" }, { t: 4, name: "C" }] });
const convert = (input = timing()) => manifestFromRenderedTiming(input, { id: "uuid", slug: "test", lyrics: "Authoritative\npoem" }, "abc123", 10);

describe("rendered karaoke import", () => {
  it("retains exact syllable times, groups words without interpolation and anchors chords", () => {
    const { manifest, warnings } = convert();
    expect(warnings).toEqual([]);
    expect(manifest.alignment.authoritativeText).toBe("Authoritative\npoem");
    expect(manifest.alignment.lines[0].words.map(word => word.text)).toEqual(["გამარჯობა", "შენ"]);
    expect(manifest.alignment.lines[0].words[0].syllables[1].startSeconds).toBe(2.6);
    expect(manifest.chords[0].wordId).toBeNull();
    expect(manifest.chords[1].wordId).toBe("line-0-word-1");
    expect(resolveTimeline(manifest, 4.1).syllable?.text).toBe("შენ");
    expect(resolveTimeline(manifest, 1).line).toBeNull();
    expect(manifest.originalNotes).toEqual([]);
    expect(manifest.sourceConfidence).toBe("review");
  });
  it("preserves mismatched rendered syllables with a review warning rather than retiming them", () => {
    const input = timing(); input.lines[0].text = "Different preview text";
    const { manifest, warnings } = convert(input);
    expect(warnings).toHaveLength(1);
    expect(manifest.alignment.lines[0].text).toBe("Different preview text");
    expect(manifest.alignment.lines[0].words[0].syllables.map(sy => sy.text)).toEqual(["გამარ", "ჯობა", "შენ"]);
  });
  it("rejects incomplete, nonfinite and out-of-range timelines", () => {
    const input = timing(); input.lines[0].syllables[1].d = -1;
    expect(() => convert(input)).toThrow(/syllable/);
    input.lines[0].syllables[1].d = Infinity;
    expect(() => convert(input)).toThrow(/syllable/);
    expect(() => convert({ ...timing(), lines: [] })).toThrow(/Empty/);
    expect(() => convert({ ...timing(), chords: [{ t: 11, name: "C" }] })).toThrow(/chord/);
  });
  it("packages both audio tracks and refuses original audio outside the package", () => {
    const { manifest } = convert();
    expect(planKaraokeUpload(manifest).items.map(item => item.localPath)).toEqual(["instrumental.mp3", "original.mp3"]);
    manifest.audio.originalUrl = "../original.wav";
    expect(() => planKaraokeUpload(manifest)).toThrow(/escapes/);
  });
});
