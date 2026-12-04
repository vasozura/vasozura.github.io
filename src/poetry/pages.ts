import type { Language } from "../i18n";
import { escapeHtml as e } from "../utils/escape-html";
import { safeHttpUrl as safeUrl } from "../utils/safe-url";
import { dailyPoem, matchPoem, poetryUrl, type PoetryCatalog, type Recording, type DailyEntry } from "./catalog";

function dailyImage(entry: DailyEntry | undefined, home = false): string {
  return entry ? `<img class="poetry-daily-image" src="${e(entry.image)}" alt="${e(entry.alt)}" width="1200" height="800"${home ? "" : ' loading="lazy"'}>` : "";
}

export function poetryTeaser(catalog: PoetryCatalog, language: Language, home = false): string {
  const entry = dailyPoem(catalog);
  return entry ? `<section class="poetry-teaser shell${entry.daily ? " has-image" : ""}">${dailyImage(entry.daily, home)}<div><p class="num">${language === "ka" ? "დღის ლექსი" : "Poem of the day"}</p><h2><a href="${poetryUrl(entry.poet.slug, entry.poem.slug)}">${e(entry.poem.title)}</a></h2><p>${e(entry.poet.name[language])}</p><p class="poem-preview" lang="ka">${e(entry.poem.text.split("\n").slice(0, 4).join("\n"))}</p><a href="/poetry/">${language === "ka" ? "პოეზიის კატალოგი →" : "Explore poetry →"}</a>${entry.daily?.song ? `<p><a href="/#/song/${encodeURIComponent(entry.daily.song)}">${language === "ka" ? "მოუსმინე" : "Listen"} →</a></p>` : ""}</div></section>` : "";
}

export function renderPoetry(catalog: PoetryCatalog, path: string, language: Language, records: Recording[] = []): { html: string; title: string; description: string; canonical: string; jsonLd: unknown; cover?: string; found: boolean } {
  const labels = language === "ka" ? { poetry: "პოეზია", poems: "ლექსი", poets: "პოეტი", songs: "სიმღერები", search: "პოეტის ძიება", all: "ყველა საუკუნე", century: "საუკუნე", missing: "გვერდი ვერ მოიძებნა", notes: "ნოტები", karaoke: "კარაოკე", listen: "სიმღერის გახსნა" } : { poetry: "Poetry", poems: "poems", poets: "poets", songs: "Songs", search: "Search poets", all: "All centuries", century: "Century", missing: "Page not found", notes: "Sheet music", karaoke: "Karaoke", listen: "Open song" };
  let parts: string[];
  try { parts = path.split("/").filter(Boolean).slice(1).map(decodeURIComponent); } catch { parts = ["invalid"]; }
  const poet = catalog.poets.find(p => p.slug === parts[0]);
  const poem = poet?.poems?.find(p => p.slug === parts[1]);
  const found = parts.length === 0 || (parts.length === 1 && !!poet) || (parts.length === 2 && !!poem);
  const canonical = "https://zuraalexandria.com" + poetryUrl(poet?.slug, poem?.slug);
  const title = !found ? labels.missing : poem ? `${poem.title} — ${poet!.name[language]}` : poet?.name[language] ?? labels.poetry;
  const description = poem ? poem.text.slice(0, 180) : poet ? poet.bio[language] || poet.bio.ka : `${catalog.poets.length} ${labels.poets} · ${catalog.poets.reduce((n, p) => n + p.poemCount, 0)} ${labels.poems}`;
  const matches = records.flatMap(record => {
    const match = matchPoem(record, catalog);
    return match && match.poet.slug === poet?.slug && (!poem || match.poem.slug === poem.slug) ? [{ record, ...match }] : [];
  });
  const illustration = poem ? Object.entries(catalog.daily ?? {}).sort(([a], [b]) => b.localeCompare(a)).map(([, entry]) => entry).find(entry => entry.poet === poet?.slug && entry.poem === poem.slug) : undefined;
  const songHtml = matches.map(({ record }) => {
    const song = record.song;
    const cover = song?.coverUrl ?? record.coverUrl;
    const url = record.slug ? `/#/song/${encodeURIComponent(record.slug)}` : null;
    const video = /^[\w-]{11}$/.test(record.videoId ?? "") ? `<iframe loading="lazy" title="YouTube: ${e(record.title)}" src="https://www.youtube-nocookie.com/embed/${record.videoId}" allowfullscreen></iframe>` : "";
    return `<article class="poetry-recording"><h3>${e(record.title)}</h3>${cover && safeUrl(cover) ? `<img src="${e(cover)}" alt="" width="180" height="180" loading="lazy">` : ""}${song?.audioUrl && safeUrl(song.audioUrl) ? `<audio controls preload="none" src="${e(song.audioUrl)}"></audio>` : ""}<p>${url ? `<a href="${url}">${labels.listen}</a>` : ""} ${song?.scorePdfUrl && safeUrl(song.scorePdfUrl) ? `<a href="${e(song.scorePdfUrl)}">${labels.notes}</a>` : song?.musicXmlUrl && url ? `<a href="${url}">${labels.notes}</a>` : ""} ${song?.audioUrl && song.lyrics && url ? `<a href="${url}">${labels.karaoke}</a>` : ""}</p>${video}</article>`;
  }).join("");
  const body = !found ? `<h1>${labels.missing}</h1><a href="/poetry/">${labels.poetry}</a>` : !poet ? `
    <p class="num">ZURA · ${labels.poetry}</p><h1>${labels.poetry}</h1><p>${description}</p>${poetryTeaser(catalog, language)}
    <form class="poetry-filters" role="search"><label>${labels.search}<input type="search" id="poetry-search" autocomplete="off"></label><label>${labels.century}<select id="poetry-century"><option value="">${labels.all}</option>${[...new Set(catalog.poets.filter(p => p.birthYear).map(p => Math.ceil(p.birthYear! / 100)))].sort().map(c => `<option>${c}</option>`).join("")}</select></label></form><p id="poetry-count" aria-live="polite">${catalog.poets.length}</p><div class="poetry-grid">${catalog.poets.map(p => `<article data-poetry-poet data-name="${e(p.name.ka + " " + p.name.en)}" data-century="${p.birthYear ? Math.ceil(p.birthYear / 100) : ""}"><p class="num">${p.birthYear ?? ""}–${p.deathYear ?? ""}</p><h2><a href="${poetryUrl(p.slug)}">${e(p.name[language])}</a></h2><p>${p.poemCount} ${labels.poems}</p></article>`).join("")}</div>` : `
    <a class="detail-back" href="/poetry/">← ${labels.poetry}</a><p class="num">${poet.birthYear ?? ""}–${poet.deathYear ?? ""}</p><h1 lang="${poem ? "ka" : language}">${e(poem?.title ?? title)}</h1>${poem ? `<p><a href="${poetryUrl(poet.slug)}">${e(poet.name[language])}</a></p>${dailyImage(illustration)}<div class="poem-text" lang="ka">${e(poem.text)}</div>` : `<p class="poet-bio">${e(poet.bio[language] || poet.bio.ka)}</p><ul class="poem-list">${(poet.poems ?? []).map(p => `<li><a href="${poetryUrl(poet.slug, p.slug)}" lang="ka">${e(p.title)}</a></li>`).join("")}</ul>`}${matches.length ? `<section><h2>${labels.songs}</h2>${songHtml}</section>` : ""}`;
  const person = poet ? { "@type": "Person", name: poet.name[language], birthDate: poet.birthYear?.toString(), deathDate: poet.deathYear?.toString(), url: "https://zuraalexandria.com" + poetryUrl(poet.slug) } : undefined;
  const jsonLd = { "@context": "https://schema.org", "@graph": [poem ? { "@type": "CreativeWork", genre: "Poetry", name: poem.title, text: poem.text, inLanguage: "ka", author: person, url: canonical } : person ?? { "@type": "CollectionPage", name: title, url: canonical }, ...matches.map(({ record }) => ({ "@type": "MusicRecording", name: record.title, url: record.slug ? `https://zuraalexandria.com/#/song/${record.slug}` : undefined, lyricist: person }))] };
  const recordingCover = matches.map(m => m.record.song?.coverUrl ?? m.record.coverUrl).find(Boolean) ?? illustration?.og;
  return { html: `<main id="main-content" class="poetry-page shell" tabindex="-1">${body}</main>`, title, description, canonical, jsonLd, cover: recordingCover ? new URL(recordingCover, "https://zuraalexandria.com").href : undefined, found };
}

