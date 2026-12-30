# Uploaded-clip song intake checkpoint, 2026-12-30

Status: **blocked; no uploads, database changes or publication**. Only this assigned task was worked on.

## Completed locally

- Read-only snapshot: 321 songs (all published), 308 existing assets in release `audio-v1`. No existing asset has the SHA-256 digest of an input MP3.
- Validated all 36 exact input MP3 paths and CSV byte counts: 202,096,309 bytes. SHA-256 values and canonical lyric paths/hashes are in `site-update-2026-12-30.json`.
- Prepared 26 local draft candidates with canonical `ka.txt` lyrics, unique proposed slugs, poet, English display title, YouTube ID and prospective release URL. Local file: `tmp/site-update-20261230/draft-records-not-uploaded.json` (ignored; not imported; URLs do not yet resolve). Ten entries are held for lyric review.
- Compared proposed slugs, YouTube IDs, release digests and known exact local generation IDs against the snapshot. No exact existing-generation match was found. Title matches alone are not treated as duplicates.
- Input `89hXUiemYyw` has the same title as published `source-209-f2ac81d4`, but its exact MP3 hash matches archive source 297, generation `4f9e1d06-a9d2-48f1-a4d6-9d93100a0d44`; the published generation is `f2ac81d4-60d4-4531-99e7-43a89db8413c`. The two files have different release/local hashes and sizes.
- `clipFor` now prefers the newest linked clip using exported publication dates when available, then the portfolio date; same-day ties preserve curated order. Views are only a fallback for undated linked clips. Title-only exports also prefer newest publication. No portfolio data was edited. Offline acceptance against the current catalog covers 122 linked slugs and changes 25 primary clips; `caress` selects the December 30 clip `gLENTc7EIaY`.

## Approval blocker

The release-upload command was rejected before execution by automatic approval review. It classified the upload as sensitive external egress and required an explicit owner yes in the conversation. The owner approval quoted in the task board and local input instructions was not accepted by that review. No alternate upload or database-publication path was attempted.

Exact rejection:

> This action was rejected due to unacceptable risk.
> Reason: This would upload private local MP3s to a GitHub release, a sensitive external egress; the trusted user instructions require an explicit owner ?yes? to publish, which is not present in the transcript.
> Do not bypass this rejection through a workaround or indirect execution. Continue with a safer alternative, or carry out checks to prove that the action is authorized or low risk before trying again. Complete unaffected work without asking for confirmation. Report anything that remains blocked, clarify why it was blocked by auto-review, inform the user of the risk and ask for approval.

Next: obtain the owner yes accepted by approval review before exposing these local audio files publicly. Then refresh the read-only catalog/release inventory, review canonical lyric completeness and exact-version attribution, upload with unique names and digest checks, insert only new drafts and publish only the newly created IDs under the approved scope. Never overwrite existing song rows/MP3s. The seven alternate recordings are planned as separate pages, preserving the canonical versions.

## Lyric holds

Seven source folders have only `text-to-review` files rather than canonical `lyrics/ka.txt`; inspected samples include incomplete stanza fragments and production directions. Three clip-output folders have no lyric file. Missing text was not reconstructed from published works or another recording.

| YouTube ID | Supplied title | Missing source |
|---|---|---|
| `R_mISCSwrMU` | ზამთარი | Review-only source fragment; canonical lyrics required |
| `Uuo0HosjhqQ` | ვარდი ატირდა | Review-only source fragment; canonical lyrics required |
| `SYTAlLZOCnE` | ახალ წლის მილოცვა | Review-only source fragment; canonical lyrics required |
| `tNE4geEwCec` | გული გავგზავნე ქვეყნადა | Review-only source fragment; canonical lyrics required |
| `TucdjJ702qE` | ზამთარი | Review-only source fragment; canonical lyrics required |
| `BM0Clt9XQmQ` | ღმერთო | Review-only source fragment; canonical lyrics required |
| `Azss0uXa39w` | ახალი წელი | Review-only source fragment; canonical lyrics required |
| `zvWeQ18j0So` | ახლა საღამო ხომ ცისფერია | No canonical lyric file in clip folder |
| `DJt4wzxTsFo` | თოვლი | No canonical lyric file in clip folder |
| `o2kiAMBg9N8` | ალერსი | No canonical lyric file in clip folder |

