import { describe, expect, it } from "vitest";
import type { Song } from "../types/song";
import { songDescription, songJsonLd, songPageTitle, songUrl, songVideoJsonLd } from "./seo";

const song = {
  id: "1", slug: "ra-mogdis-kalav", title: { ka: "რა მოგდის ქალავ", en: "Ra Mogdis Kalav" }, displayCredit: null,
  composer: null, lyricistOrPoet: { ka: "ბერდია ბერიაშვილი", en: null }, translator: null, language: "KA", description: null,
  coverUrl: null, audioUrl: null, midiUrl: null, musicXmlUrl: null, scorePdfUrl: null, sourceProjectUrl: null,
  lyrics: { ka: "[Verse]\nპირველი სტრიქონი\nმეორე სტრიქონი\n\n" + "გრძელი სიტყვა ".repeat(30), en: null },
  sunoUrl: null, youtubeUrl: null, youtubeVideoId: "CyVj82pN18o", durationSeconds: 185, bpm: null, musicalKey: null,
  timeSignature: null, difficulty: null, publicationStatus: "published", publicationDate: null,
} as Song;

describe("song page metadata", () => {
  it("builds title, canonical and description", () => {
    expect(songPageTitle(song)).toBe("რა მოგდის ქალავ — ბერდია ბერიაშვილი | Zura Alexandria");
    expect(songUrl(song.slug)).toBe("https://zuraalexandria.com/song/ra-mogdis-kalav/");
    const description = songDescription(song);
    expect(description.startsWith("პირველი სტრიქონი / მეორე სტრიქონი / გრძელი")).toBe(true);
    expect(description.length).toBeLessThanOrEqual(155);
    expect(description).not.toContain("[Verse]");
  });

  it("describes the song as a MusicRecording", () => {
    const data = songJsonLd(song, { spotify: "https://open.spotify.com/album/x" }) as Record<string, any>;
    expect(data["@type"]).toBe("MusicRecording");
    expect(data.url).toBe("https://zuraalexandria.com/song/ra-mogdis-kalav/");
    expect(data.byArtist.name).toBe("Zura Alexandria");
    expect(data.recordingOf.lyricist.name).toBe("ბერდია ბერიაშვილი");
    expect(data.inLanguage).toBe("ka");
    expect(data.duration).toBe("PT3M5S");
    expect(data.sameAs).toEqual(["https://www.youtube.com/watch?v=CyVj82pN18o", "https://open.spotify.com/album/x"]);
  });

  it("describes the clip as a VideoObject", () => {
    const video = songVideoJsonLd(song, "2026-07-17") as Record<string, any>;
    expect(video["@type"]).toBe("VideoObject");
    expect(video.uploadDate).toBe("2026-07-17");
    expect(video.thumbnailUrl).toBe("https://i.ytimg.com/vi/CyVj82pN18o/hqdefault.jpg");
    expect(video.embedUrl).toBe("https://www.youtube.com/embed/CyVj82pN18o");
    expect(songVideoJsonLd({ ...song, youtubeVideoId: null }, "2026-07-17")).toBeNull();
    expect(songVideoJsonLd(song, null)).toBeNull();
  });
});
