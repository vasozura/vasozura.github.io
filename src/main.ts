import "./styles.css";
import { renderFooter } from "./components/footer";
import { renderHeader } from "./components/header";
import { renderHome } from "./components/home";
import { bindVideos } from "./components/videos";
import { loadPortfolio, type Portfolio } from "./data/portfolio";
import { renderPlayerShell } from "./components/player-shell";
import { renderSongList } from "./components/catalog";
import { otherGenre } from "./data/genres";
import { renderSongDetail, renderSongNotFound } from "./components/song-detail";
import { loadSongs } from "./data/load-songs";
import { getInitialLanguage, storeLanguage, type Language } from "./i18n";
import { legacySongPath, parseLocation, songSlugFromPath } from "./router";
import { songDescription, songPageTitle, songUrl, siteOrigin } from "./songs/seo";
import type { Song } from "./types/song";
import { filterSongs } from "./utils/catalog-filter";
import type { SongFilters } from "./types/song";
import { PlayerController } from "./player/player-controller";
import { getSupabase, isPasswordRecovery } from "./lib/supabase";
import { loadOwnerDraftPreview, loadPublishedSongBySlug, loadPublishedSongPage, type DraftPreviewResult } from "./data/song-repository";
import { playbackCoordinator } from "./audio/playback-coordinator";
import { matchPoem, recordings, poetryUrl, type PoetryCatalog } from "./poetry/catalog";
import { escapeHtml } from "./utils/escape-html";
import { renderKaraokeCatalog } from "./karaoke/catalog-page";
import type { KaraokeEntry } from "./karaoke/catalog";
import { openLinkedKaraoke } from "./karaoke/deep-link";

const appElement = document.querySelector<HTMLDivElement>("#app");
if (!appElement) throw new Error("The application root was not found.");
const app: HTMLDivElement = appElement;

let language: Language = getInitialLanguage();
let songs: Song[] = [];
let lastRenderedHash = "";

const currentRoute = () => parseLocation(window.location.pathname, window.location.hash);
const currentAddress = (): string => window.location.pathname + window.location.hash;
/** On /song/<slug>/ pages, in-page anchors of the home page must point back to the home page. */
const rootAnchors = (html: string): string => window.location.pathname === "/" ? html : html.replaceAll('href="#', 'href="/#');

function setCanonical(url: string): void {
  let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) { canonical = document.createElement("link"); canonical.rel = "canonical"; document.head.append(canonical); }
  canonical.href = url;
}

function countPageView(): void {
  const counter = (window as unknown as { goatcounter?: { count?: (vars: { path: string }) => void } }).goatcounter;
  const slug = songSlugFromPath(window.location.pathname);
  counter?.count?.({ path: slug ? `/song/${slug}` : window.location.pathname });
}
const player = new PlayerController();
playbackCoordinator.register("global", player, true);
player.setBeforePlay(() => playbackCoordinator.activate("global"));
player.setCoordinatorControls(() => { void playbackCoordinator.toggleActive(); }, () => playbackCoordinator.stopActive());
playbackCoordinator.subscribe(({ activeId, playing }) => player.setCoordinatedPlaying(activeId === "global" ? null : playing));
document.addEventListener("keydown", (event) => playbackCoordinator.handleKeydown(event));
let learningCleanup: (() => void) | null = null;
let karaokeCleanup: (() => void) | null = null;
let draftPreview: { slug: string; result: DraftPreviewResult | null; error: string | null } | null = null;
let catalogRequest: AbortController | null = null;
let catalogTimer = 0;
let portfolio: Portfolio | null = null;
let poetry: PoetryCatalog = { poets: [], overrides: {} };
const poetryViewsPromise = import("./poetry/pages");
let poetryViews: Awaited<typeof poetryViewsPromise>;
let poetryUnavailable = false;
const loadingSongSlugs = new Set<string>();
const missingSongSlugs = new Set<string>();
let karaokeEntries: KaraokeEntry[] = [];
let karaokeListStatus: "ready" | "loading" | "error" | null = null;
let karaokeUnavailable = 0;

