import { describe, expect, it } from "vitest";
import { clipFor, parsePortfolio, usePortfolio, videoIdFor, youtubeFor } from "./portfolio";
import { renderSongDetail } from "../components/song-detail";
import type { Song } from "../types/song";

const portfolio = parsePortfolio({
  generated: "2026-12-20", featured: null, order: {}, hidden: [], spotify: {}, apple: {}, covers: {}, artwork: {},
  videos: [
    { id: "AAAAAAAAAAA", title: "ა", titleEn: null, poet: "", written: null, views: 10, channel: "Zura Vasadze", slug: "song-a" },
    { id: "BBBBBBBBBBB", title: "ა", titleEn: null, poet: "", written: null, views: 900, channel: "Zura Alexandria", slug: "song-a" },
  ],
});

describe("portfolio clips on song pages", () => {
  it("uses views when linked clips have no date information", () => {
    usePortfolio(portfolio);
    expect(videoIdFor("song-a")).toBe("BBBBBBBBBBB");
    expect(videoIdFor("song-b")).toBeNull();
  });

  it("shows a newer linked clip even when an older clip has more views", () => {
    usePortfolio(parsePortfolio({ videos: [
      { ...portfolio.videos[0], written: "2026-12-30", views: 0 },
      { ...portfolio.videos[1], written: "2026-07-17", views: 170000 },
    ] }));
    expect(clipFor("song-a", "ა")).toEqual({ id: "AAAAAAAAAAA", published: "2026-12-30" });
  });

  it("uses exported upload dates before writing dates and preserves same-day curated order", () => {
    usePortfolio(parsePortfolio({ videos: [
      { ...portfolio.videos[0], written: "2026-01-01", views: 0 },
      { ...portfolio.videos[1], written: "2026-12-30", views: 170000 },
    ], youtube: [
      { id: "AAAAAAAAAAA", title: "ა", kind: "clip", published: "2026-12-30" },
      { id: "BBBBBBBBBBB", title: "ა", kind: "clip", published: "2026-12-30" },
    ] }));
    expect(clipFor("song-a", "ა")).toEqual({ id: "AAAAAAAAAAA", published: "2026-12-30" });
  });

  it("prefers the newest exported clip over a popular older export", () => {
    usePortfolio(parsePortfolio({ youtube: [
      { id: "AAAAAAAAAAA", title: "ა", kind: "clip", published: "2026-12-30", views: 0 },
      { id: "BBBBBBBBBBB", title: "ა", kind: "clip", published: "2026-01-01", views: 170000 },
    ] }));
    expect(clipFor("song-a", "ა")).toEqual({ id: "AAAAAAAAAAA", published: "2026-12-30" });
  });

  it("shows the portfolio clip when the song row has none", () => {
    usePortfolio(portfolio);
    const song = { id: "1", slug: "song-a", title: { ka: "ა", en: null }, displayCredit: null, composer: null, lyricistOrPoet: null, translator: null, language: "KA", description: null, coverUrl: null, audioUrl: null, midiUrl: null, musicXmlUrl: null, scorePdfUrl: null, sourceProjectUrl: null, lyrics: null, sunoUrl: null, youtubeUrl: null, youtubeVideoId: null, durationSeconds: null, bpm: null, musicalKey: null, timeSignature: null, difficulty: null, publicationStatus: "published", publicationDate: null } as Song;
    expect(renderSongDetail(song, "ka")).toContain("BBBBBBBBBBB");
  });

  it("adds exported clips and karaoke by the song's Georgian title", () => {
    usePortfolio(parsePortfolio({
      videos: [],
      youtube: [
        { id: "CCCCCCCCCCC", title: "რა მოგდის, ქალავ?", kind: "clip", published: "2026-10-23", views: 50, channel: "Zura Vasadze" },
        { id: "DDDDDDDDDDD", title: "რა მოგდის ქალავ", kind: "karaoke", published: "2026-12-12", views: 5, channel: "Zura Vasadze" },
        { id: "EEEEEEEEEEE", title: "რა მოგდის ქალავ", kind: "karaoke", published: "2026-12-05", views: 9, channel: "Zura Vasadze" },
        { id: "FFFFFFFFFFF", title: "სხვა", kind: "lyrics", published: "2026-12-12", views: 1, channel: "Zura Vasadze" },
      ],
    }));
    expect(clipFor("x", "რა მოგდის ქალავ")).toEqual({ id: "CCCCCCCCCCC", published: "2026-10-23" });
    expect(youtubeFor("რა მოგდის ქალავ", "karaoke").map((video) => video.id)).toEqual(["DDDDDDDDDDD", "EEEEEEEEEEE"]);
    const song = { id: "2", slug: "x", title: { ka: "რა მოგდის ქალავ", en: null }, displayCredit: null, composer: null, lyricistOrPoet: null, translator: null, language: "KA", description: null, coverUrl: null, audioUrl: null, midiUrl: null, musicXmlUrl: null, scorePdfUrl: null, sourceProjectUrl: null, lyrics: null, sunoUrl: null, youtubeUrl: null, youtubeVideoId: null, durationSeconds: null, bpm: null, musicalKey: null, timeSignature: null, difficulty: null, publicationStatus: "published", publicationDate: null } as Song;
    const html = renderSongDetail(song, "ka");
    expect(html).toContain("CCCCCCCCCCC");
    expect(html).toContain("watch?v=DDDDDDDDDDD");
    expect(html).not.toContain("EEEEEEEEEEE");
    expect(html).not.toContain("FFFFFFFFFFF");
  });
});
