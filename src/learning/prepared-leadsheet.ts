import type { KaraokeChord, LyricAlignment } from "../karaoke/contracts";
import { quantizeMelody, type SheetNote, type SheetChord, type Syllable } from "./leadsheet";

/** Map supplied canonical-clock syllables only to attacks inside their own interval. */
export function timedSheetLyrics(notes: SheetNote[], alignment: LyricAlignment, beatAt: (seconds: number) => number) {
  const quantized = quantizeMelody(notes).notes;
  const mapping = new Map<number, Syllable>();
  const unassigned: Syllable[] = [];
  let total = 0;
  for (const line of alignment.lines) for (const word of line.words) {
    if (!word.syllables.length) throw new Error(`Missing supplied syllables for word ${word.id}`);
    word.syllables.forEach((syllable, i) => {
      if (!Number.isFinite(syllable.startSeconds) || !Number.isFinite(syllable.endSeconds) || syllable.startSeconds < 0 || syllable.endSeconds <= syllable.startSeconds) throw new Error("Invalid syllable interval");
      const item: Syllable = { text: syllable.text, syllabic: word.syllables.length === 1 ? "single" : i === 0 ? "begin" : i === word.syllables.length - 1 ? "end" : "middle" };
      const start = beatAt(syllable.startSeconds), end = beatAt(syllable.endSeconds);
      const index = quantized.findIndex((n, j) => !mapping.has(j) && notes.some(source => Math.round(source.beat * 4) / 4 === n.beat && source.beat >= start && source.beat < end));
      if (index < 0) unassigned.push(item); else mapping.set(index, item);
      total++;
    });
  }
  return { mapping, unassigned, total };
}

/** Unsupported labels stop review instead of silently changing a supplied harmony. */
export function suppliedSheetChords(chords: KaraokeChord[], beatAt: (seconds: number) => number): SheetChord[] {
  const roots: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const kinds: Record<string, string> = { "": "major", m: "minor", "7": "dominant", maj7: "major-seventh", m7: "minor-seventh", dim: "diminished", aug: "augmented", sus2: "suspended-second", sus4: "suspended-fourth", dim7: "diminished-seventh", m7b5: "half-diminished" };
  return chords.filter(c => !["N.C.", "N", ""].includes(c.symbol.trim())).map(c => {
    if (!Number.isFinite(c.startSeconds) || c.startSeconds < 0 || !Number.isFinite(c.endSeconds) || c.endSeconds <= c.startSeconds) throw new Error("Invalid chord interval");
    const label = c.symbol.replaceAll("♯", "#").replaceAll("♭", "b");
    const match = /^([A-G])([#b]?)(.*)$/.exec(label);
    if (!match || !(match[3] in kinds)) throw new Error(`Unsupported supplied chord: ${c.symbol}`);
    return { beat: Math.round(beatAt(c.startSeconds) * 4) / 4, root: (roots[match[1]] + (match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0) + 12) % 12, kind: kinds[match[3]], label };
  });
}
