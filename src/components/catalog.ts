import type { Language } from "../i18n";
import type { Song } from "../types/song";
import { renderSongCard } from "./song-card";
import { escapeHtml } from "../utils/escape-html";

import { youtubeChannelUrl as channelUrl } from "./links";
import { genres, otherGenre } from "../data/genres";

export const otherLabel = (language: Language): string => (language === "ka" ? "სხვა" : "Other");
import { genreFor, loadedGenreCounts } from "../data/portfolio";
import { genreByCode } from "../data/genres";

/**
 * Song cards with a heading wherever the genre changes. With one genre selected
 * the heading is left out, because the pressed button already names it.
 */
export function renderSongList(songs: Song[], language: Language, withGenreHeadings = true): string {
  let previous: string | null | undefined;
  return songs.map((song, index) => {
    const code = genreFor(song.slug);
    let heading = "";
    if (withGenreHeadings && code !== previous) {
      const genre = genreByCode(code);
      const label = genre ? genre[language] : otherLabel(language);
      heading = `<h3 class="genre-heading">${escapeHtml(label)}</h3>`;
    }
    previous = code;
    return heading + renderSongCard(song, index, language);
  }).join("");
}

/** Full-width row of genre buttons; the selected one is pressed. */
export function renderGenreButtons(language: Language, selected = ""): string {
  const counts = loadedGenreCounts();
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  if (!total) return "";
  const button = (code: string, label: string, count: number): string =>
    `<button type="button" class="genre-chip" data-genre="${escapeHtml(code)}" aria-pressed="${selected === code ? "true" : "false"}"><span>${escapeHtml(label)}</span><b>${count}</b></button>`;
  return `
    <nav class="genre-bar" aria-label="${language === "ka" ? "ჟანრები" : "Genres"}">
      ${button("", language === "ka" ? "ყველა" : "All", total)}
      ${genres.filter((genre) => counts[genre.code]).map((genre) => button(genre.code, genre[language], counts[genre.code] ?? 0)).join("")}
      ${button(otherGenre, otherLabel(language), 0).replace("<button ", "<button hidden ")}
    </nav>
  `;
}

export function renderCatalog(songs: Song[], language: Language): string {
  const heading = language === "ka" ? "მუსიკა" : "Music";
  const allReleases = language === "ka" ? "ყველა ჩანაწერი" : "All releases";
  const catalogLabel = language === "ka" ? "რჩეული ჩანაწერები" : "Selected releases";
  const labels = language === "ka"
    ? { search: "ძებნა", searchPlaceholder: "სათაური, ავტორი ან პოეტი", language: "ენა", lyricist: "პოეტი / ტექსტის ავტორი", composer: "კომპოზიტორი", difficulty: "სირთულე", resource: "რესურსი", all: "ყველა", audio: "MP3 აუდიო", midi: "MIDI", score: "MusicXML", pdf: "PDF ნოტები", lyrics: "ტექსტი", reset: "ფილტრების გასუფთავება", count: "ნაპოვნია" }
    : { search: "Search", searchPlaceholder: "Title, credit, composer or poet", language: "Language", lyricist: "Poet / lyricist", composer: "Composer", difficulty: "Difficulty", resource: "Resource", all: "All", audio: "MP3 audio", midi: "MIDI", score: "MusicXML", pdf: "PDF score", lyrics: "Lyrics", reset: "Clear filters", count: "Showing" };
  const languages = [...new Set(songs.map((song) => song.language).filter((value): value is string => Boolean(value)))].sort();

  return `
    <section class="music shell" id="music" aria-labelledby="music-title">
      <div class="section-head">
        <span class="num">02 · SELECTED SOUND</span>
        <h2 id="music-title">${heading}</h2>
        <a class="all-releases" href="${channelUrl}" target="_blank" rel="noopener noreferrer">${allReleases} <span aria-hidden="true">↗</span></a>
      </div>
      ${renderGenreButtons(language)}
      <form class="catalog-filters" id="catalog-filters" role="search">
        <label class="filter-search"><span>${labels.search}</span><input id="catalog-search" type="search" placeholder="${labels.searchPlaceholder}" autocomplete="off" /></label>
        <label><span>${labels.language}</span><select id="catalog-language"><option value="">${labels.all}</option>${languages.map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`).join("")}</select></label>
        <label><span>${labels.lyricist}</span><input id="catalog-lyricist" type="search" placeholder="${labels.all}" autocomplete="off" /></label>
        <label><span>${labels.composer}</span><input id="catalog-composer" type="search" placeholder="${labels.all}" autocomplete="off" /></label>
        <label><span>${labels.difficulty}</span><select id="catalog-difficulty"><option value="">${labels.all}</option><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></label>
        <label><span>${labels.resource}</span><select id="catalog-resource"><option value="">${labels.all}</option><option value="audio">${labels.audio}</option><option value="midi">${labels.midi}</option><option value="musicxml">${labels.score}</option><option value="score">${labels.pdf}</option><option value="lyrics">${labels.lyrics}</option></select></label>
        <button class="filter-reset" type="reset">${labels.reset}</button>
      </form>
      <p class="catalog-count" id="catalog-count" aria-live="polite">${labels.count} ${songs.length}</p>
      <p class="catalog-loading" id="catalog-loading" role="status" aria-live="polite" hidden></p>
      <div class="release-list" id="release-list" aria-label="${catalogLabel}">
        ${renderSongList(songs, language, Object.keys(loadedGenreCounts()).length > 0)}
      </div>
      <button class="catalog-more" type="button" data-catalog-more hidden>${language === "ka" ? "მეტის ჩატვირთვა" : "Load more"}</button>
      <p class="catalog-foundation">
        ${language === "ka"
          ? `${songs.length} ჩანაწერი · კატალოგის მონაცემებზე დაფუძნებული საწყისი სტრუქტურა`
          : `${songs.length} releases · a data-driven foundation for the growing catalog`}
      </p>
    </section>
  `;
}
