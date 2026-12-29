# ყველა ქართული სიმღერის კარაოკე — 2026-12-29

შემოწმდა 113 ქართული ორიგინალი. 25 ჩანაწერს არქივის საქაღალდე მითითებული არა აქვს; 80 ჩანაწერის საქაღალდეში აუდიოს კანდიდატი და lyrics/ka.txt მოიძებნა. ამ გაშვებით ახალი timing ფაილი არ შექმნილა. სამუშაო დაბლოკილია Pinokio-ს კავშირის გამო.

The task remains incomplete. Neither karaoke_all_songs.py nor KARAOKE_ALL_NIGHT.bat was implemented or installed in this run; no inference, timing generation, GPU work, video rendering or publication occurred.

Runtime discovery failed: `D:/pinokio/bin/npm/pterm.cmd search MusicToVideo --mode balanced --min-match 1 --limit 8` returned `AxiosError: connect ETIMEDOUT 192.168.1.19:42000`, both sandboxed and with normal owner-session permissions. Loopback control-plane lookup also returned `Unable to connect to the remote server`. This establishes a discovery/connectivity blocker, not whether MusicToVideo itself is running or its models are installed. No app was selected, launched or stopped; owner GPU queue/idle gate was not established.

Read-only inventory of the exact requested catalog: 113 `1_ka_original` rows; 88 recorded archive names; 85 existing archive directories; 80 with audio candidates; 85 with lyrics/ka.txt; 80 with both. These path observations do not verify exact Published-version identity, audio completeness or lyrics/audio agreement. Release-WAV fallback has not been verified. No title-only or duration-only substitution was made. Machine-readable paths and catalog SHA-256: `2026-12-29-all-songs-inventory.json`.

Inspected the existing contracts: `audio_editor._demucs_vocals(src, want, cache_dir)` uses htdemucs two-stem separation; `analyzer.transcriber.transcribe_audio` supports raw Georgian transcription; `whisper_timing.timing(lines, segs, vocals_wav)` returns line/word timing plus match statistics. Existing render_karaoke_all.py remains lead-sheet-driven and was unchanged. Existing owner editor timing, edits, stems and source files were not changed.

Resume after runtime connectivity is restored. Implement and fixture-test the resumable, audio-hash-cached runner, exact-ID source selection, immutable owner-edit protection, night/idle gate, raw Whisper output, optional chords and editor-compatible sources/timing. Start with the coverage report's DistroKid releases without karaoke, reconcile only against the selected 113 originals, skip Winter rock 21cc8902, and verify with one real source before a batch. No video rendering is requested. Skip repeated blocker-only runs until connectivity changes.

Documentation/inventory only; pnpm typecheck/test/build were not run because no code changed. No production database, portfolio/covers, OneDrive, upload or publication changes.

## 25 rows without a recorded archive folder

| Suno ID | Title |
|---|---|
| 0a28dcad-13bd-434e-a3b9-a6b35ac4e075 | ზამთარი - გრიგოლ აბაშიძე |
| 5eff3fc1-d30d-4a61-8f79-01040568de02 | ახალი წელი - შიო მღვიმელი |
| 06d61d21-a054-4e04-babf-de46ac9683fc | ზამთარი - შიო მღვიმელი |
| 7a3ae1f4-967b-4c94-8473-8e747c3a7d47 | ია - შიო მღვიმელი |
| d41192e1-37bf-4512-9e38-32c32468f61e | ფორტეპიანო - ნიკოლოზ ბარათაშვილი |
| 98d7d764-bf5d-4b1a-b240-812b4cd19433 | ალერსი - დავით მაჩაბელი |
| cfffaee4-8b3f-4d63-b112-e27bd7afb599 | გული გავგზავნე ქვეყნადა - ვაჟა-ფშაველა |
| a407aee5-db97-4e65-b47b-6ad8c8f5e044 | როცა ასეთი მშვიდია ღამე -  ბერდია ბერიაშვილი |
| 8aeefba2-bdfe-4fb4-90f6-4bd79778877d | ვარდი ატირდა - გრიგოლ აბაშიძე |
| 21cc8902-7699-41af-9f77-431fe23a4082 | ზამთარი - ივანე ყიფიანი |
| 571bf076-0838-40c1-8709-62b45ee06e97 | ახლა საღამო ხომ ცისფერია — ტერენტი გრანელი |
| 8410d794-7a92-4ed6-95ae-57bf939efb9f | ვალერიან გაფრინდაშვილი — მიზეზიანი ტრფობა |
| cf403e2e-055f-4d3a-b1a3-b1f1eb5b658d | მეზვრის ღიღინი - იროდიონ ევდოშვილი |
| a9e005ea-3f95-4319-a4c8-1402d49602ae | მალე, მალე - გიორგი ქუჩიშვილი |
| f682a50c-d4ab-4ede-87e9-ccbe02e7257c | ქარი ბორჯომში -  ბერდია ბერიაშვილი -რემიქსი |
| 6c6f0751-9bac-4ea3-82c6-17a3ac534702 | ტიციან ტაბიძე — „სენტიმენტალური მოგზაურობა“ |
| e42a164b-c37b-432c-966e-ccd08b387943 | თოვლი - ტერენტი გრანელი |
| a574c0ec-dd53-4e90-9f80-972d1af3ea2a | ვალერიან გაფრინდაშვილი - მარტოობის დედოფალი |
| f4a725aa-5041-42f4-8472-d87e16569caf | ახალ წლის მილოცვა - იოსებ დავითაშვილი |
| a91795db-5320-4620-a1cc-6b64eb13bb71 | ღმერთო - პაოლო იაშვილი |
| 185fd67c-ea14-48cd-a06c-b7626c700705 | ლეკის ქალი  - რაფიელ ერისთავი |
| 730443da-5e1f-47b2-95f5-42c1743510a5 | ნუღარ აკვნესებ მაგ ფანდურს - რაფიელ ერისთავი |
| 4a2aece9-f2ef-41c1-89ee-353918c99837 | ამოდის მთვარე, პირ-მომცინარე |
| 00ac369b-0d77-42b6-951d-628b908699e3 | სასაფლაო - ლადო ასათიანი |
| c1234400-eb30-4452-ba2c-3b1bf1b34e36 | მინდა იცოდე — რომ აღარა ვარ, |

## Recorded archive directories not present

- `f59d2437-d9cf-40ce-9d51-80de18a46d71`: 49 - სხვისი გული - ბერდია ბერიაშვილი - გული | 49 - სხვისი გული -ბერდია ბერიაშვილი - გული
- `0d116a84-60f9-40a8-9e92-3fb7ec695076`: 57 - მეხი დიდ ხეებს ეძებს - ბერდია ბერიაშვილი | 57 - მეხი დიდ ხეებს ეძებს- ბერდია ბერიაშვილი
- `77e62e25-d1aa-4b31-9557-ecc7bc5d8625`: 59 - ხეივანთან ჩავიარე - ბერდია ბერიაშვილი | 59 - ხეივანთან ჩავიარე -- ბერდია ბერიაშვილი
