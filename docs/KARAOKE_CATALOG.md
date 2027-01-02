# Prepared karaoke catalog checkpoint — 2027-01-02

The `/karaoke/` page lists published, visible songs with an attached karaoke manifest, playable audio URL and nonempty Georgian or English lyrics. It links to the existing song-page Vocal / Karaoke panel. Package attachment is not certification of its timing, instrumental track or availability: these are loaded and checked by the existing player when opened. No audio or manifest is fetched by the catalog itself.

The page has Georgian/English labels, title/poet search across both languages, a result count, empty and retry states, keyboard labels and a footer link. The browser loads all catalog pages, rather than only the home page's first 24 rows. A failed later page is an error, never a partial success or an empty catalog. Local demo data is used only when the remote client is unconfigured. Hidden slugs, drafts, unsafe URLs, missing resources and duplicate slugs are excluded. Winter stays excluded under the owner's existing hold; this does not clear its production manifest or complete its separate removal task. Removing that code hold requires the owner's approval.

The build writes a Georgian static page using the same published-song snapshot and visibility rules as the song pages. The catalog UI is a lazy chunk. Existing prepared karaoke assets below `/karaoke/<slug>/` keep their paths.

Validation: `pnpm typecheck`, all 527 tests (seven new), `pnpm build` including performance budgets, secret scan and `git diff --check`. Browser inventory reported `The browser access host is unavailable`; desktop/mobile layout, search interaction, live links and playback remain unverified. Local build is unconfigured and uses demo fallback, producing zero published song pages; its empty catalog is not a production count.

The parent task remains in progress. This checkpoint implements its catalog entry point, not the all-song batch, local status dashboard, MIDI/chord ingestion or requested video pilots. MusicToVideo discovery under the owner session failed with `AxiosError: connect ETIMEDOUT 192.168.1.19:42000`. Restore runtime access and exact Published-version inputs before batch/pilot acceptance. Do not rerun source matching by title as proof of recording identity. Sheet-music work remains a separate review stage.

Next for Claude/owner: review the code and arrange browser/runtime acceptance. Obtain the owner's explicit yes before publishing. No production rows, media, source packages, portfolio JSON or covers changed.
