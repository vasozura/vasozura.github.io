# Five-song clip-plan session — 2026-12-28

Saved five text-only plans under `D:\Prog\MusicToVideo\Library\_agent\clip_prompts\`. Open `INDEX.md` there for Georgian briefs, selection decisions and continuation instructions.

| Folder | Published Suno ID | Clip prompts | Music sections | Duration |
|---|---|---:|---:|---:|
| `01_ქარი ბორჯომში` | `21593f15-59fc-4b2c-95e1-88f621d2506e` | 57 | 15 | 282.60 s |
| `02_ჩიტთა გუნდებით` | `5bb31f2e-c7be-40bb-b101-743c1c65d7fd` | 43 | 6 | 214.28 s |
| `03_За любовь, дуэль` | `3db55022-d849-4390-adc9-5db0384a5ef9` | 57 | 8 | 284.04 s |
| `04_რა გული დავაგე შენად სარებლად` | `737d6018-31a5-4f88-859d-9f1fcafbe81a` | 57 | 12 | 284.04 s |
| `05_Balle perdue` | `dffb03de-9a48-435e-b403-63fffd06d7ec` | 76 | 14 | 376.80 s |

Each package contains MusicToVideo prompt-step records (`prompts.json`), its montage loader's numeric JSON mapping (`montage-prompts.json`), a native `image_queue.zip`, CPU `analysis.json`, the complete source lyrics, source paths/hashes, a 12-beat storyboard, the native linter's findings and a Georgian README. Total: **290 clip prompts, 55 measured music sections**. Queues use the existing Z-Image template, 832×480, 8 steps, CFG 0; they were built as files and never submitted. Generate/review stills first, then use the montage prompts with their matching numbered images.

Selection uses the current Published-download ledger's `at` descending, preserving ledger insertion order for tied dates. The local `selection-audit.json` accounts for all 33 entries through Balle perdue. It checks the finished-job outputs, catalog, upload-center state and clip index. Newly finished **ალერსი** (`alersib_361_FHD.mp4`) and **ფორტეპიანო** (`forte_345_v2_FHD.mp4`) were skipped. Existing slides also count as completed videos; the interrupted upload of local `369_შუქურასავით ანათებს.mp4` was not retried. Short library assets for Borjomi, Besiki and Balle perdue remain available for reuse; they are not assembled full-song videos. Two ready/draft release sheets were checked: the Besiki poem maps to the selected Published ledger ID; the other is held below.

**Held source:** `c1234400` (მინდა იცოდე). Its Published MP3 exists, but a complete lyric source bound to that ID was not located. The release draft points to the explicitly rejected `d21e3fcd` recording, and the cached Suno lyric is truncated. Neither recording nor release sheet was changed. Claude/owner should supply or verify the complete Published-version lyrics. Continue future five-song sessions after `dffb03de`, excluding already indexed IDs and checking for newly completed videos first.

Validation: native montage loader round-trip equals all 290 prompts; native queue counts/settings match all five packages; contiguous slots cover every track through its exact measured duration; installed file hashes match staging; original audio/lyric hashes remain unchanged. The existing culture expander is used; modern/classic settings intentionally disable national-dress LoRAs. Native lint has zero errors. Warnings about missing automatic noun annotations, similar coverage within continuous story beats and one mostly-calm analysis are retained for review.

Limits: Published identity relies on Claude's local Published ledger, without a new browser sign-in. Saved style tags are truncated; missing continuations were not invented. Music section labels and BPM are automatic estimates, not verified musical form: for example, ჩიტთა გუნდებით is estimated at 152 BPM while its style tags say 92. Cuts use a five-second grid with crossfade zero, not these BPM estimates. The final clip has an explicit trim duration. `lyric` fields are approximate context, not measured vocal timing or lip sync; the owner should align visual motifs to the actual refrains during review.

No application code changed, so pnpm checks were not rerun. Authoring helpers and CPU analysis intermediates remain in ignored `tmp/clip-plans-20261228/`; only this report and hash evidence are committed. CPU analysis required normal dependency-cache permissions. No GPU inference, audio/image/video generation, queue submission, upload, production writes, protected portfolio/covers edits or OneDrive access occurred.

Machine-readable evidence: [clip-prompts-2026-12-28.json](clip-prompts-2026-12-28.json).
