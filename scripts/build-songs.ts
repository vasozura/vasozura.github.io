// Writes a crawlable page for every published song: dist/song/<slug>/index.html,
// plus dist/song-sitemap.xml. Runs after `vite build` and build-poetry.ts.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { renderHeader } from "../src/components/header";
import { renderFooter } from "../src/components/footer";
import { renderSongDetail } from "../src/components/song-detail";
import { appleMusicUrlFor, parsePortfolio, releaseCoverFor, spotifyUrlFor, usePortfolio, clipFor, youtubeFor } from "../src/data/portfolio";
import { songFromRow, songSelect, type SongRow } from "../src/data/song-row";
import { matchPoem, poetryUrl, recordings, type Poet, type PoetryCatalog } from "../src/poetry/catalog";
import { songDescription, songJsonLd, songPageTitle, songUrl, songVideoJsonLd, siteName, siteOrigin } from "../src/songs/seo";
import { escapeHtml as e } from "../src/utils/escape-html";
import type { Song } from "../src/types/song";
import { collectKaraoke } from "../src/karaoke/catalog";
import { renderKaraokeCatalog } from "../src/karaoke/catalog-page";

async function loadSongs(): Promise<Song[]> {
  const url = process.env.VITE_SUPABASE_URL?.trim();
  const key = process.env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !key || !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) {
    console.log("Songs: Supabase is not configured, using public/data/demo-songs.json.");
    return JSON.parse(await readFile("public/data/demo-songs.json", "utf8")) as Song[];
  }
  const rows: SongRow[] = [];
  for (let offset = 0; offset < 10_000; offset += 500) {
    const query = new URLSearchParams({ select: `${songSelect},learning_mapping`, status: "eq.published", order: "published_at.desc.nullslast,id.asc", limit: "500", offset: String(offset) });
    const response = await fetch(`${url}/rest/v1/songs?${query}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!response.ok) throw new Error(`Songs: Supabase answered ${response.status} ${response.statusText}.`);
    const page = await response.json() as SongRow[];
    rows.push(...page);
    if (page.length < 500) break;
  }
  return rows.map(row => ({ ...songFromRow(row), learningMapping: row.learning_mapping as Record<string, unknown> }));
}

async function loadPoetry(): Promise<PoetryCatalog> {
  let index: Poet[] = [];
  try { index = JSON.parse(await readFile("public/data/poetry/poets.json", "utf8")); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  return { poets: await Promise.all(index.map(async poet => JSON.parse(await readFile(`public/data/poetry/${poet.slug}.json`, "utf8")) as Poet)), overrides: JSON.parse(await readFile("public/data/poetry-overrides.json", "utf8")) };
}

const portfolio = parsePortfolio(JSON.parse(await readFile("public/data/portfolio.json", "utf8")));
usePortfolio(portfolio);
const poetry = await loadPoetry();
const allSongs = await loadSongs();
const seen = new Set<string>();
const songs = allSongs.filter(song => {
  if (song.publicationStatus !== "published" || !song.slug || portfolio.hidden.includes(song.slug) || seen.has(song.slug)) return false;
  if (song.slug.includes("/") || song.slug.startsWith(".")) return false;
  seen.add(song.slug);
  return true;
}).map(song => song.youtubeVideoId ? song : { ...song, youtubeVideoId: clipFor(song.slug, song.title.ka)?.id ?? null });
const template = await readFile("dist/index.html", "utf8");
const karaokeCatalog = await collectKaraoke(songs, portfolio);
const karaokeTitle = "კარაოკე | Zura Alexandria";
const karaokeDescription = "ქართული სიმღერები ვოკალით და მინუსით — Zura Alexandria.";
const karaokeCanonical = siteOrigin + "/karaoke/";
const karaokeHtml = template
  .replace(/<title>[\s\S]*?<\/title>/g, "")
  .replace(/<meta\s+(?:name="(?:description|twitter:[^"]+)"|property="og:[^"]+")[\s\S]*?>/g, "")
  .replace(/<link rel="canonical"[^>]*>/g, "")
  .replace("</head>", `<title>${karaokeTitle}</title><meta name="description" content="${karaokeDescription}"><link rel="canonical" href="${karaokeCanonical}"><meta property="og:type" content="website"><meta property="og:site_name" content="Zura Alexandria"><meta property="og:title" content="${karaokeTitle}"><meta property="og:description" content="${karaokeDescription}"><meta property="og:url" content="${karaokeCanonical}"><meta property="og:image" content="${siteOrigin}/assets/zura-hero.jpg"><meta name="twitter:card" content="summary_large_image"></head>`)
  .replace(/<div id="app">[\s\S]*?<\/div>/, () => `<div id="app">${renderHeader("ka").replaceAll('href="#', 'href="/#')}${renderKaraokeCatalog(karaokeCatalog.entries, "ka", "ready", karaokeCatalog.unavailable).replace('<main ', '<main data-karaoke-prerendered="true" ')}${renderFooter("ka").replaceAll('href="#', 'href="/#')}</div>`);
await mkdir("dist/karaoke", { recursive: true });
await writeFile("dist/karaoke/index.html", karaokeHtml);
console.log(`Karaoke: ${karaokeCatalog.entries.length} listed songs; ${karaokeCatalog.unavailable} unavailable manifests.`);
const toRootAnchors = (html: string): string => html.replaceAll('href="#', 'href="/#');
const absolute = (value: string | null | undefined): string | null => value ? new URL(value, siteOrigin).href : null;
const sitemap: string[] = [];
let videos = 0;

for (const song of songs) {
  const recording = recordings([song], portfolio).find(record => record.slug === song.slug);
  const match = recording ? matchPoem(recording, poetry) : null;
  const poemUrl = match ? poetryUrl(match.poet.slug, match.poem.slug) : null;
  const cover = absolute(song.coverUrl ?? releaseCoverFor(song.slug, "large") ?? (song.youtubeVideoId ? `https://i.ytimg.com/vi/${song.youtubeVideoId}/hqdefault.jpg` : "/assets/zura-hero.jpg"));
  const title = songPageTitle(song);
  const description = songDescription(song);
  const canonical = songUrl(song.slug);
  const { "@context": context, ...recordingLd } = songJsonLd(song, { cover, spotify: spotifyUrlFor(song.slug), apple: appleMusicUrlFor(song.slug), poemUrl: poemUrl ? siteOrigin + poemUrl : null });
  const written = portfolio.videos.find(video => video.id === song.youtubeVideoId)?.written ?? portfolio.youtube?.find(video => video.id === song.youtubeVideoId)?.published ?? null;
  const videoLd = songVideoJsonLd(song, written);
  if (videoLd) videos++;
  const jsonLd = { "@context": context, "@graph": [recordingLd, ...(videoLd ? [videoLd] : [])] };
  const head = `<title>${e(title)}</title><meta name="description" content="${e(description)}"><link rel="canonical" href="${e(canonical)}"><meta property="og:type" content="music.song"><meta property="og:site_name" content="${siteName}"><meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(description)}"><meta property="og:url" content="${e(canonical)}"><meta property="og:image" content="${e(cover ?? "")}"><meta property="og:locale" content="ka_GE"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${e(title)}"><meta name="twitter:description" content="${e(description)}"><meta name="twitter:image" content="${e(cover ?? "")}"><script type="application/ld+json">${JSON.stringify(jsonLd).replaceAll("<", "\\u003c")}</script>`;
  const poemLink = match ? `<p class="poetry-song-link"><a href="${poemUrl}">ლექსი და პოეტი: ${e(match.poem.title)} · ${e(match.poet.name.ka)}</a></p>` : "";
  const detail = renderSongDetail(song, "ka").replace(/<\/main>\s*$/, `${poemLink}</main>`);
  const html = template
    .replace(/<title>[\s\S]*?<\/title>/g, "")
    .replace(/<meta\s+(?:name="(?:description|twitter:[^"]+)"|property="og:[^"]+")[\s\S]*?>/g, "")
    .replace(/<link rel="canonical"[^>]*>/g, "")
    .replace("</head>", head + "</head>")
    .replace(/<div id="app">[\s\S]*?<\/div>/, `<div id="app">${toRootAnchors(renderHeader("ka"))}${toRootAnchors(detail)}${toRootAnchors(renderFooter("ka"))}</div>`);
  const folder = `dist/song/${song.slug}`;
  await mkdir(folder, { recursive: true });
  await writeFile(`${folder}/index.html`, html);
  const lastmod = (song.updatedAt ?? song.publicationDate ?? "").slice(0, 10);
  sitemap.push(`<url><loc>${e(canonical)}</loc>${/^\d{4}-\d{2}-\d{2}$/.test(lastmod) ? `<lastmod>${lastmod}</lastmod>` : ""}</url>`);
}

const songKeys = new Set(songs.flatMap(song => [song.title.ka ?? ""]).map(title => title.normalize("NFC").toLocaleLowerCase("ka").replace(/[^\p{L}\p{N}]/gu, "")));
const unmatched = (portfolio.youtube ?? []).filter(video => !songKeys.has(video.title.normalize("NFC").toLocaleLowerCase("ka").replace(/[^\p{L}\p{N}]/gu, "")));
const karaokePages = songs.filter(song => youtubeFor(song.title.ka, "karaoke").length || youtubeFor(song.title.ka, "lyrics").length).length;
console.log(`YouTube: ${karaokePages} song pages with karaoke links; ${unmatched.length} exported videos match no song: ${[...new Set(unmatched.map(video => video.title))].join(" · ")}`);
await writeFile("dist/song-sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemap.join("")}</urlset>`);
console.log(`Songs: ${songs.length} static pages, ${videos} with a video${songs[0] ? `, e.g. ${songUrl(songs[0].slug)}` : ""}.`);