function refreshKaraokeCatalog(): void {
  karaokeListStatus = "loading";
  void import("./data/karaoke-catalog").then(module => module.loadKaraokeCatalog()).then(result => {
    karaokeEntries = result.entries;
    karaokeUnavailable = result.unavailable;
    karaokeListStatus = "ready";
  }).catch(() => { karaokeListStatus = "error"; }).finally(() => {
    if (currentRoute().name === "karaoke") render();
  });
}

const descriptions: Record<Language, string> = {
  ka: "ZURA-ს ოფიციალური მუსიკალური სივრცე — რჩეული ჩანაწერები და ორენოვანი კომპოზიტორის არქივის საფუძველი.",
  en: "The official music space of ZURA — selected releases and the foundation of a bilingual composer archive.",
};

function updateDocumentMetadata(song?: Song): void {
  document.documentElement.lang = language;
  const title = song?.title[language] ?? song?.title.ka ?? song?.title.en;
  document.title = song ? songPageTitle(song) : title ? `${title} — ZURA Music` : "ZURA Music — Composer Archive";
  document.querySelector<HTMLMetaElement>('meta[name="description"]')?.setAttribute("content", song ? songDescription(song) : descriptions[language]);
  setCanonical(song ? songUrl(song.slug) : siteOrigin + "/");
}

function updateRobots(indexable: boolean): void {
  let robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (!robots) {
    robots = document.createElement("meta");
    robots.name = "robots";
    document.head.append(robots);
  }
  robots.content = indexable ? "index,follow" : "noindex,nofollow,noarchive";
}

function bindInteractions(playableSongs: Song[] = songs): void {
  const hero = document.querySelector<HTMLElement>(".hero");
  hero?.addEventListener("pointermove", (event) => {
    const bounds = hero.getBoundingClientRect();
    hero.style.setProperty("--pointer-x", `${((event.clientX - bounds.left) / bounds.width) * 100}%`);
    hero.style.setProperty("--pointer-y", `${((event.clientY - bounds.top) / bounds.height) * 100}%`);
  });
  document.querySelector<HTMLButtonElement>("#language-toggle")?.addEventListener("click", () => {
    language = language === "ka" ? "en" : "ka";
    storeLanguage(language);
    render();
  });
  bindCatalogFilters();
  player.bind(app, playableSongs, language);
  const score = document.querySelector<HTMLElement>("#interactive-score");
  const openLearning = score?.querySelector<HTMLButtonElement>("[data-open-learning]");
  if (score && openLearning) openLearning.addEventListener("click", async () => {
    if (score.dataset.mounted === "true") return;
    score.dataset.mounted = "true";
    openLearning.disabled = true;
    const status = score.querySelector<HTMLElement>(".score-status");
    if (status) status.textContent = "Loading interactive score…";
    try {
      const cleanup = score.dataset.learningEnabled === "true"
        ? await import("./learning/learning-mode").then(({ mountLearningMode }) => mountLearningMode(score))
        : await import("./score/score-viewer").then(({ mountScoreViewer }) => mountScoreViewer(score));
      const dispose = typeof cleanup === "function" ? cleanup : () => cleanup.dispose();
      if (score.isConnected) learningCleanup = dispose;
      else dispose();
    } catch (error) {
      score.dataset.mounted = "false";
      openLearning.disabled = false;
      if (status) status.textContent = error instanceof Error ? error.message : "Learning could not be opened.";
    }
  });
  const karaoke = document.querySelector<HTMLElement>("#vocal-karaoke");
  const openKaraoke = karaoke?.querySelector<HTMLButtonElement>("[data-open-karaoke]");
  if (karaoke && openKaraoke) openKaraoke.addEventListener("click", async () => {
    if (karaoke.dataset.mounted === "true") return;
    karaoke.dataset.mounted = "true";
    openKaraoke.disabled = true;
    try {
      const cleanup = await import("./karaoke/karaoke-mode").then(({ mountKaraokeMode }) => mountKaraokeMode(karaoke));
      if (karaoke.isConnected) karaokeCleanup = cleanup; else cleanup();
    } catch (error) {
      karaoke.dataset.mounted = "false";
      openKaraoke.disabled = false;
      const status = karaoke.querySelector<HTMLElement>("[data-karaoke-status]");
      if (status) status.textContent = error instanceof Error ? error.message : "Karaoke could not be opened.";
    }
  });
}

