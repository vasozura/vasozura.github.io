# ClipChain — Salon-ის საცდელი ფილმი

2026-12-04 — PC2-ზე გაშვებულია Salon-ის სამი უდიდესი სცენის დამუშავება. შერჩეულია სცენები 1 (245 კლიპი), 9 (225 კლიპი) და 0 (175 კლიპი). პროგრამა Windows-ში ხელახლა შესვლის შემდეგ მუშაობას გაგრძელების ჩანაწერიდან იწყებს. დასრულების დრო GPU-ის ხელმისაწვდომობაზეა დამოკიდებული.

## Progress

- Read `D:/ClipChainWork/Salon/pilot/progress.json` for normalized clip counts, individual junction scores, bridge or fallback outcomes, and completed scene durations.
- Read the latest `D:/ClipChainWork/_tools/step3-*.log` and matching `.err.log` for each launch. WanGP attempts keep their own stdout and stderr under `D:/ClipChainWork/Salon/bridges/`. The detached launcher uses a hidden window and a new log pair for each launch.
- The current-user Startup shortcut runs `D:/ClipChainWork/_tools/step3.bat` at logon. The runner holds a lock to prevent duplicate workers and removes its shortcut after completing the three MP4s and Georgian README.

## Method and verification

- Scores use the existing read-only DINOv2 boundary cache, validated against source file sizes and timestamps, and luminance SSIM on 64×64 boundary frames aligned within two pixels. Provisional thresholds require cosine ≥0.93 and SSIM ≥0.72 for good, or cosine ≥0.78 and SSIM ≥0.38 for weak. Bad junctions split footage with a hard cut within each scene MP4.
- Weak junctions use first/last-frame WanGP `flf2v_720p`, 45 frames at the model's 16 fps, or a five-frame crossfade if the bridge attempt fails. Before each bridge, the GPU must report under 10% utilization and an empty process table for 60 seconds. Windows desktop applications already appeared in that table at preflight, so the worker may wait after CPU preparation. Model generation has yet to be verified.
- The CPU smoke test assembled three clips from scene 1. A second assembly using those clips exercised the crossfade and hard cut and decoded end to end with FFmpeg. The full run was confirmed alive and normalizing scene 1. The assembly outputs a silent 1280×720, 24 fps video per scene.
