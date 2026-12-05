# Rendered karaoke import, 2026-12-05

კარაოკეს რენდერი გაშვებულია. საიტის პაკეტები მზადდება ადგილობრივად; ატვირთვა არ შესრულებულა. მფლობელმა ჯერ უნდა მოუსმინოს, შეამოწმოს ტექსტი და შემდეგ თავად გაუშვას `ATVIRTVA_KARAOKE.bat`.

Code commit: `26aa023` ([skip ci]). Only the first open laptop Codex task was taken.

Started the requested detached batch. The first attempt stopped with `KeyError: HOME` in the existing renderer's cross-platform path helper. Backed up only RENDER_ALL.bat to RENDER_ALL.bat.bak_2026-12-05 and used this machine's Git Bash environment. Restarted at 14:27:00 laptop time; the new broken-string vocal MP4 finished at 14:27:37, inside the three-minute check. The current render_all.log has no Python traceback. make_karaoke.py and its look were not modified.

## Current snapshot

13 completed vocal videos and 11 completed minus videos at capture. The render process (cmd PID 24000) continues. 7 local site packages are technically ready for listening review. Counts will increase; the current source of truth is `D:/Prog/MusicToVideo/Library/_agent/karaoke/site_packages/index.json`.

| Song | Published slug | Timing text warnings |
|---|---|---:|
| ცისარტყელა | rainbow-sajaia | 0 |
| ამოდის მთვარე | the-moon-is-rising | 10 |
| აღარ მოხვიდე | source-060-2d461922 | 1 |
| გაწყვეტილი ლარი | source-085-1f0dee8e | 1 |
| გული დაიქანცა | source-108-f475e2e2 | 0 |
| ზამთარი | winter | 0 |
| ლეკის ქალი | the-dagestani-girl | 0 |

## Local workflow

- `D:/Prog/MusicToVideo/Library/_agent/karaoke/RENDER_ALL.bat`: detached video batch, original launcher backed up. Original rendering code unchanged.
- `.../site_packages/<slug>/<source-hash>-<timing-hash>/`: original-mix MP3 and instrumental MP3 (192 kbps, made from the existing WAVs), manifest, two exact timing JSON copies, source identity record and upload plan. No notes are required or imported.
- `.../PREPARE_SITE.bat`: refreshes packages from finished video pairs and the public catalog snapshot at `tmp/karaoke-render-import/catalog.json` in the clean clone.
- `.../ATVIRTVA_KARAOKE.bat`: owner-run uploader. Shows credential-free dry-run plans first, then requires the owner's literal `yes`. Only after that does the owner-run process reuse the existing DPAPI setup or its supplied environment. This run executed the script WITHOUT `-Publish` only: no encrypted key was read, decrypted, changed or printed.
- Temporary package refresher PID 35516 follows render PID 24000, refreshes every 60 seconds and exits after a final refresh when the render process ends. No scheduled task or startup entry. Logs: `tmp/karaoke-render-import/watcher.log` and `.err.log`.

The importer reads the public catalog with published identities/authoritative lyrics exported using the public website's anonymous access. It never calls a write API. Duplicate/hidden candidates are filtered using portfolio read-only. Missing or ambiguous identities/lyrics are held, never guessed. Stems must match the editor's exact audio path/size/nanosecond-mtime fingerprint; the renderer's duration-based choice must agree with that identity. Both video and audio durations are checked with ffprobe. A completed package is retained on refresh; new packages are staged separately and renamed only on completion.

Line, syllable and chord times come directly from karaoke_vocal.timing.json and must equal karaoke_minus.timing.json. Word boundaries are recovered only where the preview text exactly matches the concatenated syllables. Mismatches retain every rendered syllable and its timestamp as one timed phrase, with a review warning; no times or sung text are invented. Chords retain MusicXML times and anchor to the word sounding there (unanchored during rests). Their estimates and all timing remain review grade. Canonical published lyrics stay separate and byte-preserved after the existing newline/trim convention. These packages do not claim acoustic or human verification. The renderer itself can omit unmatched lyric lines; importing does not fix that alignment.

The site uses packaged original audio when present and the archive player otherwise. KA/EN With vocals / Without vocals controls use the existing transport switching. Nothing has been uploaded or enabled on the live site.

## Held at capture / for Claude

- გული_გავგზავნე_ქვეყნადა: Published song match is ambiguous or absent: 
- გხვდები: Published song match is ambiguous or absent: youtube-fjxvowd39bc, source-046-72614a3e
- ეგ_ყორნისფერი: Published song has no authoritative lyrics.
- თეთრი_ქვები: Waiting for both completed MP4s and timing sidecars.
- რა_მოგდის_ქალავ: Waiting for both completed MP4s and timing sidecars.
- სიგიჟემდის_მიყვარდი_მაშინ: Published song match is ambiguous or absent: youtube-ubdtc4t1zsc, source-035-d734d07e

Task stays [~]: rendering continues; Claude/owner needs to identify the canonical recordings for ambiguous matches and supply missing authoritative published lyrics/song mappings. In particular the hit has both youtube-ubdtc4t1zsc and source-035-d734d07e as visible candidates. The importer deliberately holds it. No production rows or protected portfolio/covers were edited to resolve these cases. Newly rendered songs may add further held cases to the local index.

## Validation

pnpm typecheck, all 72 test files / 477 tests, pnpm build (1,285 poetry pages), performance budgets, both PowerShell parsers and git diff --check pass. Tests cover preserved timing, chord anchoring, rests, mismatched text warnings, invalid timelines and delivery of both audio tracks. Upload dry-run passed for the initial prepared set. Isolated headless Chrome using the real Rainbow media and player passed prepared-original selection, Georgian labels, vocal switching while paused and playing without position loss, 1280px/390px overflow checks and no uncaught errors. Both screenshots were visually reviewed and remain local at tmp/karaoke-render-import/preview-*.png. This is automated playback QA, not human listening approval.

Initial sandbox child-process commands returned spawn EPERM; approved local execution passed. Initial PowerShell-redirection commands reported a NativeCommandError for pnpm's stderr banner despite passed checks; cmd /c reruns returned exit 0. No service key access, production database writes, media uploads, publication, deployment, protected-data edits, OneDrive access or second task. Source commits use [skip ci].
