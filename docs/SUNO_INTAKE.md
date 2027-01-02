# Offline Public Suno intake

`pnpm plan:suno-intake` prepares an offline intake proposal for Claude. It makes no network requests, downloads, database changes, queue/seen updates, or imports. This completes the offline fallback requested on the task board; authenticated discovery, media acquisition and draft import remain pending. Never treat a proposal as a successful intake receipt.

Run from the repository root in PowerShell (`pnpm.cmd` if the PowerShell shim is restricted):

```powershell
pnpm.cmd plan:suno-intake -- --snapshot=tmp/suno-public.json --known=tmp/suno-known.json --output=tmp/suno-proposal.json
```

The default portfolio input is `public/data/portfolio.json` (read only). Optional `--portfolio=FILE`, `--seen=FILE` and `--queue=FILE` accept copied local inputs. Output is optional: without it the CLI prints counts and writes nothing. `--output` creates a new file exclusively; it refuses an existing file, including any input. Unknown or repeated options fail. There is no live/apply/publish option. Output may contain supplied lyrics; keep it local under ignored `tmp/`, outside the public repository.

## Input contracts

Snapshot from the owner's authenticated Public-song listing, supplied by Claude or the owner:

```json
{
  "schema": "zura-suno-snapshot/v1",
  "owner": "vazinte2",
  "observedAt": "2027-01-02T00:00:00Z",
  "songs": [{
    "id": "00000000-0000-4000-8000-000000000001",
    "title": "Example title",
    "visibility": "public",
    "lyrics": "Supplied text",
    "style": "Supplied style tags",
    "duration": 120,
    "poet": "Known poet"
  }]
}
```

The UUID above is an exercise, not a real intake item. Visibility must be `public`, `private`, or `unknown`. Only explicitly Public rows qualify. A local file, ledger download flag, title, or WAV does not prove current Public visibility. Snapshot ownership/visibility are assertions supplied by its producer; this offline tool cannot authenticate them or assess their freshness. Include an actual observation timestamp with timezone and refresh before live intake. Lyrics/style/duration/poet are optional; the planner never invents missing values. No remote audio URL is consumed.

Provide the complete existing site catalog (including drafts/hidden songs) and DistroKid/Spotify inventory as a normalized copy:

```json
{
  "schema": "zura-suno-known/v1",
  "songs": [{
    "source": "site",
    "ref": "existing-slug",
    "slug": "existing-slug",
    "title": "Example title",
    "title_en": "Example English title",
    "suno_id": "00000000-0000-4000-8000-000000000001"
  }]
}
```

`source` is `site`, `distrokid`, or `spotify`; `ref` is a local identifying label. `suno_id` and/or canonical `suno_url` are optional, but must agree if both exist. Full generation IDs establish exact matches. `title`, `title_en`, and `slug` are optional hints. An empty known inventory is allowed for exercises; it is not sufficient evidence that the real catalog has no duplicates.

Existing state formats are `{ "schema": "zura-suno-seen/v1", "songs": [{ "suno_id": "<full UUID>", ... }] }` and `{ "schema": "zura-suno-queue/v1", "songs": [{ "suno_id": "<full UUID>", "status": "review", ... }] }`. Additional row fields are retained in the source, which is never rewritten. Legacy formats must be explicitly converted into copies; do not replace Claude's files just to adopt this schema. Duplicate IDs or malformed schemas stop the plan.

## Review and resume

- With no seen file, first-run Public songs missing an exact inventory match become `review` proposals. With an existing seen file, new discoveries become `new`; possible duplicates always stay `review`.
- Exact full-ID/URL inventory matches become `seenCandidates`, not actual writes to `suno_seen.json`.
- Existing queue/seen IDs become `unchanged`; queued status, draft slug and human decisions are never reset.
- Titles (normalized punctuation/spacing/case), portfolio video titles and eight-character slug suffixes are only review hints. Hidden songs and slug-less videos participate. Same-title generations in a snapshot also trigger review. No title-only match silently disappears into seen state.
- Private/unknown visibility rows are excluded without being marked seen. Missing lyrics remain a blocker.

`queueAdditions` carry `suno_id`, URL, title, supplied lyrics/style/duration/poet, date found, `review`/`new` status, candidate references and blockers. `audio` and `draft_slug` remain null. The output schema is `zura-suno-intake-plan/v1`, deliberately distinct from queue and seen state.

Next, Claude supplies a fresh authenticated listing plus complete catalog/release evidence, resolves possible alternate takes and existing owner holds, and acquires exact Public-version media. Use the existing importer in draft mode only when those inputs and receipts exist. Record a real draft slug and verified local media before marking an intake complete; never use this planner as an alternative uploader for the owner-held MP3 batch. No scheduling or live intake has been installed by this change.
