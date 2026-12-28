# Two karaoke songs — 2026-12-28

Output root: `D:/Prog/MusicToVideo/Library/_agent/karaoke/out_v2/`.

| Song folder | Vocal | Minus | Timing review |
|---|---|---|---|
| `მიყვარდი` | `karaoke_vocal.mp4` — newly rendered | `karaoke_minus.mp4` — newly rendered | Supplied timing has substantial warning signs; review before cutting Shorts. |
| `როცა_ძალიან_მოგენატრები` | `karaoke_vocal.mp4` — existing December 26 render, verified | `karaoke_minus.mp4` — existing December 26 render, verified | Existing automatic alignment includes three guessed lines; review the ending. |

## Sources and rendering

Both source recordings were matched to their exact Suno IDs in the catalog's `ინფო.txt`: `eacd09d6-73ac-4c06-a120-a034f533e17c` and `1829ca46-999c-4702-ba35-6a8b26567886`. No duration-only stem matching was used.

`მიყვარდი` had no instrumental stem. Separated its exact catalog MP3 with the installed `D:/Prog/_venv/Scripts/python.exe`, Demucs `htdemucs`, CPU, four threads, seven-second segments. The resulting `vocals.wav` and `no_vocals.wav` are retained in `karaoke/stems_auto/miyvardi_codex_20261228/`. Its source receipt now records these paths and the input audio hash; the previous receipt is preserved as `sources.json.bak_codex_20261228`.

Neither target has a lead sheet accepted by `render_karaoke_all.py`. Used the existing `make_karaoke.py` timing conversion and ASS renderer directly, with the supplied `karaoke_vocal.timing.json`, rather than generating or fabricating a lead sheet. Settings match that batch's dark-background output: 1920×1080, 25 fps, libx264 veryfast, CRF 18, animation tuning, AAC 192 kbit/s. Both versions use identical supplied lyric timing; the minus timing is also saved as `karaoke_minus.timing.json`. No background was recorded for this song, so the renderer's standard dark background was used.

The other song already had both videos, matching instrumental/vocal stems, a background clip, and revised timing from December 26. Those files were preserved. Their video hashes before and after this run are identical.

## Verification and limits

All four MP4s pass full FFmpeg decoding and have H.264 1920×1080 video plus AAC audio. Durations match their exact source recordings within 0.25 seconds: about 377.6 seconds for `მიყვარდი`, 187.47 seconds for `როცა_ძალიან_მოგენატრები`. Original vocal audio and both supplied timing files are unchanged by SHA-256.

Automated timing checks compare the supplied line intervals with the local vocal stems and inspect syllable durations. These are warning indicators, not a listening certification:

- `მიყვარდი`: 88 timing lines. Source alignment matched only 134 of 212 words. Lines 35–37 span 159.070–208.138 seconds, each lasting over 15 seconds. There are 81 syllables under 100 ms and eight over three seconds. Review 2:39–3:28 and the rapid ending around 6:05–6:10. Vocal activity outside line windows, including a 0.6-second lead and 1.2-second tail allowance, totals 4.46 seconds. Line starts remain ordered and the final line ends before the recording ends. Supplied timing was retained for owner/editor review.
- `როცა_ძალიან_მოგენატრები`: 20 timing lines. Existing alignment reports three guessed lines, 87% text matching and 94% vocal coverage, with about 5.8 seconds of uncovered vocal activity. This run's independent activity/window check measures 6.34 seconds outside the supplied line windows. Review the ending from 2:04 through 3:03, especially the inferred/repeated lines. No line exceeds 15 seconds; 12 syllables are under 100 ms.

Sampled encoded frames at 10/170/200/360 seconds for the new vocal video and 25/75/140/180 seconds for the existing vocal video were inspected for Georgian rendering and clipping. This run does not claim that the highlighted syllable was verified by listening. Claude/owner should choose and listen to the intended Shorts excerpts before release.

Exact paths, sizes, hashes, durations, source hashes and timing checks: [verification evidence](karaoke-two-2026-12-28.json). Temporary rendering scripts and staging files remain in ignored `tmp/karaoke-two-20261228/` and `tmp/karaoke_two_*_20261228.py` for local review; they are not application changes.

No application or renderer code changed, so `pnpm typecheck`, `pnpm test` and `pnpm build` were not rerun for this media/documentation task. Nothing was uploaded or published. No production database, portfolio, covers, or OneDrive checkout changes were made.
