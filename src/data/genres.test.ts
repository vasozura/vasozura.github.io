import { describe, expect, it } from "vitest";
import { genreCounts, genreFor, groupByGenre, parsePortfolio, usePortfolio } from "./portfolio";
import { genreRank } from "./genres";
import { filterSongs, emptySongFilters } from "../utils/catalog-filter";
import { renderSongList } from "../components/catalog";
import type { Song } from "../types/song";

const song = (slug: string, ka: string): Song => ({ id: slug, slug, title: { ka, en: ka }, displayCredit: null, composer: null, lyricistOrPoet: null, translator: null, language: "ka", description: null, coverUrl: null, audioUrl: null, midiUrl: null, musicXmlUrl: null, scorePdfUrl: null, sourceProjectUrl: null, lyrics: null, sunoUrl: null, youtubeUrl: null, youtubeVideoId: null, durationSeconds: null, bpm: null, musicalKey: null, timeSignature: null, difficulty: null, publicationStatus: "published", publicationDate: null });

describe("song genres", () => {
  const portfolio = parsePortfolio({ order: {}, hidden: ["dup"], genres: { kids: "S01", jazz: "S08", pop: "S04", dup: "S04", bad: "S99" } });

  it("keeps only known genre codes", () => {
    expect(portfolio.genres).toEqual({ kids: "S01", jazz: "S08", pop: "S04", dup: "S04" });
  });

  it("counts visible songs per genre, leaving out hidden duplicates", () => {
    expect(genreCounts(portfolio)).toEqual({ S01: 1, S08: 1, S04: 1 });
  });

  it("groups rows in the owner's genre order and keeps songs without a genre last", () => {
    const rows = [{ slug: "jazz" }, { slug: "none" }, { slug: "pop" }, { slug: "kids" }];
    expect(groupByGenre(rows, portfolio).map((row) => row.slug)).toEqual(["kids", "pop", "jazz", "none"]);
    expect(genreRank(null)).toBe(8);
  });

  it("filters the local catalog by genre and writes one heading per genre", () => {
    usePortfolio(portfolio);
    expect(genreFor("pop")).toBe("S04");
    const songs = [song("kids", "ბაყაყი"), song("pop", "ქარო"), song("jazz", "სანთელი")];
    expect(filterSongs(songs, { ...emptySongFilters, genre: "S08" }).map((entry) => entry.slug)).toEqual(["jazz"]);
    expect(filterSongs([...songs, song("none", "უცნობი")], { ...emptySongFilters, genre: "other" }).map((entry) => entry.slug)).toEqual(["none"]);
    expect(renderSongList([song("none", "უცნობი")], "ka")).toContain("სხვა");
    const html = renderSongList(songs, "ka");
    expect(html.match(/class="genre-heading"/g)).toHaveLength(3);
    expect(html).toContain("საბავშვო");
    expect(renderSongList(songs, "ka", false)).not.toContain("genre-heading");
  });
});
