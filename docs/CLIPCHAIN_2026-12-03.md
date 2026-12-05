# ClipChain — Salon-ის საცდელი ფილმი

2026-12-06 — Salon-ის საცდელი ფილმის სამივე სცენა დასრულებულია. შეიქმნა 26 გადასასვლელი კლიპი. სამივე MP4 შემოწმებულია FFmpeg-ით თავიდან ბოლომდე. ვიდეოები და ქართული აღწერა ინახება D:/ClipChainWork/Salon/pilot საქაღალდეში.

## Progress

- Read `D:/ClipChainWork/Salon/pilot/progress.json` for normalized clip counts, individual junction scores, bridge or fallback outcomes, and completed scene durations.
- Read the latest `D:/ClipChainWork/_tools/step3-*.log` and matching `.err.log` for each launch. WanGP attempts keep their own stdout and stderr under `D:/ClipChainWork/Salon/bridges/`. The detached launcher uses a hidden window and a new log pair for each launch.
- The current-user Startup shortcut runs `D:/ClipChainWork/_tools/step3.bat` at logon. The runner holds a lock to prevent duplicate workers during processing. The shortcut was still present at verification.

## Method and verification

- Scores use the existing read-only DINOv2 boundary cache, validated against source file sizes and timestamps, and luminance SSIM on 64×64 boundary frames aligned within two pixels. Provisional thresholds require cosine ≥0.93 and SSIM ≥0.72 for good, or cosine ≥0.78 and SSIM ≥0.38 for weak. Bad junctions split footage with a hard cut within each scene MP4.
- Weak junctions use first/last-frame WanGP `flf2v_720p`, 45 frames at the model's 16 fps, or a five-frame crossfade if the bridge attempt fails. Before each bridge, the GPU must report under 10% utilization and an empty process table for 60 seconds. Windows desktop applications already appeared in that table at preflight, so the worker may wait after CPU preparation. The completed pilot reports all 26 bridge clips ready.
- The CPU smoke test assembled three clips from scene 1. A second assembly using those clips exercised the crossfade and hard cut and decoded end to end with FFmpeg. The full run was confirmed alive and normalizing scene 1. The assembly outputs a silent 1280×720, 24 fps video per scene.

## Final verification

The terminal heartbeat landed in commit `572c9c9` at 03:50:44 Tbilisi on December 5. It reports 3/3 scenes, 26/26 bridges and no error. On December 6, FFprobe confirmed H.264 at 1280×720 and 24 fps, and FFmpeg decoded each complete video. Visual review remains with the owner.

| Scene | Good | Weak | Bad | Bridges | Duration |
|---|---:|---:|---:|---:|---:|
| scene_1.mp4 | 0 | 9 | 235 | 9 | 21:10.91 |
| scene_9.mp4 | 0 | 7 | 217 | 7 | 19:23.58 |
| scene_0.mp4 | 0 | 10 | 164 | 10 | 15:17.91 |
