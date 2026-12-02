# ხუთი სიმღერის სანოტო მონახაზი

ხუთივე სიმღერის MusicXML, MuseScore და DRAFT PDF მზადაა ადგილობრივ საქაღალდეში. ეს მხოლოდ სამუშაო მონახაზებია: სამი სიმღერის MIDI-მელოდიას ტექსტის ყველა მარცვალი ვერ მიება. არც ერთ MIDI-ში ზომა არ იყო მითითებული; 4/4 დროებითია. ტექსტის ნოტებზე განაწილება აუდიოსთან გასწორებული არ არის. კომპოზიტორმა უნდა შეასწოროს მელოდია, ოქტავა, ზომა, მარცვლები და აკორდები. არაფერი ატვირთულა.

## Local delivery

Root: `D:/Prog/MusicToVideo/Library/_agent/sheets/`. Its Georgian README explains how to open the MSCZ files, correct them, remove the draft footer after review and export a separate `leadsheet_FINAL.pdf`.

| Song | Folder under root | Draft pages | Assigned / source syllables |
|---|---|---:|---:|
| სიყვარული იწყებოდა ასე (Love Began Like This) | `suno-4848401c` | 3 | 270 / 270 |
| ჩემგან შორს არი (Your Smile Is Far From Me) | `suno-2017ae41` | 5 | 550 / 552 |
| საფიცარი (My Sacred Oath) | `suno-304f1b29` | 5 | 512 / 512 |
| აქსიომა (Axiom) | `suno-af9a4bab` | 4 | 441 / 494 |
| მეხი დიდ ხეებს ეძებს (Lightning Seeks the Tallest Trees) | `youtube-pj-pbzkdlus` | 2 | 218 / 281 |

Each folder contains `leadsheet.musicxml`, `leadsheet.mscz`, `leadsheet_DRAFT.pdf`, `notes.md`, `review.json`, an explicit source manifest, source hashes and a full source-lyrics copy. Early generated layout iterations are preserved in dated backup folders. No final PDF exists.

## Scope and source limitations

The task remains **[~] blocked on source/music alignment**, rather than claiming five complete lyric-underlaid lead sheets. The three shortfalls are 2, 53 and 63 syllables. A corrected vocal melody or manual phrase/lyric alignment against the recording is needed to close those gaps. The overflow is retained in review.json; the exporter never invents attacks or silently discards remaining lyrics. This is separate from the normal composer review required before sale.

The database was opened with SQLite `mode=ro`. Only the matching song with explicit `(Vocals).mid` assets was selected, avoiding alternate archive/YouTube title matches. Four Suno generation IDs match their release sheets; the fifth has no generation ID but its release WAV path matches the selected archive folder. All 43 selected MIDI/lyric input hashes match the archive index. Titles/English translations come from the existing release JSONs, read-only. Permission text supplied in the task was read locally; no new legal conclusion is asserted here.

No MIDI has a time-signature event. Drafts explicitly retain a provisional 4/4 grid from MIDI tick zero, not a detected metre or a verified pickup. Median MIDI tempo and duration-weighted key estimates are printed; fluctuating tempo events are simplified. Key estimates can disagree with noisy MIDI metadata and require listening. Sixteenth-note quantisation resolves simultaneous attacks by velocity, clips overlap and records uncertain bar numbers; this can remove legitimate alternatives. Percussion-labelled tracks are excluded, including 61 events in the Oath vocal file. Low vocal pitches can be bleed or octave errors; no octave repair is claimed.

Georgian text is split mechanically at vowel nuclei, retaining begin/middle/end syllabic tags and order. Syllables are allocated by attack order with gaps for possible melismas, **not word-level acoustic evidence**. Every phrase needs correction. Accompaniment MIDI supplies duration-weighted triad/seventh estimates in two windows per bar; sparse windows remain blank. The entire MIDI form is expanded; repeats are not guessed.

## Exporter and validation

`pnpm export:leadsheet -- --input=<folder>` reads `leadsheet-input.json` with `title`, `titleEn`, `lyricist`, `melodyMidi`, `accompanimentMidis`, `lyricsFile`, and optional `[numerator, denominator]` `meter`. Paths can be absolute or relative to that folder. It writes review-only MusicXML and correction notes, then invokes the installed MuseScore 4 through `scripts/render-leadsheet.py`. Optional `--musescore=<exe>` and `--python=<exe>` select installed tools. Existing score/review output is refused to protect the composer's edits; use a new folder for a fresh draft. No Python package is needed by the exporter or renderer.

This source-manifest mode implements only the part practical for this five-song task. The separate karaoke `learning-melody-lyrics.mid`/`raw-chords.json`/timed-alignment adapter, `manifest.exports` integration and OSMD browser validation remain in their existing open task; none is marked complete here.

MuseScore CLI creates the editable MSCZ and PDF from the same score. Bilingual titles, credits, copyright and an every-page DRAFT footer are present. All 19 final PDF pages were rasterised with PyMuPDF and visually reviewed; an overlapping-title iteration was corrected. PDF text checks cover titles, both credits and every-page draft notices. XML parsing and per-bar duration sums pass, and each MSCZ contains the embedded score and draft style. Hash receipts and counts are in `docs/sheets/2026-12-02-drafts.json`; full local source-hash evidence stays beside the drafts. No musical correctness or audio-sync verification is claimed.

