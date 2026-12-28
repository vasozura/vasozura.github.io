# Film Builder progress, previews and clip-boundary pause

Implemented in `scripts/musictovideo-film-builder/` and installed as the two
matching `film_builder.py` / `film_builder.html` files in
`D:\Prog\MusicToVideo\Program`. The installed version had newer queue controls
than Git; those changes were preserved as the implementation baseline.

- Full-width Georgian progress panel: stage, scene/count, step, completed/total
  operations, percent and an ETA from measured completed-operation times.
- Newest-first image, base, continuation and final previews. The gallery API
  returns 12 items by default (maximum 48), supports a scene filter and offset,
  and rejects unbounded requests. Unchanged previews/queue rows retain their DOM.
- Pause finishes the current clip, saves it, exits the worker and releases its
  locks. Resume launches the saved action and reuses validated receipts.
- Future dynamic prompts are editable. Completed prompts stay protected until
  regeneration is selected. Regenerating X.Y invalidates only that step and
  later continuations in that scene, preserving the prefix and other scenes.
- Continuation media and receipts are retained after finalization so playback
  and exact-predecessor regeneration remain possible. This uses more disk space.
  Legacy intermediates already removed by previous versions cannot be restored;
  missing legacy previews are omitted, and a missing retained predecessor blocks
  partial regeneration rather than guessing a replacement.

Verification: all 20 Python tests pass with mocked Wan2GP, including interruption,
pause/release/resume, future-prompt edits, partial regeneration and a 500-scene /
5,500-artifact gallery fixture. The existing real ffmpeg tests pass too.
`check_live_ui.cjs` passes desktop and 390px mobile acceptance with 500 scenes /
5,000 mocked previews, bounded rendering, pagination, filtering, pause/resume,
draft preservation and zero page errors. Media responses in that UI fixture are
mocked; actual GPU-rendered playback/quality was not tested.

Repository checks: `pnpm.cmd typecheck`, `pnpm.cmd test` (491 tests),
`pnpm.cmd build` (including static-page generation and performance budgets), and
`pnpm.cmd audit:secrets` pass. Subprocess checks needed normal sandbox-external
permissions. The build used its normal unconfigured demo-song fallback.

Original installed-file backup:
`D:\Prog\MusicToVideo\Program\_film_progress_backup_20261228_234832`.
The final Georgian-label update has a second backup/receipt at
`_film_progress_backup_20261228_234904`. Final SHA-256:

| File | SHA-256 |
| --- | --- |
| film_builder.py | bb8f1a25214d34c4396c540ad67da53fac9c1583d328b8e5cc7f2202ff58045b |
| film_builder.html | d4dcf8a9cc5463f09929993088957e810fefda33b9405a5927fe60c4c6119f64 |

`install_progress.py` installs only this reviewed pair, refuses unknown local
file revisions, backs up both files and verifies installed hashes. It does not
change `main.py`, `ui.html`, jobs, Wan2GP defaults or media. No Film Builder worker
was running during installation. No process was restarted; the new Python routes
load at the next normal MusicToVideo start. The existing localhost:8000 listener
returned 404 for Film Builder jobs, so it was not used for acceptance or restarted.

Nothing uploaded, published or deployed. No production database, protected
portfolio/covers or OneDrive changes. Commits use `[skip ci]` to avoid publishing.