function readCatalogFilters(): SongFilters {
  return {
    query: document.querySelector<HTMLInputElement>("#catalog-search")?.value ?? "",
    language: document.querySelector<HTMLSelectElement>("#catalog-language")?.value ?? "",
    lyricist: document.querySelector<HTMLInputElement>("#catalog-lyricist")?.value ?? "",
    composer: document.querySelector<HTMLInputElement>("#catalog-composer")?.value ?? "",
    difficulty: document.querySelector<HTMLSelectElement>("#catalog-difficulty")?.value ?? "",
    resource: (document.querySelector<HTMLSelectElement>("#catalog-resource")?.value ?? "") as SongFilters["resource"],
    genre: document.querySelector<HTMLButtonElement>(".genre-chip[aria-pressed='true']")?.dataset.genre ?? "",
  };
}

/** With no filter set, the page total is every visible song: All shows it, Other shows the rest. */
function updateGenreTotals(total: number): void {
  const bar = document.querySelector<HTMLElement>(".genre-bar");
  if (!bar) return;
  const categorized = [...bar.querySelectorAll<HTMLButtonElement>(".genre-chip")]
    .filter((chip) => chip.dataset.genre && chip.dataset.genre !== otherGenre)
    .reduce((sum, chip) => sum + Number(chip.querySelector("b")?.textContent ?? 0), 0);
  const all = bar.querySelector<HTMLButtonElement>('.genre-chip[data-genre=""] b');
  const other = bar.querySelector<HTMLButtonElement>(`.genre-chip[data-genre="${otherGenre}"]`);
  if (all) all.textContent = String(total);
  if (other) {
    const rest = Math.max(0, total - categorized);
    const count = other.querySelector("b");
    if (count) count.textContent = String(rest);
    other.hidden = rest === 0;
  }
}

