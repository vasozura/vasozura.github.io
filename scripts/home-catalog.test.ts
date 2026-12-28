import { describe, expect, it } from "vitest";
import type { Song } from "../src/types/song";
import { renderHomeCatalog } from "./home-catalog";

describe("static home catalog", () => {
  it("links every supplied song and poetry without needing JavaScript", () => {
    const html = renderHomeCatalog([
      { slug: "first", title: { ka: "პირველი" }, lyricistOrPoet: { ka: "პოეტი" } },
      { slug: "second", title: { ka: "მეორე" } },
    ] as Song[]);
    expect(html).toContain('href="/song/first/">პირველი</a> — პოეტი');
    expect(html).toContain('href="/song/second/">მეორე</a>');
    expect(html).toContain('href="/poetry/"');
    expect(html).not.toContain("<noscript>");
  });

  it("escapes catalog text and supports an empty catalog", () => {
    const html = renderHomeCatalog([{ slug: "safe", title: { ka: "<script>&" }, lyricistOrPoet: { ka: '<img src="x">' } }] as Song[]);
    expect(html).toContain("&lt;script&gt;&amp;");
    expect(html).not.toContain("<img");
    expect(renderHomeCatalog([])).toContain('href="/poetry/"');
  });
});
