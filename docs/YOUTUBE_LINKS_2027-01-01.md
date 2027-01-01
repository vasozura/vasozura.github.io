# New YouTube clip links, 2027-01-01

The owner directly requested a check of all new YouTube clips and addition of their website links. This authorizes the portfolio edit and publication for this task despite the usual agent file ownership split.

Read both channels' complete upload playlists through the existing authorized YouTube client, then retained only videos whose current privacy status is public. Metadata only; no music, video, thumbnails or other media downloaded. Checked 252 public videos from Zura Alexandria and 192 from Zura Vasadze against the live website's 2026-12-30 portfolio and current main.

Added 65 missing full clips published from December 25 through January 1, newest first by their actual YouTube publication timestamps. Kept the existing featured video and every preexisting record. Shorts and older archive gaps are outside this update. Added the same 65 records to the exported clip lookup so the newest-clip selector receives accurate publication dates. No lyrics/karaoke records were promoted into the clip gallery.

Linked 45 additions to existing song destinations using the current curated portfolio, the prepared portfolio branch and the published-song lookup in `docs/song-slugs-2027-01-01.json`. The other 20 remain playable in the video gallery without an uncertain song link. In particular, the older portfolio maps regular "ორი სიტყვა" to `source-175-aaef531f`, while the published-song lookup identifies that row as "ნასროლი ტყვია"; the new regular Two Words clip does not repeat that inconsistent association. No new song row, draft slug or translated-title guess was introduced. Existing hidden songs retain their visibility status.

Validation: 507 existing tests pass, typecheck passes, secret scan passes. An additional temporary rendering check confirmed all 65 clip cards in Georgian and English, all clip lookup records, and all 45 existing song destinations. Metadata checks verified unique video IDs, preservation of every existing video and all non-video portfolio fields. The complete addition list and channel IDs are in `youtube-links-2027-01-01.json`.

The full production build and performance budgets pass. The local unconfigured build produced 2,298 poetry pages and zero demo song pages; the deployment workflow supplies the established production Supabase configuration for actual song pages.

Published in commit 3a11c71. GitHub Pages deployment 53160074697 succeeded. Live verification at 2027-01-01T15:41:49Z found all 65 new clips, 252 gallery videos total, and an exact match to the tested portfolio JSON.