export function bindPoetryFilters(root: ParentNode): void {
  const search = root.querySelector<HTMLInputElement>("#poetry-search");
  const century = root.querySelector<HTMLSelectElement>("#poetry-century");
  const apply = (): void => {
    let visible = 0;
    root.querySelectorAll<HTMLElement>("[data-poetry-poet]").forEach(card => {
      card.hidden = !(card.dataset.name ?? "").toLocaleLowerCase().includes(search?.value.toLocaleLowerCase() ?? "") || Boolean(century?.value && card.dataset.century !== century.value);
      if (!card.hidden) visible++;
    });
    const count = root.querySelector("#poetry-count");
    if (count) count.textContent = String(visible);
  };
  search?.addEventListener("input", apply);
  century?.addEventListener("change", apply);
  root.querySelector(".poetry-filters")?.addEventListener("submit", event => event.preventDefault());
}

export function updatePoetryMetadata(page: ReturnType<typeof renderPoetry>): void {
  for (const [property, value] of Object.entries({ "og:title": page.title, "og:description": page.description, "og:url": page.canonical, "og:image": page.cover ?? "https://zuraalexandria.com/assets/zv-logo.webp" })) {
    let meta = document.querySelector<HTMLMetaElement>(`meta[property="${property}"]`);
    if (!meta) { meta = document.createElement("meta"); meta.setAttribute("property", property); document.head.append(meta); }
    meta.content = value;
  }
  let twitterImage = document.querySelector<HTMLMetaElement>('meta[name="twitter:image"]');
  if (!twitterImage) { twitterImage = document.createElement("meta"); twitterImage.name = "twitter:image"; document.head.append(twitterImage); }
  twitterImage.content = page.cover ?? "https://zuraalexandria.com/assets/zv-logo.webp";
  let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonical) { canonical = document.createElement("link"); canonical.rel = "canonical"; document.head.append(canonical); }
  canonical.href = page.canonical;
  document.querySelectorAll('script[type="application/ld+json"]').forEach(node => node.remove());
  const structured = document.createElement("script"); structured.type = "application/ld+json"; structured.textContent = JSON.stringify(page.jsonLd); document.head.append(structured);
}

export async function loadPoetrySongs(loadPublishedSongPage: typeof import("../data/song-repository").loadPublishedSongPage, loadSongs: typeof import("../data/load-songs").loadSongs): Promise<import("../types/song").Song[]> {
  try {
    const songs: import("../types/song").Song[] = [];
    for (let offset = 0; offset < 2000; offset += 48) {
      const page = await loadPublishedSongPage({ offset, limit: 48 });
      if (!page) return loadSongs();
      songs.push(...page.songs);
      if (!page.hasMore) return songs;
    }
    return songs;
  } catch { return loadSongs(); }
}
