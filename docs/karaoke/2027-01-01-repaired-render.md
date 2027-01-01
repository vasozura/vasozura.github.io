# Four repaired karaoke songs — 2027-01-01

ადგილობრივი გადასახედად დასრულდა 4 სიმღერა / 8 ვიდეო. არაფერი ატვირთულა ან გამოქვეყნებულა.

Continued the existing karaoke render task after Claude repaired four lyric inputs on December 30. Ran the existing `render_karaoke_all.py --all --only <id>` sequentially in a hidden detached process, using the same Git Bash/Python runtime as RENDER_ALL.bat. The unfiltered launcher would also visit the held fifth song, so it was not run. Renderer and maker code/settings were unchanged. No `--force` or `--v2` was used; all four output folders were empty before the run.

| Folder / title | Vocal + minus | Duration each | Render time | Timed/source lines |
|---|---:|---:|---:|---:|
| `suno-2017ae41` — ჩემგან შორს არი | 2 | 316.84 s | 173.9 s | 65/65 |
| `suno-304f1b29` — საფიცარი | 2 | 311.32 s | 169.7 s | 85/85 |
| `suno-4848401c` — სიყვარული იწყებოდა ასე | 2 | 264.88 s | 73.9 s | 38/38 |
| `suno-af9a4bab` — აქსიომა | 2 | 382.80 s | 209.7 s | 56/65 |

Outputs: `D:/Prog/MusicToVideo/Library/_agent/karaoke/out/<folder>/karaoke_vocal.mp4` and `karaoke_minus.mp4`, with their timing JSON, sources.json and generated ASS files. The first final vocal appeared at 08:30:19 +04:00, 91 seconds after batch launch (within three minutes).

Verification: all eight MP4s fully decoded with FFmpeg `-xerror`, have 1920×1080 H.264 video / AAC audio and durations within 0.15 seconds of the source. Timing JSON is nonempty and each line has a nonnegative interval. The four repaired lyrics match both their recorded SHA-256 and current archive files. The four cached stem directories match the sheet editor’s current source path/size/mtime fingerprint (independently checked after rendering). Full hashes, input provenance, durations and timing sources are in the adjacent JSON.

Inspected an active-lyric frame from each vocal: readable Georgian text, chords and highlighting. This is a layout check, not singing-to-highlight or listening approval. The renderer uses existing lead-sheet timing unless an owner edit is present. Existing renderer behavior was preserved.

Preservation: all 556 files under edits/ and site_packages/ are byte-identical, with no additions. No upload package was refreshed or marked ready. The held `youtube-pj-pbzkdlus` song was excluded, and Winter’s hold was preserved. No production database writes, credentials, uploads, deployment, protected portfolio/covers edits or OneDrive access.

Validation: pnpm typecheck, all 504 tests, build/performance budgets and secret scan passed. Local build had no configured Supabase connection: 2,298 poetry pages and 0 song pages; these are not live catalog counts. Tests/build and Git Bash needed normal subprocess permissions after sandbox restrictions. No application code was changed.

Next for Claude/owner: review the eight local videos, especially lyric timing and each background. `suno-4848401c` uses the existing plain background because none is assigned. IMPORTANT: Axioma (suno-af9a4bab) rendered only 56 of 65 source lyric lines through the existing lead-sheet aligner; nine lines have no displayed timing. Do not upload it as complete. Owner/editor correction is needed; renderer behavior was not changed under this render-only scope. Keep packages unchanged until review; source repair for the held fifth song is separate. No publication is authorized by this run.
