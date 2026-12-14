# Film Builder implementation — 2026-12-14

Implemented and installed the local MusicToVideo extension. The task remains in
progress pending real GPU acceptance of the 480p two-scene × two-prompt pilot.
No render speed or visual continuity claim is made from mocked tests.

## Installed behavior

`scripts/musictovideo-film-builder/` contains the reproducible source, installer,
offline tests, local UI acceptance fixture and one-time pilot submission script.
The installer backs up the four touched Program files, preserves line endings,
registers the router before the server entry point and adds a full-width iframe
below the studio slide-video block. No Wan2GP source or settings are modified.

The Georgian panel provides numbered base/dynamic prompts, one shared or numbered
per-scene reference upload, 480/720/1080, 5–10 seconds and film name. It reuses
`generator.wan_queue.build_image_queue` and `build_wan_queue`; uploaded reference
images can serve directly as scene starting images. Images and base videos have
separate review stages and can be replaced. Continuations run scene-by-scene;
trim, order, regenerate, merge and FlashVSR ×2 controls are present. Merging
normalizes dimensions/frame rate and creates a silent film.

Jobs are atomic JSON checkpoints in `Library/_agent/film_builder/<id>`. Detached
workers survive a studio HTTP restart; an OS file lock prevents duplicate workers
and serializes Film Builder GPU work. Queues opt into existing `wan_cli` launch
serialization, GPU checks and rival-runtime monitoring. A busy gate is retried
every 30 seconds without stopping other work. Failed attempts retain diagnostics;
resume uses validated receipts. STOP cancels only this job's CLI process.

Installed Wan2GP maps the UI's Continue Last Video to `L`. Headless requests use
`V` with the exact preceding output's absolute path, empty
`keep_frames_video_source` (keep all), `image_mode=0`, Vace 14B FusioniX and
16 fps. Thus continuation does not depend on a shared gallery's last file.
Each prompt adds a 4n+1 frame request (81 frames at five seconds). Duration growth
is checked before accepting a continuation. Real preservation and visual quality
still require pilot review.

Base/predecessor copies are staged under Wan outputs in this job's namespace.
Completed continuation videos pass through private `basevideo<N>` directories;
the latest is required to be longest before a final copy is made. Cleanup targets
only exact recorded generated/staged media and the private archive files. Base
review assets, logs, settings, failed attempts and receipts remain for recovery.
Original media and unrelated outputs are preserved. Local film copies go to
`D:/Clip/Films/<film name>/<job id>/`, with distinct revision names; existing owner
films are never overwritten. Generated media is also retained for preview under
the job's `final/` directory.

## Verification

- 11 offline Python tests pass: interrupted continuation recovery, exact
  predecessor requests, no-growth rejection, unrelated-output preservation,
  regeneration, duplicate launch prevention, OS lock exclusion, shared reference
  upload, installer idempotence/registration and GPU-busy retries. Real ffmpeg
  tests verify trimming and both merge orders/durations, preserving earlier edits.
- Existing installed adapters import successfully. Real image/base queues were
  built without generation; the Vace base queue uses the existing start-reference
  convention (`image_refs`, frame position 1), 832×480 and 81 frames.
- Isolated signed-out headless Chrome fixture passed at 1440px and 390px: shared
  and per-scene input switching, uploaded image attachment to both scenes, real
  base-video upload, disabled premature merge, panel placement and iframe sizing.
  No uncaught JS errors or panel horizontal overflow. Screenshots inspected under
  `tmp/film-builder-preview/` (untracked). Existing studio navigation is unchanged.
- `pnpm.cmd typecheck`, 72 files / 477 site tests, production build (1,285 poetry
  pages), performance budgets and `git diff --check` pass. Vite initially hit
  sandbox `spawn EPERM`; authorized unsandboxed test/build runs passed.

## Pilot and next step

Pilot: **`9c7c3f5eb68d4bea860174ef66f68c5d`**.

Saved marker: `D:/Prog/MusicToVideo/Library/_agent/film_builder/pilot_2026-12-14.json`.
Job JSON, receipts, attempts and worker log are in the adjacent `<pilot id>/`.
The detached worker reached **`waiting_gpu`** with no error. Live NVIDIA sample
reported **100% utilization / 4520 MiB**. It will start automatically when the
existing GPU guard passes. Do not submit a second pilot. It generates two scene
images, two five-second bases, then four five-second continuation requests.
`steps[].seconds` records CLI render time separately from total elapsed GPU wait.

Next run: inspect that existing pilot, report each continuation's time and
duration, review source preservation/visual continuity and exercise actual
FlashVSR before marking the task complete. If the CLI rejects a setting, preserve
the attempt/log and fix the adapter before resuming. No real continuation or
FlashVSR render has been verified yet.

The installed studio code becomes available after MusicToVideo next starts;
do not restart an active generation just to expose the panel. Latest backup:
`D:/Prog/MusicToVideo/Program/_film_builder_backup_20261214_185034` (first backup
`_film_builder_backup_20261214_184833`). Nothing uploaded, deployed or published;
no production rows, protected public data/covers, OneDrive or other tasks touched.
