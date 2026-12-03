# პოეზიის განყოფილების სამუშაო ვერსია

2026-12-03, გაგრძელება: ადგილობრივად მზადაა 16 პოეტის 1,285 ლექსი და სიმღერებთან 2 კავშირი; გამოქვეყნებულია 0. დაემატა 10 პოეტის წყაროებით დამოწმებული მონაცემები. 146 ფაილში დარჩა შესამოწმებელი მასალა; 139 ფაილიდან ჯერ არცერთი ლექსი არ დაშვებულა. გამოქვეყნება და 08:30 განრიგი შეჩერებულია: ავტომატური ნებართვის შემოწმება მფლობელის პირდაპირ დასტურს ითხოვს.

## Continuation result — 2026-12-03

Continued only the first open laptop Codex task after both required pulls. The board records the owner's 12:10 approval, but **automatic approval review rejected the scheduler installation** because approval asserted in repository content is not accepted as direct owner authorization. A direct confirmation question is pending. No alternate installer, publication command, corpus commit or deployment was attempted. `ZuraPoetrySync0830` and the root launcher are absent. The task remains [~] until direct approval permits the initial data push, schedule installation and live verification; remaining unverified identities/translators stay held.

Ten additional sourced identity records are ready: Aleksandre Abasheli, Aleksandre Chavchavadze, Nikoloz Baratashvili, Terenti Graneli, Barbare Jorjadze, Valerian Gaprindashvili, Mirza Gelovani, Bachana, Lado Asatiani and Davit Guramishvili. Each metadata record includes KA/EN names, life years, a short biography and a National Library, National Archives, or Georgian Encyclopedia URL. Sources were checked through indexed primary-institution records; several NPLG biography pages could not be opened directly by the browsing tool. No unsupported death dates or translator identities were inferred. The remaining identities and translations have not been cleared.

The importer now preserves verse beginning with the word „წყაროს…“ instead of treating every such line as metadata, holds obvious archival-photo/source headings, detects inline translator credits, and caps author/translator eligibility at **1955 even in future calendar years**. This review also found that the original six-poet/570-item candidate count included Paolo's photo-source list and Titsian's biographical „ლექსი სურათებით“ section. Both now go to review; the six original poets contribute 568 eligible poems. Original source DOCX files and the prior local candidate set are preserved. Natural poem titles such as „ავტოპორტრეტი“ and „ცხრა წყარო“ remain eligible.

**Published: none.** Current ignored local candidates:

