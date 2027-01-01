# DistroKid intake audit, 2027-01-02

Read-only catalog GET returned 321 songs, all published. Inspected 98 release JSON files; 97 have status submitted/draft. Of those, 75 have an exact normalised Georgian/English title match against the live catalog. These matches are duplicate warnings, not certification of the exact recording. The other 22 include 15 existing local import packages and seven title variants requiring manual reconciliation. Evidence: `distrokid-intake-2027-01-02.json`.

The unmatched package candidates overlap the owner-blocked MP3/song-page intake above this task. Do not route those songs through a different uploader to bypass that hold. The seven variants also need source/title reconciliation before creating a new row. The audit therefore imported **zero slugs** and changed no release JSON, existing package, catalog row, public media, protected portfolio or cover. No source audio was uploaded and no publication attempted.

Next for Claude: resolve each missing-title entry against source generation/lyrics and the held intake before authorizing its next step. Exact-title entries must also be checked for take identity if a separate recording is requested. The intake task remains in progress with these blockers; this run continued to the separate lead-sheet exporter task, as instructed.
