import { expect, it } from "vitest";
import { suppliedSheetChords, timedSheetLyrics } from "./prepared-leadsheet";
import { buildLeadSheet, type SheetNote } from "./leadsheet";
import { createBasicLyricsAlignment } from "../karaoke/presentation";

it("keeps supplied timed syllables at their attacks, retaining text with no matching note", () => {
  const notes: SheetNote[] = [0.03, 2.02].map(beat => ({ beat, duration: 0.5, midi: 60, velocity: 0.8 }));
  const alignment = createBasicLyricsAlignment("ცა მზე ზღვა", 3);
  const words = alignment.lines[0].words;
  words.forEach((word, i) => { word.syllables = [{ id: `s${i}`, text: word.text, startSeconds: i, endSeconds: i + 0.9, noteIds: [] }]; });
  const timed = timedSheetLyrics(notes, alignment, t => t);
  expect([...timed.mapping.values()].map(s => s.text)).toEqual(["ცა", "ზღვა"]);
  expect(timed.unassigned.map(s => s.text)).toEqual(["მზე"]);
  const chords = suppliedSheetChords([{ id: "c", symbol: "F♯m7", startSeconds: 0, endSeconds: 3, wordId: null, source: "manual" }], t => t);
  const result = buildLeadSheet({ title: "Exercise", titleEn: "Exercise", lyricist: "Exercise", notes, accompaniment: [], lyrics: alignment.authoritativeText, bpm: 60, meter: [4,4], meterSource: "test", timedLyrics: timed, suppliedChords: chords });
  expect(result.xml).toContain("<root-step>F</root-step><root-alter>1</root-alter>");
  expect(result.xml).toContain("<kind>minor-seventh</kind>");
  expect(result.xml).not.toContain("<text>მზე</text>");
  expect(result.review.unassignedSyllables).toEqual([{ text: "მზე", syllabic: "single" }]);
});

it("rejects unsupported supplied harmony and invalid intervals without simplifying them", () => {
  const chord = { id: "c", symbol: "C13/G", startSeconds: 0, endSeconds: 1, wordId: null, source: "manual" as const };
  expect(() => suppliedSheetChords([chord], t => t)).toThrow("Unsupported supplied chord");
  expect(() => suppliedSheetChords([{ ...chord, symbol: "C", endSeconds: -1 }], t => t)).toThrow("Invalid chord interval");
});
