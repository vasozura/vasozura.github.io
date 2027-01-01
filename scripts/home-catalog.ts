import type { Song } from "../src/types/song";
import { escapeHtml as e } from "../src/utils/escape-html";
import { songUrl } from "../src/songs/seo";

// Build-only fallback. The application replaces #app when it starts.
export function renderHomeCatalog(songs: readonly Song[]): string {
  const links = songs.map(song => `<li><a href="${e(new URL(songUrl(song.slug)).pathname)}">${e(song.title.ka || song.title.en || song.slug)}</a>${song.lyricistOrPoet?.ka ? ` — ${e(song.lyricistOrPoet.ka)}` : ""}</li>`).join("");
  return `<main id="main-content" class="shell"><h1>Zura Alexandria — ქართული სიმღერები ძველი პოეტების ლექსებზე</h1><p>სიმღერები, კარაოკე, ნოტები და ქართული პოეზიის არქივი.</p><p><a href="/poetry/">პოეზია — პოეტები და ლექსები</a></p><h2>სიმღერები</h2><ul>${links}</ul></main>`;
}