Typecheck, 463 tests (including seven new notation regressions) and production build pass. The tests cover polyphony/quantisation, invalid timing, Georgian syllabic tags, retained overflow, melisma allocation, chord inference and tied cross-bar MusicXML durations. Existing-output refusal was checked without changing the delivered artifacts.

The conversion follows the [MuseScore command-line export interface](https://musescore.org/fo/print/book/export/html/38301). PDF verification used an isolated PyMuPDF installation under ignored `tmp/`; the exporter adds no dependencies. No GPU use, production writes, protected public-asset edits, OneDrive access, upload or publication.


## მეორე პარტია: 37 სამუშაო მონახაზი (2026-12-02)

მზადაა 37 MusicXML + MSCZ + DRAFT PDF კომპლექტი, სულ 141 გვერდი. თერთმეტ სიმღერაში ყველა მარცვალს ნოტი ვერ მიება; დარჩენილი ტექსტი შენახულია `review.json`-ში. ეს დავალება მხოლოდ მონახაზების მომზადებაა და დასრულებულია; კომპოზიტორის ხელით შესწორება კვლავ აუცილებელია. არაფერი ატვირთულა.

Local root: `D:/Prog/MusicToVideo/Library/_agent/sheets/batch2/`. Open its Georgian `README.md` for all 37 folder names, page counts, assigned/total syllables and problems; `_check.jpg` contains every first page. Each song has editable MusicXML/MSCZ, `leadsheet_DRAFT.pdf`, `notes.md`, `review.json`, preserved `lyrics-source.txt`, `source-hashes.json` and `export.log`. Counts and output SHA-256 receipts: `docs/sheets/2026-12-02-batch2.json`.

Used the existing exporter unchanged, sequential CPU-only exports. First pass completed 36 songs and logged one invalid manifest path: the question mark in რა მოგდის, ქალავ? was extracted as Windows-safe U+F03F. Preserved the original manifest and first-pass batch log; resolved the manifest to the uniquely matching actual stem filenames. Resume skipped all 36 existing MSCZ files and completed the last song. Final: 37/37, zero unresolved rendering errors. Logs: `batch-log-first-pass.json` and `batch-log.json` under the local root. No source MIDI was renamed or moved.

Preserved original lyric bytes before removing bracketed section tags and parenthesized performance directions (choir/bass/second/third voice); sung Georgian interjections in Blue Umbrella remain. Both applicable folders, ნასროლი_ტყვია and ჰეი, now credit Lyrics: Zura Alexandria as instructed; original manifests retained. There is no separate წამი folder among the 37 supplied manifests. Keep the supplied title ჰეი, but confirm its lyric selection against the recording (its text discusses წამი). Also confirm the supplied title mapping სვანური_მოტივებიდან -> თაფლის თვალი (Honey Eye). No release JSON was edited.

The unnamed `D:/ComposerArchive/00_INBOX/MIDI/MIDI.zip` (Vocals + Backing Vocals only) remains unmatched and was skipped. All original ZIPs stay in place. No database was opened or changed.

### Review evidence and limitations

All 141 pages were rasterized and visually screened in 12 overview sheets under ignored `tmp/batch2-review/`. Titles, Georgian glyphs, credits and footer layout are present; dense ledger lines, noisy octave changes and lyric placement require musical correction. Every PDF page passes DRAFT/copyright text checks; each first page passes both titles and exact lyricist/composer checks. MusicXML bar-duration totals and embedded MSCZ DRAFT style pass. All selected source MIDI and preserved lyric hashes are unchanged after export (292 files). Accompaniment manifests exclude Drums, Percussion, FX and Backing Vocals.

Every supplied melody lacks a metre event: 4/4 is provisional. Lyrics are allocated in ordinal attack order, not acoustically aligned. Quantisation, pitch/octave, syllable breaks, melismas, repetitions and estimated chords must be corrected by listening. Eleven lyric shortfalls are listed below; no notes were invented to fill them. These limitations are expected for this explicitly requested hand-corrected DRAFT batch and are not final-score claims.

| Folder | Unassigned syllables |
|---|---:|
| `აღარ_მოხვიდე` | 24 |
| `გაწყვეტილი_ლარი` | 6 |
| `გხვდები` | 54 |
| `ეგ_ყორნისფერი` | 74 |
| `მეზვრის_ღიღინი` | 14 |
| `მიზეზიანი_ტრფობა` | 25 |
| `ნუღარ_აკვნესებ_მაგ_ფანდურს` | 15 |
| `რა_მოგდის_ქალავ` | 31 |
| `სარკეში` | 29 |
| `სვანური_მოტივებიდან` | 89 |
| `ჰეი` | 62 |

Typecheck, all 463 tests and production build pass. PowerShell's unsigned pnpm.ps1 was bypassed using pnpm.cmd; tests/build required permitted child-process execution outside the sandbox. No repository application code changed. Outputs remain local; no production writes, protected public assets, OneDrive checkout, GPU, upload or publication. Documentation commits use [skip ci] to avoid triggering Pages publication. The earlier five-song task remains unchanged and blocked as described above.