function bindCatalogFilters(): void {
  const form = document.querySelector<HTMLFormElement>("#catalog-filters");
  const list = document.querySelector<HTMLElement>("#release-list");
  const count = document.querySelector<HTMLElement>("#catalog-count");
  const loading = document.querySelector<HTMLElement>("#catalog-loading");
  const more = document.querySelector<HTMLButtonElement>("[data-catalog-more]");
  if (!form || !list || !count || !loading || !more) return;
  let visibleSongs = [...songs];
  let hasMore = false;
  const paint = (entries: Song[], total = entries.length): void => {
    visibleSongs = entries;
    const grouped = !readCatalogFilters().genre && document.querySelector(".genre-bar") !== null;
    list.innerHTML = renderSongList(entries, language, grouped);
    count.textContent = `${language === "ka" ? "ნაპოვნია" : "Showing"} ${entries.length} / ${total}`;
    if (!entries.length) list.innerHTML = `<p class="catalog-empty">${language === "ka" ? "ამ ფილტრებით ჩანაწერი ვერ მოიძებნა." : "No releases match these filters."}</p>`;
    more.hidden = !hasMore;
    player.bind(app, songs, language);
  };
  const applyLocal = (): void => {
    const filtered = filterSongs(songs, readCatalogFilters());
    hasMore = false;
    paint(filtered);
  };
  const requestPage = async (append: boolean): Promise<void> => {
    catalogRequest?.abort();
    const request = new AbortController();
    catalogRequest = request;
    let failed = false;
    loading.hidden = false;
    loading.textContent = language === "ka" ? "კატალოგი იტვირთება…" : "Loading catalog…";
    more.disabled = true;
    try {
      const page = await loadPublishedSongPage({ offset: append ? visibleSongs.length : 0, limit: 24, filters: readCatalogFilters(), signal: request.signal });
      if (!page) { applyLocal(); return; }
      const entries = append ? [...visibleSongs, ...page.songs.filter((song) => !visibleSongs.some((entry) => entry.id === song.id))] : page.songs;
      for (const song of page.songs) if (!songs.some((entry) => entry.id === song.id)) songs.push(song);
      hasMore = page.hasMore;
      paint(entries, page.total);
      if (!Object.values(readCatalogFilters()).some(Boolean)) updateGenreTotals(page.total);
      const heroCount = document.querySelector<HTMLElement>("#hero-release-count");
      const heroNote = document.querySelector<HTMLElement>(".hero-archive-note");
      if (heroCount) heroCount.textContent = String(page.total).padStart(2, "0");
      if (heroNote) heroNote.setAttribute("aria-label", `${page.total} ${heroNote.dataset.releaseLabel ?? "published releases"}`);
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        failed = true;
        loading.textContent = language === "ka" ? "კატალოგის მოთხოვნა ვერ შესრულდა. სცადეთ ხელახლა." : "Catalog request failed. Retry.";
        return;
      }
    } finally {
      if (catalogRequest === request) {
        loading.hidden = !failed;
        more.disabled = false;
      }
    }
  };
  const debounce = (): void => { window.clearTimeout(catalogTimer); catalogTimer = window.setTimeout(() => { void requestPage(false); }, 300); };
  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("input", debounce);
  form.addEventListener("change", () => { void requestPage(false); });
  const chips = [...document.querySelectorAll<HTMLButtonElement>(".genre-chip")];
  const pressGenre = (code: string): void => { for (const chip of chips) chip.setAttribute("aria-pressed", chip.dataset.genre === code ? "true" : "false"); };
  for (const chip of chips) chip.addEventListener("click", () => { pressGenre(chip.dataset.genre ?? ""); void requestPage(false); });
  form.addEventListener("reset", () => { pressGenre(""); window.setTimeout(() => { void requestPage(false); }, 0); });
  more.addEventListener("click", () => { void requestPage(true); });
  void requestPage(false);
}

function scrollToHomeAnchor(anchor: string | null): void {
  if (!anchor) return;
  window.requestAnimationFrame(() => window.requestAnimationFrame(() => document.getElementById(anchor)?.scrollIntoView()));
}

function scrollToRouteTop(): void {
  window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
    const root = document.documentElement;
    const previousBehavior = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    window.scrollTo({ top: 0, behavior: "auto" });
    root.style.scrollBehavior = previousBehavior;
  }));
}

