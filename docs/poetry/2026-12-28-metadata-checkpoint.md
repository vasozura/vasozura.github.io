# Poetry metadata and importer checkpoint — 2026-12-28

Local candidates against the same 204 current DOCX inputs: **15 poets / 1,183 poems → 57 poets / 2,240 poems**. This is an importer comparison, not a published-site count. Nothing was published or copied to `public/data/poetry`; that local corpus remains 16 poets / 1,268 poems. The task board's older 1,285-poem baseline describes a different source snapshot.

Added Claude's 35 verified metadata records, Sapo Mgeladze-Gigineishvili (1894–1936), and Berdia Beriashvili's explicitly recorded `permission: "owner 2026-12-12"`. Added sourced records for four previously unresolved poets. Names, dates, short biographies and source URLs live in `scripts/poetry/poets-meta.json`. Sapo contributes 27 poems; Berdia contributes 63. The permission bypass applies only to Berdia's recorded approval and does not clear translator rights or conflicting dates.

Additional references checked during this run:

- [Sapo: National Parliamentary Library](https://dspace.nplg.gov.ge/handle/1234/205209), 1894–1936.
- [Berdia: Tbilisi State University](https://tsu.ge/en/library/lib-authors/42190), birth 1938; death year left unknown. Permission comes from the owner's recorded instruction, not the biography.
- [Solomon Razmadze: NPLG](https://dspace.nplg.gov.ge/handle/1234/1472), 1797–1860.
- [Silovan Khundadze: NPLG](https://dspace.nplg.gov.ge/handle/1234/899), 1860–1928.
- [Domenti Tomashvili: University of Georgia](https://dlab.ug.edu.ge/authors/detail/5846), 1876–1952.
- [Giorgi Napetvaridze: University of Georgia](https://dlab.ug.edu.ge/authors/detail/8091), 1919–1942. This institutional source explicitly gives 23 May 1942; a Wikisource search result instead gives 1943. Metadata follows the institutional record.

The importer now resolves explicit Word style names to their numeric style IDs. This recovers Sapo's headings and Lado Asatiani's document without guessing boundaries from font size. Explicit source-key aliases consolidate Dominika Eristavi's two files and match Sandro Tsirekidze's Georgian filename.

Reviewed all editorial-heading holds arising in the eligible set. Fourteen source-credit/collection-wrapper sections are excluded using exact filename, title and full-text SHA-256; the source files are retained. The Chavchavadze wrapper contains a numbered collection, not a single poem. Its unsplit text remains in the DOCX; no claim is made that every textual variant in the wrapper was separately imported. Titsian Tabidze's `ლექსი სურათებით` is actual verse: an exact-hash review retains its 14 verse lines and excludes the appended assessment/biography. The review manifest records each decision without copying poem text.

The initial candidate scan also found labelled assessments appended to verse. A standalone `შეფასება` marker whose first following nonempty line contains BPM/genre/song-assessment language now moves that tail into `sourceNotes`. Ordinary uses of the word remain unchanged; translator credits in moved tails still trigger the rights check. Verse hashes/slugs and duplicate detection use the cleaned verse. This reduced the intermediate 2,273 candidates to 2,240 by consolidating duplicates with different assessment tails. The final set retains 647 labelled assessment tails as notes. Another 53 bodies contain an assessment marker without a matching first line: those were preserved for manual source review, because some continue with verse. These are candidates, not a release-ready corpus.

Verification: 11 Python importer regressions and all 491 project tests pass; `pnpm typecheck` and `pnpm build` pass, including performance budgets. The build used the unchanged public poetry corpus and the demo-song fallback because Supabase build variables were absent. Repeating the local import is byte-identical; all source DOCX hashes remain unchanged. Python fixture creation and pnpm's dependency-store access required running outside the restricted sandbox; the frozen lockfile was preserved.

Staging: `tmp/poetry-20261228/after/`; detailed hold list: `tmp/poetry-20261228/after-review.md`. Candidate hashes and counts: [audit](2026-12-28-audit.json). Decisions: [editorial review](2026-12-28-editorial-review.json).

The task remains **[~]**. There are 1,014 held items in 147 source files, including unresolved dates/identities, document boundaries and translation attribution. The [remaining hold inventory](needs-permission.md) distinguishes those reasons; it does not assert that all authors are living or need permission. For example, the Omar Khayyam and Shakespeare collections have no translator credits in extracted paragraphs, so their Georgian translations cannot be cleared by the old author's dates. Ioane Shavteli's authority record gives centuries rather than exact life years; no guessed year or new exemption was introduced. Remaining clearance needs source evidence or explicit owner permission, and publication remains a separate owner-approved action. No scheduled publishing job was invoked or changed.
