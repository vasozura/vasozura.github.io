# Clip samples — local draft, 2027-01-02

სამუშაო ვერსია მზადაა ადგილობრივი განხილვისთვის: 100 უხმო H.264 პრევიუ (სიგანე 1280 px), JPG პოსტერები და ქართულ/ინგლისური `/clips/` გვერდი. არაფერი გამოქვეყნებულა. ოთხი დაკარგული წყარო ცალკე აღირიცხა. ჩამოტვირთვის გასახსნელად Claude-ის ლიცენზიის ტექსტი, ხოლო გამოქვეყნებისთვის მფლობელის თანხმობაა საჭირო.

## What is reviewable

`codex/clip-samples-draft` adds a separate Vite entry at `/clips/`. It shares the site's header, footer and styles, with tag/keyword search, clickable tags, responsive cards, native video controls and one playing preview at a time. Georgian and English interface copy is included; source titles/tags retain the CSV's English text. The page is noindex and has no added navigation/sitemap link. It does not load the song database. `pnpm build` builds this entry separately with `vite.clips.config.ts`, preserving the original application's lazy chunk graph and existing performance budgets.

`src/clips/catalog.json` contains the selected metadata only. `licence` is deliberately `null`; download links remain closed until Claude supplies approved `{version, ka, en}` terms. Once supplied, the sample action downloads the silent preview through a blob, including across a CORS-enabled media origin. This is a free preview sample, not a promise of the original master or a paid subscription.

`VITE_CLIP_MEDIA_BASE` selects an HTTPS media directory (or `/clip-samples` for local review). An unset value renders pending previews without broken media requests. `VITE_CLIP_SIGNUP_ENABLED` defaults to false. No account, storage bucket, migration, function deployment, production write, signup or outgoing message was performed.

## Selected local media

Read-only input: `D:\Prog\MusicToVideo\Library\_agent\clip_market\out\ranked.csv`, with files relative to `D:\Prog\MusicToVideo\Library\clips`.

Selection follows ascending numeric rank, people `none`/`one`, excludes kids mode and populated `duplicate_of`, then deduplicates by source SHA-256. Default behaviour fails on a missing eligible source. This run explicitly used `--skip-missing` to produce a review alternative: the first 100 **available** eligible unique clips, CSV ranks 1–138. Claude must accept this alternative or restore/re-rank the sources before launch.

Four eligible paths are missing: ranks 59 (`lib_custom_clips_calm_32114`), 69 (`lib_custom_clips_calm_32279`), 109 (`lib_custom_clips_calm_31292`) and 133 (`lib_custom_clips_calm_32436`). No source was renamed, substituted by title or edited.

Local output is `tmp/clip-samples/` in this clone: 100 `clip_<source-hash-prefix>/` folders, each with `preview.mp4`, `poster.jpg` and a hash/probe receipt, plus `catalog.json` and `exclusions.json`. The MP4/JPG set totals **105,579,121 bytes**. All 100 outputs fully decode and contain H.264/yuv420p at 1280 px width, preserving aspect ratio, with zero audio streams. These are metadata eligibility checks, not human clearance of every face, model artefact or visual duplicate.

```powershell
py -3 scripts/prepare-clip-samples.py --csv D:/Prog/MusicToVideo/Library/_agent/clip_market/out/ranked.csv --clips-root D:/Prog/MusicToVideo/Library/clips --output tmp/clip-samples --ffmpeg C:/ffmpeg/bin/ffmpeg.exe --ffprobe C:/ffmpeg/bin/ffprobe.exe --skip-missing
```

The CPU-only tool makes no network requests. Existing completed output resumes only when source, recipe and both output hashes match; changed or incomplete output requires review/a fresh output root. It never overwrites source media. Windows console output supports Georgian IDs. The final repeat completed without re-encoding any item.

