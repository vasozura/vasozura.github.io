# Karaoke batch checkpoint ? 2026-12-30

Local inventory only. No render or package refresh was launched. No upload or publication.

The existing render_all.log ends in FileNotFoundError for sheets/suno-2017ae41/lyrics.txt. All five owner-review draft sheet folders lack this renderer-required file (listed below). Their metadata points to archive lyricsFile paths, but make_karaoke.py reads the local lyrics.txt. The task permits launcher fixes for PATH problems only; repairing sheet inputs or changing renderer behavior needs a follow-up scope. Do not repeatedly relaunch the failing batch.

Existing MP4 counts (presence only, not fresh decode/timing certification): out = 37 vocal + 37 minus; out_v2 = 55 vocal + 55 minus.

The current local package index contains 22 ready entries and 20 held entries. Its generatedAt field is stale (2026-12-12), although source-008 has a December 29 repair record. These are existing index statuses, not newly prepared or validated packages. Winter remains held. Preserve the repaired source-008 owner-editor timing; the historical PREPARE_SITE launcher uses an older catalog and must not blindly replace it.

## Missing render inputs

- suno-2017ae41/lyrics.txt
- suno-304f1b29/lyrics.txt
- suno-4848401c/lyrics.txt
- suno-af9a4bab/lyrics.txt
- youtube-pj-pbzkdlus/lyrics.txt

## Existing ready index entries

| Folder | Slug |
|---|---|
| ამოდის_მთვარე | the-moon-is-rising |
| აღარ_მოხვიდე | source-060-2d461922 |
| გაწყვეტილი_ლარი | source-085-1f0dee8e |
| გული_დაიქანცა | source-108-f475e2e2 |
| გხვდები | source-046-72614a3e |
| ეგ_ყორნისფერი | source-008-ad1b2509 |
| თეთრი_ქვები | source-077-03be0987 |
| ლეკის_ქალი | the-dagestani-girl |
| ლურჯი_ქოლგა | source-076-f1d5af21 |
| მაისი-თვრამეტი | source-079-af5b6af8 |
| მალე_მალე | come-on-hurry |
| მეზვრის_ღიღინი | source-009-a774e2e6 |
| მთვარის_წვიმა | source-089-5c6c146f |
| მიზეზიანი_ტრფობა | capricious-love |
| ნანინა_და_ოროველა | nanina-and-orovela |
| ნასროლი_ტყვია | source-175-aaef531f |
| ნუღარ_აკვნესებ_მაგ_ფანდურს | dont-make-that-panduri-moan |
| პირველი-თოვლი | first-snow |
| რა_მოგდის_ქალავ | source-001-7f3b1beb |
| რხევით_ნაზო | source-081-6d1c9abb |
| სვანური_მოტივებიდან | taflis-tvali |
| სიგიჟემდის_მიყვარდი_მაშინ | source-035-d734d07e |

Next for Claude: authorize/source the five local renderer lyric inputs with exact-version verification; resolve the remaining index holds listed in the adjacent inventory. Review package refresh against current published identities and preserve owner-edited timings before resuming. No production changes are required to investigate these local inputs.

Evidence: adjacent JSON retains all 42 index entries and SHA-256 of the unmodified index and failing log. No code changed; pnpm checks were not run.
