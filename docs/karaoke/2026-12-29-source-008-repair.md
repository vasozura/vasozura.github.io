# Karaoke package repair — 2026-12-29

Prepared `source-008-ad1b2509` again and changed only its local index entry from held to ready. No upload, database write or publication was performed. Ready means technically prepared; owner listening review and upload approval are still required.

The authoritative snapshot was fetched read-only from the site's public Supabase song endpoint, using the public publishable key from the deployed app. No server credential was read. The exact Georgian row text is retained in `alignment.authoritativeText`, with the same CRLF normalization and trimming used by the publisher. The old package instead used the lead-sheet text.

The owner's editor JSON is newer than the rendered sidecars: all 60 line starts agree, but many line ends were extended in the editor. The repair uses the editor file, preserves every line boundary and syllable time, and maps each performance line to all exact normalized matches in the authoritative text. All authoritative lyric lines are covered; blank lines and `---` separators have no timed event. Additional performance repeats remain intact. No text was invented, no timing interpolated and no audio re-encoded. This verifies preservation and text correspondence, rather than listening accuracy.

Installed package:

`D:\Prog\MusicToVideo\Library\_agent\karaoke\site_packages\source-008-ad1b2509\d91fe9d18e69-f1b709fe4f78-v2-editor-f4d2e7b8bdb9`

The package includes both unchanged MP3s, the editor timing bytes as both timing sidecars, a repaired manifest, upload plan, source receipt and `lyric-line-map.json`. The previous package, editor JSON and rendered timing sidecars are unchanged by hash. The complete previous index is saved as `site_packages/index.before-source-008-20261229.json`; every other index row is unchanged, including Winter's held status. File hashes and exact paths are in [the installation receipt](2026-12-29-source-008-repair.json). The ignored public snapshot and staging package are under `tmp/karaoke-repair-20261229/`.

The new `scripts/reprepare-rendered-karaoke.ts` provides this local-only repair workflow with explicit input package, editor timing, catalog snapshot and new output-directory arguments. It refuses wrong song identities, drafts, missing lyrics, unmatched editor lines, missing authoritative lines and replacement of an existing package. It does not change the general importer or its historical mapping file; use the repair workflow for this editor-based package rather than regenerating it from the old sidecars/lead-sheet override.

`upload-rendered-karaoke.ps1` now excludes packages whose dry-run fails, continues after individual upload failures, and reports failed slugs with a non-success result after the batch. Only validated packages reach the owner-confirmed upload stage. Cancellation, DPAPI cleanup and credential-environment restoration are preserved. The existing owner launcher already points to this repository script, so no launcher replacement is needed.

Validation: typecheck, all 501 tests, local build/performance budgets and secret scan pass. Five new tests cover clock/repeat preservation, identity/text rejection, mixed dry-run outcomes, continued uploads with credential restoration, and cancellation. Batch upload tests use a fake `pnpm.cmd` and fixture credentials; no live upload is executed. The repaired package's credential-free dry-run reports three objects, 13.44 MiB. The local unconfigured build uses demo data (zero static song pages), so it is not evidence of the production catalog size.

For Claude: ask the owner to listen and run the existing `ATVIRTVA_KARAOKE.bat` when ready. Actual publishing still rechecks the live song text; a later row edit can correctly require another repair. Do not report this run as a successful live publish.