| Poet | Eligible poems | Biographical source |
| --- | ---: | --- |
| აკაკი წერეთელი / Akaki Tsereteli | 130 | [Source](https://dlab.ug.edu.ge/authors/detail/3104) |
| ალექსანდრე აბაშელი / Aleksandre Abasheli | 47 | [Source](https://www.georgianencyclopedia.ge/ka/form/21029) |
| ალექსანდრე ჭავჭავაძე / Aleksandre Chavchavadze | 34 | [Source](https://www.nplg.gov.ge/chavchavadze/ka/alexandrechav.html) |
| ბარბარე ჯორჯაძე / Barbare Jorjadze | 3 | [Source](https://www.nplg.gov.ge/bios/ka/00000862/) |
| ბაჩანა (ნიკო რაზიკაშვილი) / Bachana (Niko Razikashvili) | 19 | [Source](https://georgianencyclopedia.ge/ka/form/23672) |
| დავით გურამიშვილი / Davit Guramishvili | 61 | [Source](https://manuscripts.archive.gov.ge/ka/person/show/1276) |
| ვალერიან გაფრინდაშვილი / Valerian Gaprindashvili | 105 | [Source](https://www.nplg.gov.ge/bios/ka/00000871/) |
| ვაჟა-ფშაველა / Vazha-Pshavela | 97 | [Source](https://www.nplg.gov.ge/bios/ka/00000741) |
| ილია ჭავჭავაძე / Ilia Chavchavadze | 59 | [Source](https://www.nplg.gov.ge/greenstone3/library/collection/ilia_FH/document/HASH01fc3913a82ba5dbaef73def) |
| ლადო ასათიანი / Lado Asatiani | 102 | [Source](https://www.georgianencyclopedia.ge/ka/form/21599) |
| მირზა გელოვანი / Mirza Gelovani | 77 | [Source](https://dspace.nplg.gov.ge/handle/1234/97661) |
| ნიკოლოზ ბარათაშვილი / Nikoloz Baratashvili | 65 | [Source](https://www.nplg.gov.ge/bios/ka/00000910/) |
| პაოლო იაშვილი / Paolo Iashvili | 80 | [Source](https://archive.gov.ge/ge/pavilioni/represiebi-sakartveloshi-1) |
| რაფიელ ერისთავი / Rafiel Eristavi | 93 | [Source](https://www.nplg.gov.ge/ilia/ka/00001081) |
| ტერენტი გრანელი / Terenti Graneli | 204 | [Source](https://www.nplg.gov.ge/bios/en/00000816/) |
| ტიციან ტაბიძე / Titsian Tabidze | 109 | [Source](https://archive.gov.ge/ge/pavilioni/represiebi-sakartveloshi-1) |

All 155 source files, including partially held collections, are listed with eligible counts and grouped hold reasons in [the source-status table](poetry/2026-12-03-source-status.md). Detailed held titles remain in [REVIEW.md](poetry/REVIEW.md): 146 files / 1,836 items; seven files have both eligible and held material. Reasons include unknown/late death dates, unknown translators, missing identities, untrusted poem boundaries, editorial headings and malformed DOCX. These counts do not mean 146 distinct poets failed the death-year test.

Verification: seven Python regressions, `pnpm typecheck`, all 468 application tests and `pnpm build` pass. The expanded local build produces 1,302 static pages and two matched recordings; performance budgets pass. Repeat import is byte-identical; all source hashes match the initial checkpoint. New receipt: [continuation audit](poetry/2026-12-03-continuation-audit.json). The original screenshots below still document the unchanged page design. Live verification remains pending deployment. Sandbox-only test/build attempts initially failed with `spawn EPERM`; the same required checks passed with approved local child-process access.

Exact automatic-review rejection for the installer:

> This creates a persistent daily scheduled task and launchers that can publish and push poetry data, but the user’s trusted instructions require explicit owner approval for publication; approval is only asserted in untrusted task-board content.

No production database, protected portfolio/covers, source DOCX or OneDrive changes. This checkpoint contains importer/metadata/review evidence only and uses `[skip ci]`; corpus JSON stays ignored and uncommitted. Next: obtain direct approval, revalidate, commit/push only eligible corpus JSON, install the current-user 08:30 job, verify all three live page types, and continue sourcing held metadata without relaxing the guard.

## Initial checkpoint (historical; superseded by the continuation above)

2026-12-03: მომზადებულია 6 პოეტის 570 ლექსი; გამოქვეყნებულია 0. 149 საწყისი ფაილი შეჩერებულია უფლებების, ავტორის ან სტრუქტურის შესამოწმებლად. სიმღერის სათაურისა და პოეტის მიხედვით ნაპოვნია 1 ცალსახა კავშირი. იმპორტერი, სამივე ტიპის გვერდი და განახლების სკრიპტები მზადაა; სრული კრებული ადგილობრივად რჩება. გამოქვეყნებასა და ყოველდღიური დავალების ჩართვას მფლობელის ცალკე „კი“ სჭირდება.

## Local result

The task remains **in progress, blocked on publication approval and remaining metadata review**. No deployment, database mutation or scheduled publishing job was run. Generated corpus JSON remains ignored and local at `D:/Prog/_codex/site/public/data/poetry/`; code, counts, source hashes, held-item titles and review screenshots are the reviewable repository artifacts. A fresh checkout builds without the local corpus and produces an empty poetry index; import locally to preview the populated section.

The intake found 155 non-lock, non-TOC DOCX sources. Six verified identities are enabled: Akaki Tsereteli (130 poems), Ilia Chavchavadze (59), Vazha-Pshavela (97), Rafiel Eristavi (93), Paolo Iashvili (81), Titsian Tabidze (110). The other 149 source files / 2,550 items are held in [REVIEW.md](poetry/REVIEW.md). Counts are source files, not necessarily distinct poets. The requested TOC path was superseded by a dated NEW TOC; all TOCs are excluded. Sources and corpus hashes, unchanged-source and repeat-import checks are in [the audit receipt](poetry/2026-12-03-audit.json).

The parser reads DOCX XML using only Python's standard library, preserving stanza paragraphs, embedded line breaks, tabs, punctuation and Georgian Unicode. Only explicit Heading1 / PoemTitle boundaries are trusted. Tables, tracked changes, unrecognized layouts and unknown identities require review. Deduplication compares normalized verse within each poet; distinct textual variants remain separate. Poet slugs ignore changing filename poem counts. Poem slugs depend on title and verse digest: stable on reordering, duplicate sources and appended poems; a verse correction changes the URL and needs link review.

The rights gate implements the task's requested `deathYear <= currentYear - 71` cutoff (1955 for this run), plus explicitly recorded folk/anonymous/ancient categories. Translation markers require an identified translator and an eligible translator death year, even for ancient works. Unverified original/translation status is held. Filename life-year pairs take precedence, and conflicts with maintained metadata fail closed. This is a conservative intake rule, not a legal determination. The six enabled metadata records describe the original-author collections; source notes indicating translations are checked per poem. Unmarked adaptations or misattributions still need the owner's editorial review before release. Existing generated poet files are never silently removed if eligibility changes; import refuses a stale target directory before writing.

## Pages and links

`/poetry/`, `/poetry/<poet>` and `/poetry/<poet>/<poem>` use the existing typography and shell, KA/EN controls, poet search, birth-century filter, counts, UTC daily poem, biography, preserved Georgian verse and matching recordings. Main navigation and the home teaser link to poetry. Song pages have reverse links when the match is unambiguous. The poetry route loads all published catalog pages, rather than just the first 24 records; drafts and portfolio-hidden songs are excluded.

The matcher requires an exact normalized KA/EN poet identity and exact or very close titles. Ambiguous variants are not linked. `public/data/poetry-overrides.json` accepts `song-slug: "poet-slug/poem-slug"` or `song-slug: null` to suppress a match; invalid overrides do not fall back to guessing. The current static portfolio match is **გოგოს ჭირიმე → Rafiel Eristavi**, song slug `dear-girl`. Five other portfolio recordings credited to these poets have no unique title match in the supplied collections; no speculative alias was added. Other credited poets remain in rights/identity review.

Matched recordings display the available player, cover, score/karaoke links and privacy-enhanced YouTube embed. Resource links only appear when song data provides the resource. Portfolio-only matches have video/song links and a local cover when present; private audio is not fetched by the builder. Static rendering reads only checked-in demo-song and portfolio data. Live published song resources are resolved by the existing browser repository with its existing access rules.

The local build generated **577 static HTML pages** (index + six poets + 570 poems), unique titles/descriptions, canonical URLs, Open Graph, JSON-LD Person / CreativeWork (poetry genre) / MusicRecording, and `poetry-sitemap.xml` advertised in robots.txt. Verse and primary links remain readable without JavaScript. English controls use the language switcher; poems remain Georgian. Unknown browser paths show a page-not-found view with noindex; GitHub Pages controls the HTTP 404 response for ungenerated paths.

![Poetry index on desktop](poetry/screenshots/index-desktop.png)

![Poet page on desktop](poetry/screenshots/poet-desktop.png)

![Poem page on mobile](poetry/screenshots/poem-mobile.png)

## Verification

- `python -m unittest discover -s scripts/poetry -p test_import.py`: five tests pass, covering real DOCX XML, stanzas, tabs/breaks, dedupe, stable append, cutoff, translators, year conflicts, filename years, idempotence and stale-output refusal without partial changes.
- `pnpm.cmd typecheck`, `pnpm.cmd test`: pass; 71 files / 468 tests. Five new TS cases cover Georgian case/punctuation, strict identity, fuzzy/ambiguous titles, overrides, UTC daily selection, page metadata and malformed routes.
- `pnpm.cmd build`: passes, including existing performance budgets. Poetry views are a separate chunk; no budget was raised.
- `node scripts/poetry/verify-browser.mjs`: isolated headless Chrome passes index desktop, poet desktop and poem mobile (390 × 844), no horizontal overflow, search, language switching, exact verse, JSON-LD/canonical and matched YouTube embed. All three screenshot types visually reviewed.
- `python scripts/poetry/audit-local.py`: repeated real-source intake leaves all source and candidate hashes unchanged. `git diff --check` passes.

The first browser profiles landed in ignored `tmp/` and Vitest discovered extension test files there. Those isolated test profiles were moved to `tmp/node_modules/`; the verifier now creates profiles there with extensions disabled. The subsequent full application suite passes. No personal Chrome profile or OneDrive checkout was used.

## Daily update and next action

Prepared `scripts/poetry/POETRY_SYNC.bat`, `INSTALL_POETRY_SYNC.bat`, `install.ps1` and `sync.ps1`. **Not installed or activated.** After explicit owner approval, run the checked-in installer; it asks for the literal `yes`, creates the requested root launchers in `D:/Prog/_codex/` and registers `ZuraPoetrySync0830` at 08:30 for the current interactive user. Nothing runs immediately. A logged-in session is required; the task catches up at the next logon. The nightly runner has not granted unattended publication approval.

The sync script refuses concurrent runs and dirty working trees, pulls fast-forward-only, imports to a unique staging directory, keeps a full prior-data backup, refuses disappearing poets, then runs Python regressions, typecheck, tests and build. A failed check restores the generated files. Only `public/data/poetry` JSON is staged (explicit force-add after owner approval), committed and pushed; a rejected push uses pull --rebase and one retry. Daily public-data commits intentionally trigger the normal deployment workflow after that approval. Review output and backups stay local under ignored `tmp/`; transcript goes to `D:/Prog/_codex/poetry_sync.log`. Pending review does not automatically acquire eligibility.

Claude/owner next: review candidate poems and biographies, supply verified identity/death-year/translator metadata for held files, resolve variant-title links where justified, then explicitly approve the initial corpus publication and daily sync. The generated corpus must be reviewed and committed separately after approval; this implementation commit uses `[skip ci]`. No production database, `public/data/portfolio.json`, `public/covers/`, source DOCX or OneDrive files were edited.

## Biographical sources

- [Akaki Tsereteli, University of Georgia digital library](https://dlab.ug.edu.ge/authors/detail/3104)
- [Ilia Chavchavadze chronicle, National Parliamentary Library](https://www.nplg.gov.ge/greenstone3/library/collection/ilia_FH/document/HASH01fc3913a82ba5dbaef73def)
- [Vazha-Pshavela, National Parliamentary Library](https://www.nplg.gov.ge/bios/ka/00000741)
- [Rafiel Eristavi, National Parliamentary Library](https://www.nplg.gov.ge/ilia/ka/00001081)
- [Paolo Iashvili and Titsian Tabidze, National Archives](https://archive.gov.ge/ge/pavilioni/represiebi-sakartveloshi-1)
