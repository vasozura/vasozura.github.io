import { localize, type Language } from "../i18n";
import { songPath } from "../router";
import { escapeHtml as e } from "../utils/escape-html";
import type { KaraokeEntry } from "./catalog";

export function renderKaraokeCatalog(entries: KaraokeEntry[], language: Language, status: "ready" | "loading" | "error" = "ready", unavailable = 0): string {
  const ka = language === "ka";
  const title = ka ? "კარაოკე" : "Karaoke";
  return `<main class="karaoke-catalog shell" id="main-content" tabindex="-1">
    <header class="karaoke-catalog-heading"><p class="num">ZURA ALEXANDRIA · KARAOKE</p><h1>${title}</h1>
    <p>${ka ? "აირჩიეთ სიმღერა და იმღერეთ ვოკალით ან მინუსით." : "Choose a song and sing with vocals or an instrumental backing."}</p>
    <a class="resource-link" href="${karaokePlaylistUrl}" target="_blank" rel="noopener noreferrer">კარაოკე — ქართული ბალადები ტექსტით 🎤 <span aria-hidden="true">↗</span></a></header>
    <p role="status">${status === "loading" ? (ka ? "სია იტვირთება…" : "Loading songs…") : status === "error" ? (ka ? "სია ვერ განახლდა. სცადეთ ხელახლა." : "The list could not be refreshed. Please retry.") : `${entries.length} ${ka ? "სიმღერა" : "songs"}`}${unavailable ? ` · ${ka ? "ზოგი ჩანაწერი დროებით მიუწვდომელია." : "Some entries are temporarily unavailable."}` : ""}</p>
    ${status === "error" || unavailable ? `<button type="button" class="resource-link" data-retry-karaoke>${ka ? "ხელახლა ცდა" : "Retry"}</button>` : ""}
    <div class="karaoke-catalog-grid">${entries.map(entry => `<article class="karaoke-catalog-card"><a href="${e(songPath(entry.slug))}#karaoke">
      <img src="${e(entry.cover ?? "/assets/zura-hero.jpg")}" alt="" width="400" height="400" loading="lazy" decoding="async">
      <div><h2>${e(entry.title.ka ?? localize(entry.title, language) ?? entry.slug)}</h2><p>${e(localize(entry.poet, language) ?? "")}</p>
      <div class="karaoke-catalog-badges">${entry.original ? `<span>${ka ? "ვოკალით" : "With vocals"}</span>` : ""}${entry.instrumental ? `<span>${ka ? "მინუსი" : "Instrumental"}</span>` : ""}</div></div></a></article>`).join("")}</div>
    ${!entries.length && status === "ready" && !unavailable ? `<p>${ka ? "მომზადებული კარაოკე მალე დაემატება." : "Prepared karaoke songs will appear here."}</p>` : ""}
  </main>`;
}

// Verified with a read-only playlists.list request on the owner's Zura Vasadze account.
export const karaokePlaylistUrl = "https://www.youtube.com/playlist?list=PLOO6EPpUp3s4";
