# Five karaoke timing rerenders — 2026-12-26

ახალი დროებით გადარენდერებულია 348, 349, 351, 352, 353 სიმღერების ვოკალი და მინუსი. ძველი ვიდეოები შენახულია `karaoke/old_v2/`-ში. არაფერი ატვირთულა ან გამოქვეყნებულა. 351/353-ის წყაროს შენიშვნების შემოწმების მტკიცებულება ქვემოთაა.

Output root: `D:/Prog/MusicToVideo/Library/_agent/karaoke/out_v2/`. Each folder contains `karaoke_vocal.mp4` and `karaoke_minus.mp4` plus the matching timing JSON files.

| Song | Folder | Revised lyric lines | Result |
|---|---|---:|---|
| 348 | `სულს_მწუხარება_დაეცა_ჩრდილად` | 29 | OK: vocal + minus |
| 349 | `მოკვდი_და_ისევ_შემიყვარდები` | 33 | OK: vocal + minus |
| 351 | `კამელიის_თაიგული` | 20 | OK: vocal + minus; source notes removed |
| 352 | `დაკეტილ_კართან` | 27 | OK: vocal + minus |
| 353 | `აღარ_შორდება_ჩემს_გულს_ნაღველი` | 24 | OK: vocal + minus; source notes removed |

Used the existing `make_karaoke.py`, Claude's `karaoke/edits/<folder>.json`, and exact audio paths from the verified 2026-12-21 source receipts. The supplied `RENDER_TIMING_FIX_2026-12-25.bat` was deliberately bypassed: its unchanged `render_karaoke_all.py` selects instrumental stems by duration only, which previously selected an unrelated song for 348. Its correct cache remains `36168ca30c36057e4214a38bff844ccdcede355d1c06f7b8a30525c03f397d85`. No renderer, launcher or timing draft was edited. The execution log is the requested `Library/_agent/new10/render_timing_fix_20261225.out` (entries labelled “Exact-source rerender”).

Both versions were rendered into new staging directories, fully decoded with FFmpeg, and checked for H.264 1920×1080 video, original duration within 0.21 seconds, and exact revised lyric sequence before replacing their predecessors. Previous MP4s and timing files were moved into timestamped `karaoke/old_v2/<folder>_20261226_034401/` directories. Source receipts and thumbnails were left unchanged. Staging retains the generated ASS subtitles.

For 351 and 353, every generated timing line and ASS event in both versions was checked for the unwanted source-note text and DOCX filename; none remains. The contact sheet samples each video's final 40 seconds at end−39, −25, −10 and −1 seconds. This combines a check of all subtitle content with visual checks of the encoded outputs; it is not a frame-by-frame visual review.

- [Tail contact sheet](karaoke-timing-fix-2026-12-26-tails.jpg)
- [Per-file hashes, original hashes, durations, source paths and backup locations](karaoke-timing-fix-2026-12-26.json)

The drafts remain automatic timing proposals. This run verifies rendering and source-note removal, not singing-to-highlight accuracy. Claude's flagged inferred timing regions still need listening review: 349 at 66–113 and 228–284 seconds; 352 at 79–108 and 162–214 seconds.

Repository changes are documentation/evidence only; `pnpm typecheck`, `pnpm test` and `pnpm build` were not rerun. No production database changes, protected catalog/cover edits, OneDrive checkout access, uploads or publication.
