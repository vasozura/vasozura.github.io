import type { KaraokeArtifactManifest, LyricWord } from "./contracts";

export interface RenderedTiming {
  title: string;
  titleEn?: string;
  source: string;
  lines: Array<{ text: string; start: number; end: number; syllables: Array<{ s: string; t: number; d: number }> }>;
  chords: Array<{ t: number; name: string }>;
}

export const normalizedText = (text: string): string => text.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** Import the renderer's clock verbatim. No pitch analysis, interpolation or lyric realignment. */
export function manifestFromRenderedTiming(timing: RenderedTiming, song: { id: string; slug: string; lyrics: string }, checksum: string, duration: number): { manifest: KaraokeArtifactManifest; warnings: string[] } {
  if (!timing.lines.length || !Number.isFinite(duration) || duration <= 0) throw new Error("Empty timing or invalid audio duration.");
  const warnings: string[] = [];
  let previousStart = -1;
  const lines = timing.lines.map((line, li) => {
    if (!line.syllables.length || !Number.isFinite(line.start) || !Number.isFinite(line.end) || line.start < previousStart || line.start < 0 || line.end <= line.start || line.end > duration + .1) throw new Error(`Invalid line ${li + 1}.`);
    previousStart = line.start;
    const syllables = line.syllables.map((sy, si) => {
      if (!sy.s || !Number.isFinite(sy.t) || !Number.isFinite(sy.d) || sy.t < line.start - .002 || sy.d <= 0 || sy.t + sy.d > line.end + .002 || (si > 0 && sy.t < line.syllables[si - 1].t)) throw new Error(`Invalid syllable in line ${li + 1}.`);
      return { id: `line-${li}-syllable-${si}`, text: sy.s, startSeconds: sy.t, endSeconds: sy.t + sy.d, noteIds: [] };
    });
    const tokens = line.text.trim().split(/\s+/);
    const canGroup = normalizedText(tokens.join("")) === normalizedText(syllables.map(sy => sy.text).join(""));
    const words: LyricWord[] = [];
    if (canGroup) {
      let cursor = 0;
      for (const token of tokens) {
        const selected: typeof syllables = [];
        let text = "";
        while (cursor < syllables.length && normalizedText(text).length < normalizedText(token).length) { selected.push(syllables[cursor]); text += syllables[cursor++].text; }
        if (normalizedText(text) !== normalizedText(token)) { words.length = 0; break; }
        if (selected.length) words.push({ id: `line-${li}-word-${words.length}`, text: token, startSeconds: selected[0].startSeconds, endSeconds: selected.at(-1)!.endSeconds, syllables: selected });
      }
    }
    if (!words.length) {
      warnings.push(`Line ${li + 1}: rendered syllables differ from preview text; preserved as one timed phrase.`);
      words.push({ id: `line-${li}-word-0`, text: syllables.map(sy => sy.text).join(""), startSeconds: line.start, endSeconds: line.end, syllables });
    }
    return { id: `line-${li}`, text: line.text, startSeconds: line.start, endSeconds: line.end, words, origin: "performance" as const };
  });
  const words = lines.flatMap(line => line.words);
  const chords = timing.chords.map((chord, i) => {
    if (!chord.name || !Number.isFinite(chord.t) || chord.t < 0 || chord.t > duration || (i > 0 && chord.t < timing.chords[i - 1].t)) throw new Error("Invalid chord timeline.");
    return { id: `chord-${i}`, symbol: chord.name, startSeconds: chord.t, endSeconds: timing.chords[i + 1]?.t ?? duration, wordId: words.find(word => word.startSeconds <= chord.t && chord.t < word.endSeconds)?.id ?? null, source: "musicxml" as const };
  });
  return { warnings, manifest: {
    version: 1, songId: song.id, slug: song.slug, generatedAt: new Date().toISOString(), sourceAudioSha256: checksum,
    melodySource: "Rendered lead-sheet timing (no note import)", sourceConfidence: "review",
    audio: { originalUrl: "./original.mp3", instrumentalUrl: "./instrumental.mp3", vocalUrl: null },
    originalNotes: [], continuousNotes: [], alignment: { version: 1, authoritativeText: song.lyrics, source: "musicxml", confidence: "review", lines }, chords,
    diagnostics: { noteCount: 0, pitchMin: null, pitchMax: null, medianNoteDurationMs: 0, shortNoteRejectionCount: 0, octaveCorrectionCount: 0, longestSilenceMs: 0, pitchConfidence: 0, monophonyRatio: 1, status: "review" }, exports: {},
    guide: { instruments: [], renderedInstrument: null, audioUrl: null },
    provenance: { tool: "import-rendered-karaoke", analysis: timing.source, stemSeparation: true, lyricsSource: "song.lyrics", status: "review", notes: "Renderer timing preserved; estimated sheet chords and syllables require listening review. " + warnings.join(" ") },
    timeline: { canonicalDurationSeconds: duration, maxInternalSilenceMs: 0 },
  } };
}