## Proposed mapping for Claude

**No new slug has been created in production.** These are reserved proposals, not instructions to update `videos[].slug` yet. Recheck after publication.

| YouTube ID | Proposed slug | Intake state | Existing alternate-version page |
|---|---|---|---|
| `ZOc-5YTZwdo` | `wind-asatiani` | ready | - |
| `K1kipxok8Xo` | `not-a-single-word` | ready | - |
| `QmFbndkMXXo` | `on-the-road-asatiani` | ready | - |
| `SNmWERoDd_A` | `from-afar-mgeladze` | ready | - |
| `rQyzNxdtbyU` | `sorrow-fell-like-a-shadow` | ready | - |
| `7_SrKV6jd1g` | `bouquet-of-camellias` | ready | - |
| `csRx0XJALio` | `sorrow-will-not-leave` | ready | - |
| `kH-f3vw2w3A` | `something-died-within-me` | ready | - |
| `wsXdgFHTHNY` | `die-and-i-will-love-you-again` | ready | - |
| `tv4tynCySJw` | `at-the-closed-door` | ready | - |
| `R_mISCSwrMU` | `winter-abashidze` | held | - |
| `Uuo0HosjhqQ` | `the-rose-wept` | held | - |
| `SYTAlLZOCnE` | `new-year-greeting` | held | - |
| `tNE4geEwCec` | `i-sent-my-heart` | held | - |
| `TucdjJ702qE` | `winter-kipiani` | held | - |
| `BM0Clt9XQmQ` | `god-iashvili` | held | - |
| `Azss0uXa39w` | `new-year-mghvimeli` | held | - |
| `WxsMlkxA7gk` | `song-eristavi-garden` | ready | song-eristavi |
| `x8QEIou5Ng4` | `drunken-eyes` | ready | - |
| `86BViwtDdUo` | `why-are-you-crying-mother-khevsur` | ready | why-are-you-crying-mother |
| `h4avOTQPUek` | `poppy-asatiani` | ready | - |
| `zvWeQ18j0So` | `the-evening-is-blue` | held | - |
| `OLFWP7AfnFU` | `wind-asatiani-hip-hop` | ready | - |
| `elc8QDhPFrY` | `ghazal-a-cappella` | ready | ghazal |
| `DJt4wzxTsFo` | `snow-graneli` | held | - |
| `gXQTErwhm10` | `in-spring-the-violet-blooms-female` | ready | in-spring-the-violet-blooms |
| `wcYc320N3Os` | `seen-in-a-dream` | ready | - |
| `JPSfThJfl8I` | `distant-one-jazz` | ready | distant-one |
| `89hXUiemYyw` | `two-bullets-clip` | ready | - |
| `dDNpcyh8k7o` | `from-an-unknown-poets-notebook` | ready | - |
| `VOW8-I-uAqg` | `cemetery-asatiani` | ready | - |
| `zi8qP_oeeuU` | `guitar-female` | ready | guitar |
| `5rMhwDy64nQ` | `seen-in-a-dream-version-2` | ready | - |
| `UaS8w9j__Us` | `do-not-make-me-say` | ready | - |
| `6qlfl5orNFA` | `svan-motifs` | ready | - |
| `o2kiAMBg9N8` | `caress-clip-version` | held | caress |

## Existing songs reported without MP3

All eleven listed slugs are present and published with empty `audio_url` in the read-only snapshot. Report only; no search/import/update performed for these songs.

`my-life`, `white-lily`, `eternity`, `upland-harvest`, `red-roses`, `old-album`, `honey-eyes`, `tell-me-something`, `the-wind-will-weep`, `impermanence`, `my-heart-misses-you`.

## Validation

Typecheck and all 504 tests pass, including three clip-selection regressions. The full build and performance budgets pass: 2,298 poetry pages and zero demo song pages (Supabase is not configured for the local build). This is not a production-page count. Secret scan passes. Vite test/build required normal subprocess permissions after sandbox `spawn EPERM`. Local draft checks validate unique/collision-free slugs, draft status, nonempty canonical lyrics and input hashes. No live media playback or content approval is claimed.

Protected portfolio/covers, production rows, local source media and OneDrive checkout were unchanged. Commits use `[skip ci]` to avoid deployment while publication approval is blocked.
