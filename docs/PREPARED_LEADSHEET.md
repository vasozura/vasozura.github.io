# Prepared karaoke lead sheets

`pnpm export:leadsheet` now also accepts a **copied local karaoke package** containing `manifest.json`, the registered `exports.lyricsMidi` (`learning-melody-lyrics.mid`), and `raw-chords.json` with a `chords` array. Existing `leadsheet-input.json` source-manifest mode is unchanged.

```powershell
pnpm export:leadsheet -- --input=tmp/karaoke/copied-song --title="ქართული სათაური" --title-en="English title" --lyricist="Poet"
```

When MIDI has no tempo or metre, supply reviewed `--bpm=90 --meter=4/4`. Missing values are refused rather than silently assuming a metre. Changing tempo/metre maps require a manually prepared score. An explicit `--suno-midi=inputs/vocals.mid` selects a supplied Suno vocal MIDI ahead of the extracted lyrics MIDI. Copy it into the review package and establish its recording identity and canonical clock first: matching titles alone are insufficient. Inputs must resolve inside that package.

The adapter retains supplied pitches, quantises attacks to sixteenths and maps the manifest's timed syllables only to attacks within their source intervals. It does not distribute missing lyrics across unrelated notes. Unassigned syllables remain in `review.json`. Polyphony, note duration, key estimate, pickup, lyric timing, metre and recording identity require composer review. Original melody timing is used, never the silence-compressed study timeline. No new notes are inferred.

Chord symbols come from `raw-chords.json`; there is no harmony recognition or substitution in this adapter. Supported labels: major/minor triads, 7, maj7, m7, dim, aug, sus2, sus4, dim7 and m7b5, with sharp/flat roots. Unsupported extensions/inversions stop for review. Explicit N.C./N/empty events omit harmony. The score extends through the melody's final note; review any later accompaniment separately.

Outputs under `exports/lead-sheet/`: `leadsheet.musicxml`, editable `leadsheet.mscz`, `leadsheet_DRAFT.pdf`, `review.json`, `notes.md`. The existing MuseScore 4 renderer keeps Georgian fonts, credits and a visible DRAFT footer. Optional `--musescore=<exe>` and `--python=<exe>` select installed tools. Existing output is refused. Rendering failure leaves the manifest unchanged and retains partial output for inspection; use another copied folder for a retry.

After successful rendering, the command backs up the manifest as `manifest.json.before-lead-sheet`, registers `exports.leadSheetMusicXml` and `exports.leadSheetPdf`, and sets `leadSheet.status` to `review`. The normal uploader omits both review exports and removes their links from the uploaded manifest. Composer correction and explicit approval must precede setting that status to `approved`; this command never approves, uploads or publishes. Export registration does not change a song's database score field or automatically mount its Notes viewer. The MusicXML can be opened through the existing OSMD score-loading workflow.

## Acceptance, 2027-01-02

Typecheck, 511 tests, production build/performance budgets and secret scan were run. A local eight-note C-major scale exercise retained all eight supplied Georgian syllables and two supplied chord symbols. Its one-page MuseScore PDF was rasterised and visually checked; MusicXML rendered both directly in OSMD and through the existing site score viewer (two SVGs, two measures, Georgian loaded status, no browser errors). A repeat invocation refused without changing the package manifest. Exercise files remain ignored under `tmp/lead-sheet-20270102/`; no song score was published.

**Requested hit pilot remains blocked.** The copied canonical `source-035-d734d07e` package has zero melody notes and no lyrics-MIDI export. Its manifest SHA-256 is `8821f0c6f5e8c10418b8a5f9da053a9ac8c29416489dd4baad99e971366e17ff`. The command refused it before writing output. The canonical archive recording is generation `d734d07e-9e42-4570-82c6-2ba8a182901e`, duration 327.792 seconds. The available same-title vocal MIDI is indexed under `youtube-tzjihucwzya`, a separate 303-second record with no generation ID. It was not substituted or rendered. Claude/owner must supply the canonical take's vocal MIDI (or a reviewed extracted melody), matched timed syllables and chords before this task can be marked complete.
