# Film Builder checkpoint — 2026-12-13

Status: blocked at the GPU prerequisite; Film Builder is not implemented yet.

Selected only the first open laptop Codex task. Read the owner's complete local
`Library/_agent/film_builder_spec_2026-12-13.md` and inspected the existing studio,
scene/montage routes, engine guard and Wan2GP CLI documentation read-only.

## Observed blocker

During this run, two NVIDIA samples both reported **100% GPU utilization** on the
RTX 5070 Ti Laptop GPU, with **6408 / 6440 MiB** in use. The compute-process list
identified **PID 15772**. An elevated read-only Windows process query confirmed
`python.exe wgp.py --multiple-images --advanced`. Checkpoint time:
**2026-12-13 16:25 +04:00**. This is an existing Wan2GP process, not a job started
by this run. No process was stopped, restarted or modified.

The required 480p, two-scene × two-dynamic-prompt pilot cannot run while this
runtime occupies the GPU. No pilot was submitted; there are **0 measured clips**
and no time-per-clip claim. Resume after the existing work ends and the normal
MusicToVideo GPU gate passes. Recheck live utilization and PIDs first; PID 15772
is evidence from this run, not a future process to terminate.

## Verified integration points for resumption

- `Program/main.py` serves `/studio` through `_html_page("ui.html")`.
  `ui.html` has `slideVideoBlock`; the new full-width block belongs below it.
- Existing `/scenes/{job_id}` and `/montage` routes provide scene preparation,
  prompt editing, preview and generation. Inspect their actual input contracts
  before adapting them; no replacement image/base-video pipeline was created.
- `Program/generator/wan_cli.py` already resolves the installed Wan2GP venv,
  launches queues and tracks progress. `Program/engine_selection.py` contains
  `wait_idle`, serialized launch and GPU monitoring helpers.
- Installed Wan2GP `docs/CLI.md` supports `wgp.py --process <settings.json>` or
  a saved queue ZIP, `--dry-run`, and `--output-dir`. No browser clicking is needed.
- `defaults/vace_14B_fusionix.json` exists: model architecture `vace_14B`,
  default 832×480, 81 frames, 10 steps. These are observed defaults, not a
  replacement for the owner's requested quality and duration.
- `settings/vace_14B_fusionix_settings.json` exists. A limited read found
  `image_prompt_type=""`, `video_prompt_type="I"`, sliding window 81/overlap 5.
  Thus the saved settings are **not already a verified continuation preset**.
  Do not overwrite them or assume they implement Continue Last Video.
- In installed `wgp.py`, explicit source continuation requires `V` in
  `image_prompt_type` plus `video_source`; absent `V`, source is cleared.
  Map the UI's exact Continue Last Video behavior and retained-frame semantics
  before finalizing chain settings. Validate that each output grows and preserves
  its predecessor; merely concatenating independent generations is insufficient.

## Remaining work

All implementation and acceptance work remains: Georgian full-width inputs and
reference uploads; reuse of image/base-video review; persistent scene/prompt
checkpoints and isolated output ownership; sequential continuation; verified final
scene copies and cleanup restricted to this job's created files; trim/reorder/
regenerate/merge and FlashVSR controls. Run the 2×2 480p pilot and record each
clip's generation time, resulting duration, model and output path. Then verify UI
and run the required repository typecheck, tests and build before committing code.

This run changed documentation only. No application files, local media, Wan2GP
settings, production rows, protected portfolio/covers, credentials or OneDrive
checkout were changed. Nothing uploaded or published. Site checks were not run
because no code changed.
