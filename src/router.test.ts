import { describe, expect, it } from "vitest";
import { legacySongPath, parseLocation, parseRoute, songPath, songSlugFromPath } from "./router";

describe("hash routing", () => {
  it("parses song, admin and home anchors", () => {
    expect(parseRoute("#/song/two-words")).toEqual({ name: "song", slug: "two-words" });
    expect(parseRoute("#/admin/songs/taflis-tvali/preview")).toEqual({ name: "admin-preview", slug: "taflis-tvali" });
    expect(parseRoute("#/admin")).toEqual({ name: "admin" });
    expect(parseRoute("#music")).toEqual({ name: "home", anchor: "music" });
  });
});

describe("song paths", () => {
  it("builds and reads /song/<slug>/ addresses", () => {
    expect(songPath("two-words")).toBe("/song/two-words/");
    expect(songPath("ქარი")).toBe("/song/%E1%83%A5%E1%83%90%E1%83%A0%E1%83%98/");
    expect(songSlugFromPath("/song/two-words/")).toBe("two-words");
    expect(songSlugFromPath("/song/two-words")).toBe("two-words");
    expect(songSlugFromPath(songPath("ქარი"))).toBe("ქარი");
    expect(songSlugFromPath("/song/%E0%A4%A/")).toBe("");
    expect(songSlugFromPath("/poetry/x/")).toBeNull();
    expect(songSlugFromPath("/")).toBeNull();
  });

  it("treats a song path like the old song hash", () => {
    expect(parseLocation("/song/two-words/", "")).toEqual({ name: "song", slug: "two-words" });
    expect(parseLocation("/song/two-words/", "#karaoke")).toEqual({ name: "song", slug: "two-words" });
    expect(parseLocation("/song/two-words/", "#/admin")).toEqual({ name: "admin" });
    expect(parseLocation("/", "#/song/two-words")).toEqual({ name: "song", slug: "two-words" });
    expect(parseLocation("/", "#music")).toEqual({ name: "home", anchor: "music" });
  });

  it("moves old #/song/ links to the song path", () => {
    expect(legacySongPath("/", "#/song/two-words")).toBe("/song/two-words/");
    expect(legacySongPath("/", "#music")).toBeNull();
    expect(legacySongPath("/poetry/", "#/song/two-words")).toBeNull();
    expect(legacySongPath("/song/a/", "#/song/b")).toBeNull();
  });
});
