# Local Shorts batch

Install `make_shorts.py`, `MAKE_SHORTS.bat` and the existing
`scripts/distrokid-covers/fonts/NotoSerifGeorgian.ttf` together in
`D:\Prog\MusicToVideo\Program\tools`. Requires Python 3.11+, Pillow and FFmpeg on PATH.
No model, network call, upload, app setting, or GPU is used.

Double-click MAKE_SHORTS.bat between 22:00 and 07:00 local time. Outside that window
it records `waiting-night`; it finishes an active cut before stopping.
The default selects all finals, with the two November ballads first.
`python make_shorts.py --plan` inventories without rendering.
`--only rotsa_dzalian_mogenatrebi kheivantan_chaviare` selects the pilots.

Final selection prefers FHD, then mix, then plain; normalized clip IDs deduplicate
variants; canonical title/poet identities deduplicate different export IDs too.
Orphan exports can recover metadata from an export with identical audio packets.
Kids-plan table songs and slide/test files are excluded. Missing title
metadata produces a per-song error. Metadata comes from catalog audio IDs,
saved jobs/projects and the uploaded-video state. Output stays under
`Library/_agent/shorts/<clip_id>`; originals and existing unmanaged folders are
untouched. Managed partial folders resume after verifying existing outputs;
completed folders are skipped. A lock prevents simultaneous workers. After a
crash, verify the process is gone before removing `batch.lock`.

Each song gets four full-decode-verified 1080x1920/30 fps H.264/AAC files, a
two-frame-per-cut contact sheet, cut timings and a review README. Audio is from
the source video (with fades; the fourth variant intentionally slows to 88%).
The hook uses maximum 20-second RMS energy away from the edges, snapped to
saved timeline/scene transitions. Scene boundaries are a heuristic for phrases:
listen before release. No automatic publication or claim of lyric alignment.
The JSON index records review, skipped, waiting and error states atomically.
For a verified orphan match, `_agent/shorts/song_metadata.json` can contain
`{ "clip_id": { "title": "...", "poet": "...", "source_sha256": "..." } }`.
The full video hash must match before the label is used. Keep matching evidence
alongside that file; an approximate fingerprint alone is insufficient evidence.

Run selection safety regressions with
`python -m unittest discover -s scripts/shorts -v` from the repository root.