function render(): void {
  learningCleanup?.();
  learningCleanup = null;
  karaokeCleanup?.();
  karaokeCleanup = null;
  if (window.location.pathname === "/poetry" || window.location.pathname.startsWith("/poetry/")) {
    // If the poetry data did not load, keep the prerendered page as it is rather than replacing it with an error marked noindex.
    if (poetryUnavailable && app.querySelector(".poetry-page")) return;
    const page = poetryViews.renderPoetry(poetry, window.location.pathname, language, recordings(songs, portfolio));
    document.documentElement.lang = language;
    document.title = `${page.title} — ZURA`;
    updateRobots(page.found && !poetryUnavailable);
    const setMeta = (selector: string, attribute: string, value: string): void => {
      document.querySelector(selector)?.setAttribute(attribute, value);
    };
    setMeta('meta[name="description"]', "content", page.description);
    poetryViews.updatePoetryMetadata(page);
    app.innerHTML = `${renderHeader(language).replaceAll('href="#', 'href="/#')}${poetryUnavailable ? `<main id="main-content" class="poetry-page shell"><h1>${language === "ka" ? "პოეზია დროებით მიუწვდომელია" : "Poetry is temporarily unavailable"}</h1><a href="/poetry/">${language === "ka" ? "ხელახლა ცდა" : "Try again"}</a></main>` : page.html}${renderFooter(language)}`;
    bindInteractions();
    poetryViews.bindPoetryFilters(app);
    return;
  }
  const legacyPath = legacySongPath(window.location.pathname, window.location.hash);
  if (legacyPath) window.history.replaceState(window.history.state, "", legacyPath);
  const route = isPasswordRecovery() ? { name: "admin" as const } : currentRoute();
  if (route.name !== "home") { catalogRequest?.abort(); catalogRequest = null; window.clearTimeout(catalogTimer); }
  const routeChanged = lastRenderedHash !== currentAddress();
  if (route.name !== "admin-preview") draftPreview = null;
  if (route.name === "karaoke") {
    if (karaokeListStatus === null || (routeChanged && karaokeListStatus !== "loading")) refreshKaraokeCatalog();
    document.documentElement.lang = language;
    document.title = `${language === "ka" ? "კარაოკე" : "Karaoke"} | Zura Alexandria`;
    setCanonical(siteOrigin + "/karaoke/");
    document.querySelector('meta[name="description"]')?.setAttribute("content", language === "ka" ? "ქართული სიმღერები ვოკალით და მინუსით — Zura Alexandria." : "Georgian songs with vocals and instrumental backing — Zura Alexandria.");
    updateRobots(true);
    // Preserve the crawlable build while the first live refresh is pending or unavailable.
    const prerendered = app.querySelector<HTMLElement>("[data-karaoke-prerendered]");
    const preserve = prerendered && (karaokeListStatus === "loading" || karaokeListStatus === "error");
    const content = preserve ? prerendered.outerHTML : renderKaraokeCatalog(karaokeEntries, language, karaokeListStatus ?? "loading", karaokeUnavailable);
    app.innerHTML = `<a class="skip-link" href="#main-content">${language === "ka" ? "მთავარ შინაარსზე გადასვლა" : "Skip to main content"}</a>${rootAnchors(renderHeader(language))}${content}${rootAnchors(renderFooter(language))}`;
    if (preserve && karaokeListStatus === "error") app.querySelector('[role="status"]')!.innerHTML = `${language === "ka" ? "განახლება ვერ მოხერხდა." : "Refresh unavailable; showing the saved list."} <button type="button" data-retry-karaoke>${language === "ka" ? "ხელახლა ცდა" : "Retry"}</button>`;
    app.querySelector("[data-retry-karaoke]")?.addEventListener("click", () => { refreshKaraokeCatalog(); render(); });
    bindInteractions([]);
    if (routeChanged) scrollToRouteTop();
    lastRenderedHash = currentAddress();
    return;
  }
  if (route.name === "admin") {
    updateRobots(false);
    updateDocumentMetadata();
    document.title = "Archive administration — ZURA Music";
    app.innerHTML = `<main class="admin-route shell" id="main-content"><p class="num">OWNER ARCHIVE</p><p>Loading administration…</p></main>`;
    // Owner administration loads on demand so visitors never download it.
    void import("./components/admin").then(({ mountAdmin }) => mountAdmin(app)).catch((error: unknown) => {
      console.error(error);
      app.innerHTML = `<main class="admin-route shell" id="main-content"><p class="num">ADMIN · ERROR</p><h1>The administration area could not be loaded.</h1><p>${error instanceof Error ? error.message : "Unknown error"}</p><a href="#top">Return to site</a></main>`;
    });
    if (routeChanged) scrollToRouteTop();
    lastRenderedHash = currentAddress();
    return;
  }
  if (route.name === "admin-preview") {
    updateRobots(false);
    if (!draftPreview || draftPreview.slug !== route.slug) {
      draftPreview = { slug: route.slug, result: null, error: null };
      void loadOwnerDraftPreview(route.slug).then((result) => {
        if (draftPreview?.slug !== route.slug || currentRoute().name !== "admin-preview") return;
        draftPreview.result = result;
        render();
      }).catch((error: unknown) => {
        if (draftPreview?.slug !== route.slug || currentRoute().name !== "admin-preview") return;
        draftPreview.error = error instanceof Error ? error.message : "Unknown preview error";
        render();
      });
    }
    const result = draftPreview.result;
    const previewSong = result?.status === "authenticated" ? result.song : undefined;
    updateDocumentMetadata(previewSong);
    document.title = previewSong ? `${previewSong.title[language] ?? previewSong.slug} — Private draft preview` : "Private draft preview — ZURA Music";
    const skipLabel = language === "ka" ? "მთავარ შინაარსზე გადასვლა" : "Skip to main content";
    const message = draftPreview.error
      ? `<p class="num">PREVIEW · ERROR</p><h1>Preview unavailable</h1><p>The private draft could not be loaded.</p><a href="#/admin">Return to administration</a>`
      : !result
        ? `<p class="num">OWNER PREVIEW</p><h1>Loading private draft…</h1>`
        : result.status === "login-required"
          ? `<p class="num">OWNER PREVIEW · SIGN IN REQUIRED</p><h1>Private draft preview</h1><p>Sign in through archive administration to view this draft.</p><a href="#/admin">Owner sign in</a>`
          : result.status === "access-denied"
            ? `<p class="num">OWNER PREVIEW · ACCESS DENIED</p><h1>Private draft preview</h1><p>This account is not authorized to preview drafts.</p><a href="#/admin">Return to administration</a>`
            : `<p class="num">404 · PRIVATE DRAFT</p><h1>Draft not found</h1><a href="#/admin">Return to administration</a>`;
    const content = previewSong ? renderSongDetail(previewSong, language, { privateDraftPreview: true }) : `<main class="route-message shell" id="main-content" tabindex="-1">${message}</main>`;
    const playableSongs = previewSong ? [...songs, previewSong] : songs;
    app.innerHTML = `<a class="skip-link" href="#main-content">${skipLabel}</a>${renderHeader(language)}${content}${renderPlayerShell(language, playableSongs)}${renderFooter(language)}`;
    bindInteractions(playableSongs);
    if (routeChanged) scrollToRouteTop();
    lastRenderedHash = currentAddress();
    return;
  }
  updateRobots(true);
  const selectedSong = route.name === "song" ? songs.find((song) => song.slug === route.slug) : undefined;
  if (route.name === "song" && !selectedSong && !loadingSongSlugs.has(route.slug) && !missingSongSlugs.has(route.slug) && getSupabase()) {
    loadingSongSlugs.add(route.slug);
    const requestedSlug = route.slug;
    void loadPublishedSongBySlug(requestedSlug).then((song) => {
      if (song) songs.push(song); else missingSongSlugs.add(requestedSlug);
    }).catch(() => { missingSongSlugs.add(requestedSlug); }).finally(() => { loadingSongSlugs.delete(requestedSlug); if (currentRoute().name === "song") render(); });
  }
  updateDocumentMetadata(selectedSong);

  const skipLabel = language === "ka" ? "მთავარ შინაარსზე გადასვლა" : "Skip to main content";
  const content = route.name === "song"
    ? selectedSong
      ? renderSongDetail(selectedSong, language)
      : loadingSongSlugs.has(route.slug)
        ? `<main class="route-message shell" id="main-content" tabindex="-1"><p>${language === "ka" ? "სიმღერა იტვირთება…" : "Loading song…"}</p></main>`
        : renderSongNotFound(language)
    : renderHome(songs, language, portfolio);

  app.innerHTML = `
    <a class="skip-link" href="#main-content">${skipLabel}</a>
    ${rootAnchors(renderHeader(language))}
    ${rootAnchors(content)}
    ${renderPlayerShell(language, songs)}
    ${rootAnchors(renderFooter(language))}
  `;

  if (route.name === "home") app.querySelector("main")?.insertAdjacentHTML("beforeend", poetryViews.poetryTeaser(poetry, language, true));
  if (selectedSong) {
    const recording = recordings([selectedSong], portfolio).find(record => record.slug === selectedSong.slug);
    const match = recording ? matchPoem(recording, poetry) : null;
    if (match) app.querySelector("main")?.insertAdjacentHTML("beforeend", `<p class="poetry-song-link"><a href="${poetryUrl(match.poet.slug, match.poem.slug)}">${language === "ka" ? "ლექსი და პოეტი" : "Poem and poet"}: ${escapeHtml(match.poem.title)} · ${escapeHtml(match.poet.name[language])}</a></p>`);
  }

  bindInteractions();
  if (route.name === "home") bindVideos(app);
  if (route.name === "home") {
    if (route.anchor) scrollToHomeAnchor(route.anchor);
    else if (routeChanged) scrollToRouteTop();
  } else if (routeChanged) {
    scrollToRouteTop();
  }
  lastRenderedHash = currentAddress();
  if (route.name === "song") openLinkedKaraoke(app, window.location.hash);
}

