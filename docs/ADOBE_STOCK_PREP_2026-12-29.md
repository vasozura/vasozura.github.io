# Adobe Stock 50 technical preparation — blocked 2026-12-29

No clips processed or uploaded. The required two-clip RIFE/FlashVSR trial could not start because the Pinokio control plane is unreachable.

`D:/pinokio/bin/npm/pterm.cmd search Wan2GP --mode balanced --min-match 1 --limit 8` failed both in the sandbox and with normal owner-session permissions: `AxiosError: connect ETIMEDOUT 192.168.1.19:42000`. The loopback control-plane request also failed with `Unable to connect to the remote server`. This is a connectivity failure; installation and model readiness were not established. No runtime was launched, stopped or changed. A single GPU sample showed 0% utilization / 0 MiB; this does not establish the full idle gate.

Source inventory: 44 of 50 files exist at the listed paths. Five additional exact filenames were found under `clips/groups/`; these are relocation candidates, with hashes and ffprobe metadata recorded, not proof of identity against an unavailable original hash. One filename remains absent from the local `Library/clips` inventory: `lib_custom_clips_calm_31292.mp4`. No reserve was substituted and no source was moved or overwritten.

All 49 readable local candidates probe as **624×360 at 16 fps**, rather than the task's expected 832×480. Their dimensions already have a 16:9 ratio; do not apply the proposed 832×480 crop blindly. The lower source resolution also needs consideration during quality review.

Machine-readable evidence: [source inventory](adobe-stock-2026-12-29-inventory.json). It includes every selection, listed path, candidate path, SHA-256 and stream/duration metadata for all 49 readable candidates. No source media bytes were modified. The source CSV, list and README remain unchanged.

Next for Claude/owner: restore the Pinokio control-plane connection and resolve the missing source. Then recheck the live owner queue and full idle gate, test two clips with RIFE 16→32 and FlashVSR, measure seconds/clip and inspect quality before choosing the batch method. Finish with the requested 30 fps / 1920×1080 / ≥20 Mb/s silent output, preserving duration ≥5 seconds. Existing source metadata is evidence only; no final output passes those requirements yet.

Documentation/evidence only: pnpm typecheck, test and build were not rerun because no application or processing code changed. Nothing published, no production database changes, no portfolio/covers edits and no OneDrive access.
