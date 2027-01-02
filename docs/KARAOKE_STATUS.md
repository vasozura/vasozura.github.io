# Local karaoke package status

Run from this clean clone with a local `site_packages/index.json` and a **new directory outside the package root**, whose parent already exists:

```powershell
pnpm.cmd status:karaoke -- D:\Prog\MusicToVideo\Library\_agent\karaoke\site_packages\index.json tmp\karaoke-status-2027-01-02
```

Open the generated `index.html` locally. Its Georgian/English labels, title/error search and karaoke-state filter work offline, including on a narrow screen with a horizontally scrollable table. `status.json` supplies the same rows for later tooling. Existing output directories are refused. Keep reports in ignored local storage: they contain private preparation metadata and are not site build inputs.

The input is the local package index written by `import-rendered-karaoke.ts`, with `generatedAt` and `report` rows containing folder/title, slug, status, package, reason and warnings. Relative package paths resolve against that index's directory; existing absolute local paths are supported only within that same root. Only rows marked `ready` are inspected; held/unknown rows remain visible with their recorded reason. Winter remains held even if its index says ready. The index can be stale: the dashboard shows its timestamp and covers **indexed packages only**, not all published songs or unindexed archive entries.

`files-present` karaoke means nonempty package-local original and instrumental files plus nonempty timed lyric lines with finite increasing per-line start/end values. It does not decode media, validate line/word alignment, prove take identity, certify vocal removal or grant approval. Score availability requires both nonempty MusicXML and PDF; its review value and melody source are copied from the manifest without inferring MIDI provenance. Missing and malformed resources are reported per row so other entries still appear. A score can be available while karaoke is incomplete and vice versa.

There are no network requests, credentials, database operations, inference, media rendering, uploader calls or package/index changes. Remote resources are reported as unverified rather than fetched. Package traversal and links escaping their root are rejected. Reports contain no playable embedded music and provide no publication action.

This implements the local status dashboard portion of the all-song karaoke task. Batch preparation, source/version reconciliation, listening review, video pilots, full-catalog coverage, browser acceptance and owner-approved delivery remain separate unfinished work.