function renderLoadError(error: unknown): void {
  const message = language === "ka"
    ? "კატალოგის მონაცემები ვერ ჩაიტვირთა."
    : "The catalog data could not be loaded.";
  console.error(error);
  updateDocumentMetadata();
  app.innerHTML = `
    <a class="skip-link" href="#main-content">${language === "ka" ? "მთავარ შინაარსზე გადასვლა" : "Skip to main content"}</a>
    ${renderHeader(language)}
    <main class="route-message shell" id="main-content" tabindex="-1">
      <p class="num">DATA · ERROR</p>
      <h1>${message}</h1>
    </main>
    ${renderFooter(language)}
  `;
  bindInteractions();
}

window.addEventListener("hashchange", render);
window.addEventListener("popstate", render);
// Song pages are real paths (/song/<slug>/). Inside the app, open them and go back home without a full reload.
document.addEventListener("click", (event) => {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
  if (!link || (link.target && link.target !== "_self") || link.hasAttribute("download")) return;
  const url = new URL(link.href, window.location.href);
  if (url.origin !== window.location.origin || window.location.pathname.startsWith("/poetry") || url.pathname.startsWith("/poetry")) return;
  const toSong = songSlugFromPath(url.pathname) !== null;
  const toHomeFromElsewhere = url.pathname === "/" && window.location.pathname !== "/";
  if (!toSong && !toHomeFromElsewhere && !/^\/karaoke\/?$/.test(url.pathname)) return;
  if (url.pathname === window.location.pathname && url.hash === window.location.hash) { event.preventDefault(); return; }
  event.preventDefault();
  window.history.pushState(null, "", url.pathname + url.search + url.hash);
  render();
  countPageView();
});
getSupabase()?.auth.onAuthStateChange((event) => {
  if (event !== "SIGNED_OUT") return;
  draftPreview = null;
  if (currentRoute().name === "admin-preview") render();
});

Promise.all([location.pathname.startsWith("/poetry") ? poetryViewsPromise.then(views => views.loadPoetrySongs(loadPublishedSongPage, loadSongs)) : loadSongs().catch(error => {
  // The karaoke list has its own loader and retry; a home-catalog outage must not erase its static fallback.
  if (/^\/karaoke\/?$/.test(location.pathname)) return [] as Song[];
  throw error;
}), loadPortfolio(), import("./poetry/load").then(module => module.loadPoetry()).catch(() => { poetryUnavailable = true; return { poets: [], overrides: {} } as PoetryCatalog; }), poetryViewsPromise])
  .then(([loadedSongs, loadedPortfolio, loadedPoetry, loadedViews]) => {
    songs = loadedSongs;
    portfolio = loadedPortfolio;
    poetry = loadedPoetry;
    poetryViews = loadedViews;
    render();
  })
  .catch(renderLoadError);
