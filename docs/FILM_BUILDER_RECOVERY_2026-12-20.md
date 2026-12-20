# Film Builder checkpoint - 2026-12-20

Only the first open laptop Codex task was taken. This is a partial implementation; the task remains in progress.

## Implemented and installed

- Atomic JSON replacement retries Windows errors 5, 32 and 33 up to six times, with 50-250 ms backoff. Exhaustion preserves the previous JSON and cleans only this call's temporary file.
- Job/list reads detect an abandoned worker using its released OS lock after a 30-second launch grace period. They report an error without attempting another disk write. A live worker waiting on the GPU/global worker lock is not marked dead.
- New projects have an explicit generate-images-first/direct-reference-video choice. Existing projects can change it before bases exist. Direct mode ignores but preserves existing scene images; generated mode requires a reviewed image. Mode changes after base generation are rejected until regeneration resets dependent work.
- The repository copy incorporates the live Program files inspected this run, preserving their face-reference handling, folder imports, reference previews, arbitrary scene numbering, and base-plus-dynamic prompts. The previous repository-only Krea path was already replaced in the live installation before this session.

Installed only film_builder.py and film_builder.html. Backup: `D:/Prog/MusicToVideo/Program/_film_builder_recovery_backup_20261220_044701`. Hashes and project snapshot verification: `docs/film-builder-recovery-2026-12-20.json`. No service/process was restarted. The running server must reload at idle to activate backend changes; existing workers keep their loaded code.

## Remaining blocker and work

The installed Z-Image Turbo, TwinFlow and Union 2.1 weights were found. Installed `models/z_image/infos.py` describes Union as pose/depth/edge/raw structure control and optional inpainting; `z_image_control2_1.json` describes structure control, not portrait identity conditioning. A portrait must not simply be passed as an unsupported identity input and claimed to preserve faces.

Recommended identity route: a trained Z-Image character LoRA per selected character, followed by a single multi-scene image queue using Z-Image Turbo at 8 steps / CFG 0. No job-specific character LoRA mapping/training set was found for project 500; its `faces` list is empty and portraits are stored as scene references. Identity asset preparation/training and validation remain necessary. No new models were installed or trained. Face-image routing remains the existing Vace implementation, explicitly **not** completion of the requested Z-Image replacement. Single-load batch execution is also outstanding; it must be implemented and measured with the identity route.

The GPU sample was 100% / 5768 MiB. No inference was launched and no seconds-per-image result is claimed. Resume with a supported character identity asset, implement the Z-Image batch path, then run a small non-overwriting acceptance batch before using the 500-scene job. Do not start another task merely because inference is busy.

## Verification

- 17 offline Python tests pass, including bounded save failure/recovery, old-file preservation, active/dead worker detection, locked mode changes, and exact direct/generated queue routing.
- Isolated Chrome UI fixture passes at 1440 and 390 px: mode changes, reference/start-image separation, base upload, placement and overflow; screenshots inspected. No signed-in browser used. A temporary HTML escaping regression was caught and corrected by syntax/UI checks before installation.
- Project `7f28aaf851244d80b87cb5e457465892`: 500 scenes, 50 existing images, zero bases. Tested generate/direct/generate switches on a temporary snapshot; scenes/prompts/image pointers are unchanged. Live job JSON hash remained identical. No live project edit or media overwrite.
- `pnpm.cmd typecheck`, 72 test files / 477 tests, and build (1,285 poetry pages plus performance budgets) pass. Initial sandbox test/build spawn EPERM was resolved by authorized execution outside the sandbox.

No production database writes, protected portfolio/covers changes, OneDrive access, uploads or publication. Commits use `[skip ci]`.
