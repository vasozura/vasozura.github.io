import { describe, expect, it } from "vitest";
import { filterClips, mediaUrl, validInterest, type SampleClip } from "./catalog";

describe("clip samples draft", () => {
  it("matches all search terms across title, category and tags", () => {
    const clip = { title: "Night in Tbilisi", category: "city", tags: ["Rain", "street"] } as SampleClip;
    expect(filterClips([clip], " CITY rain ")).toEqual([clip]);
    expect(filterClips([clip], "rain sunny")).toEqual([]);
    expect(filterClips([clip], "")).toEqual([clip]);
  });
  it("rejects unsafe URLs, invalid ids and configuration credentials", () => {
    expect(mediaUrl("/clip-samples", "clip_1", "preview.mp4")).toBe("/clip-samples/clip_1/preview.mp4");
    expect(mediaUrl("https://media.example/clips", "a", "poster.jpg")).toBe("https://media.example/clips/a/poster.jpg");
    for (const base of ["", "//evil.example", "javascript:alert(1)", "https://user:secret@example.com", "https://example.com/?token=secret"]) {
      expect(mediaUrl(base, "a", "preview.mp4")).toBeNull();
    }
    expect(mediaUrl("/clips", "../escape", "preview.mp4")).toBeNull();
  });
  it("requires a bounded email and explicit consent", () => {
    expect(validInterest("owner@example.com", true)).toBe(true);
    expect(validInterest("owner@example.com", false)).toBe(false);
    expect(validInterest("not-an-email", true)).toBe(false);
    expect(validInterest(`${"a".repeat(255)}@example.com`, true)).toBe(false);
  });
});
