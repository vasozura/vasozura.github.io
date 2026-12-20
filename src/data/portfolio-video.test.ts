import { describe, expect, it } from "vitest";
import { parsePortfolio, usePortfolio, videoIdFor } from "./portfolio";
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
  it("picks the most watched clip linked to the song", () => {
    usePortfolio(portfolio);
    expect(videoIdFor("song-a")).toBe("BBBBBBBBBBB");
    expect(videoIdFor("song-b")).toBeNull();
  });

  it("shows the portfolio clip when the song row has none", () => {
    usePortfolio(portfolio);
    const song = { id: "1", slug: "song-a", title: { ka: "ა", en: null }, displayCredit: null, composer: null, lyricistOrPoet: null, translator: null, language: "KA", description: null, coverUrl: null, audioUrl: null, midiUrl: null, musicXmlUrl: null, scorePdfUrl: null, sourceProjectUrl: null, lyrics: null, sunoUrl: null, youtubeUrl: null, youtubeVideoId: null, durationSeconds: null, bpm: null, musicalKey: null, timeSignature: null, difficulty: null, publicationStatus: "published", publicationDate: null } as Song;
    expect(renderSongDetail(song, "ka")).toContain("BBBBBBBBBBB");
  });
});