For a local review, copy these folders into ignored `public/clip-samples/`, set `VITE_CLIP_MEDIA_BASE=/clip-samples` and run `pnpm dev`. Remove that **review copy** from `public/` before normal builds; media is not committed or intended for GitHub Pages. This run moves its review copies back under ignored `tmp/` before finishing. Keep `tmp/clip-samples/` as the resumable master review set.

## Interest form and storage proposal

The form requires an email and explicit opening-notification consent. It calls the `clip-interest` Edge Function only when the opt-in build flag and existing public Supabase configuration are present. It reports failure and allows retry; it never claims success offline.

The undeployed function lives at `supabase/functions/clip-interest/`. It enforces the configured origin, POST/JSON, a streamed 2 KiB body cap, valid email/language and consent. It stores normalized addresses through a service-only RPC; responses do not reveal whether an email already exists. It sends **no email**. A failed backend returns a generic transient error without logging addresses or SQL details.

`docs/drafts/clip-interest.sql` is outside automatic migrations and ends in `ROLLBACK`. It proposes a private pending-interest table, consent version/time, a private attempt table, RLS and revoked anonymous/authenticated table access. Only the service-role RPC may register interest. A transaction lock serializes hourly quotas (three per hashed network address, 100 total); the list is capped at 2,000. Network addresses are HMAC-hashed with a separate server secret, not stored raw. Origin checking is not bot authentication; the quotas bound this small pilot's intake.

Before any approved staging deployment: review the SQL, apply an explicitly approved committed variant, set `CLIP_INTEREST_ORIGIN`, the platform Supabase secrets and a strong `CLIP_INTEREST_HASH_SECRET` server-side, then deploy `clip-interest`. Keep secrets out of Vite. Verify real gateway header handling, RLS, duplicate/concurrent/quota behaviour, CORS preflight and error handling in staging. The SQL was syntax-parsed only; Deno and live PostgreSQL integration were not run here. Do not enable the form until this passes. Claude/owner should approve a retention policy (proposal: prune attempt hashes after 24 hours; remove unconfirmed interest after 60 days), a privacy contact and any future notification workflow. No cleanup schedule or email campaign was installed.

## R2 proposal and cost

Use a separate Standard R2 bucket and an HTTPS media domain after approval. Upload only the reviewed `preview.mp4` and `poster.jpg` objects under their content-based folder names. Keep receipts/source paths/credentials off the public origin. Configure correct MIME types, immutable cache headers and CORS GET/HEAD for the site origin. Test Range playback and cross-origin sample downloads. Preview media is publicly retrievable once hosted, irrespective of a disabled download button; approve rights/terms before upload.

Checked 2027-01-02 against [Cloudflare's pricing page](https://developers.cloudflare.com/r2/pricing/): new subscriptions pay $0.0185/GB-month, $4.50/million Class A and $0.36/million Class B operations; egress is free. Monthly Standard allowances are 10 GB-month, one million A and ten million B operations, shared with other usage. The 0.106 GB review set and 200 initial uploads fit those allowances in isolation. Video range requests can multiply reads. At 12 million reads/month with otherwise unused allowances, the two million excess reads cost $0.72. Domain/other services and taxes are outside this estimate. No account or charge was created.

## Validation and remaining review

Typecheck, repository tests, full build/performance budgets, Python selection/refusal tests, SQL syntax parsing and secret scan are recorded in the task result. Full FFmpeg decode/stream checks cover all 100 local previews; receipts verify repeatability. The unconfigured song build uses its existing demo fallback, so it is not evidence of production catalog size.

Browser inventory returned `The browser access host is unavailable`. Desktop/mobile rendering, actual playback/search/download clicks and real Edge Function/RLS behaviour remain unverified. Review at 320, 390, 768 and 1440 px in both languages; confirm keyboard search/tag focus, empty state, one playing video, back/language behaviour, licence-disabled downloads and signup disabled/error/success states before enabling this draft. Claude supplies the licence and reviews the four missing-source exclusions; the owner approves media upload, staging changes, merge and publication separately.
