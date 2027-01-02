import type { Song } from "../types/song";
import { localize, type Language } from "../i18n";
import { escapeHtml as e } from "../utils/escape-html";
import { safeHttpUrl } from "../utils/safe-url";
import { songPath } from "../router";
import type { CatalogPage } from "../data/song-repository";

// Owner's hold: do not offer Winter again until its background is approved.
const held = new Set(["winter"]);

export function preparedKaraokeSongs(songs: Song[], hidden: string[] = []): Song[] {
  const excluded = new Set([...held, ...hidden]);
  const seen = new Set<string>();
  return songs.filter(song => {
    if (!song.slug || song.publicationStatus !== "published" || excluded.has(song.slug) || seen.has(song.slug)) return false;
    if (!safeHttpUrl(song.audioUrl) || !safeHttpUrl(typeof song.learningMapping?.karaokeManifestUrl === "string" ? song.learningMapping.karaokeManifestUrl : null)) return false;
    if (!(song.lyrics?.ka?.trim() || song.lyrics?.en?.trim())) return false;
    seen.add(song.slug);
    return true;
  });
}

/** Load every page; never present the first 24 songs as a complete catalog. */
export async function loadKaraokeCatalog(
  page: (options: { offset: number; limit: number }) => Promise<CatalogPage | null>,
  local: () => Promise<Song[]>,
): Promise<Song[]> {
  const songs: Song[] = [];
  for (let offset = 0; offset < 2000; offset += 48) {
    const result = await page({ offset, limit: 48 });
    if (!result) {
      if (offset) throw new Error("Karaoke catalog became unavailable during pagination.");
      return local();
    }
    songs.push(...result.songs);
    if (!result.hasMore) return songs;
    if (!result.songs.length) throw new Error("Karaoke catalog pagination made no progress.");
  }
  throw new Error("Karaoke catalog exceeds the supported page limit.");
}

export function renderKaraokeCatalog(songs: Song[], language: Language, hidden: string[] = []): string {
  const entries = preparedKaraokeSongs(songs, hidden);
  const ka = language === "ka";
  return `<main class="shell karaoke-catalog" id="main-content" tabindex="-1">
    <p><a href="/#music">${ka ? "კატალოგში დაბრუნება" : "Back to catalog"}</a></p>
    <h1>${ka ? "კარაოკე" : "Karaoke"}</h1>
    <p>${ka ? "სიმღერები მომზადებული კარაოკეს პაკეტით. გახსენით სიმღერა და აირჩიეთ ვოკალისა და კარაოკეს რეჟიმი." : "Songs with an attached karaoke package. Open a song and choose Vocal / Karaoke."}</p>
    <p>${ka ? "პაკეტის აუდიო და ტექსტის დროები იტვირთება სიმღერის გახსნისას." : "Package audio and lyric timing load when you open the song."}</p>
    <label for="karaoke-search">${ka ? "ძებნა სათაურით ან პოეტით" : "Search by title or poet"}</label>
    <input id="karaoke-search" type="search" autocomplete="off" aria-controls="karaoke-entries">
    <p data-karaoke-count aria-live="polite">${entries.length}</p>
    <ul id="karaoke-entries">${entries.map(song => {
      const title = localize(song.title, language) ?? song.slug;
      const poet = localize(song.lyricistOrPoet, language) ?? "";
      const search = [song.title.ka, song.title.en, song.lyricistOrPoet?.ka, song.lyricistOrPoet?.en].filter(Boolean).join(" ").normalize("NFC").toLocaleLowerCase();
      return `<li data-karaoke-search="${e(search)}"><a href="${e(songPath(song.slug))}#vocal-karaoke">${e(title)}</a>${poet ? ` <span>· ${e(poet)}</span>` : ""}</li>`;
    }).join("")}</ul>
    <p data-karaoke-empty${entries.length ? " hidden" : ""}>${ka ? "კარაოკე ვერ მოიძებნა." : "No karaoke songs found."}</p>
  </main>`;
}

export function bindKaraokeSearch(root: HTMLElement): void {
  const input = root.querySelector<HTMLInputElement>("#karaoke-search");
  input?.addEventListener("input", () => {
    const query = input.value.normalize("NFC").toLocaleLowerCase().trim();
    let count = 0;
    root.querySelectorAll<HTMLElement>("[data-karaoke-search]").forEach(row => {
      row.hidden = !row.dataset.karaokeSearch?.includes(query);
      if (!row.hidden) count++;
    });
    const total = root.querySelector<HTMLElement>("[data-karaoke-count]");
    const empty = root.querySelector<HTMLElement>("[data-karaoke-empty]");
    if (total) total.textContent = String(count);
    if (empty) empty.hidden = count > 0;
  });
}
