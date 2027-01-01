# Local chord-sheet PDF

`pnpm export:chords -- --input=tmp/chord-review --title="ქართული სათაური"`

Use a **copied** prepared karaoke package, never the owner's edited delivery folder.
The command reads `manifest.json` and its existing local `exports.chordedText` file.
It creates `exports/chord-sheet.pdf`, saves the original manifest exclusively as
`manifest.json.before-chord-sheet`, and registers `exports.chordSheetPdf`. Existing
PDFs and registered exports are refused. Rendering failure leaves the manifest alone.
No melody, chord recognition, GPU, network, credentials or publication is involved.

Python requires `reportlab` (`python -m pip install reportlab`). Windows defaults to
the installed Sylfaen TrueType font; `--font=<ttf>` and `--python=<exe>` override these.
The renderer checks every supplied character has a glyph. For standalone text:

```powershell
python scripts/chord-sheet.py --input=chorded-lyrics.txt --output=chords.pdf --title="ქართული სათაური"
```

The PDF uses A4, embedded Georgian text, chords directly above their anchored words,
word wrapping with chord/word pairs kept together, repeated title/page numbering,
and `Music: Zura Alexandria · zuraalexandria.com` on every page. The guitar key shows
all six strings, mute/open strings, absolute starting fret and fretted positions.
These are pitch-correct movable voicings, often barre shapes; finger numbers are
not prescribed. The accordion key names the root bass plus the Stradella M/m/7/dim
row. Major sevenths, minor sevenths, augmented and suspended chords explicitly say
there is no single standard chord button; they are never silently reduced to triads.

Supported symbols: A-G, optional #/b, and major (no suffix), m, 7, m7, maj7, dim7,
aug, sus2, sus4. Other spellings/extensions/slash inversions stop with an actionable
error. Chord rows must contain only chord symbols, followed immediately by lyrics;
each symbol must begin at its lyric word's character column. Blank lines separate
stanzas. Ambiguous/collided columns stop for manual spacing review. The source text
and harmony are never rewritten. Long unbreakable words also stop rather than clip.

Review every source anchor, diagram and credit, then use the existing separate
`publish:karaoke --dry-run` on the copied package. **The owner must explicitly approve
upload/publication.** Normal delivery now recognises `application/pdf`; the existing
song-page karaoke Exports panel offers the registered PDF as a free download once
the owner publishes that package. This change does not replace the song's score PDF.

## Verification (2027-01-01)

Five Python checks cover all 108 guitar voicings against independent chord pitch sets
and root basses, Georgian word anchors, unsupported/ambiguous inputs, Stradella
limitations, and an A4 multipage PDF with all 55 supplied lyric lines retained.
`python -m unittest discover -s scripts -p test_chord_sheet.py -v`
(the PDF inspection check also needs `pymupdf`). A delivery regression checks PDF MIME
and manifest retention. Local exercises under ignored `tmp/chord-pdf-review` are
rendering/packaging checks, not a reviewed or published song batch.
