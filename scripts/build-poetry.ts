import { parsePoetryDaily } from "../src/poetry/daily";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { renderPoetry } from "../src/poetry/pages";
import { recordings, poetryUrl, matchPoem, type Poet, type PoetryCatalog } from "../src/poetry/catalog";
import { renderHeader } from "../src/components/header";
import { renderFooter } from "../src/components/footer";
import { parsePortfolio } from "../src/data/portfolio";
import { escapeHtml as e } from "../src/utils/escape-html";
import type { Song } from "../src/types/song";

let index: Poet[] = [];
try { index = JSON.parse(await readFile("public/data/poetry/poets.json", "utf8")); }
catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
const catalog: PoetryCatalog = { poets: await Promise.all(index.map(async poet => JSON.parse(await readFile(`public/data/poetry/${poet.slug}.json`, "utf8")) as Poet)), overrides: JSON.parse(await readFile("public/data/poetry-overrides.json", "utf8")) };
try { catalog.daily = parsePoetryDaily(JSON.parse(await readFile("public/data/poetry-daily.json", "utf8"))); } catch { catalog.daily = {}; }
const portfolio = parsePortfolio(JSON.parse(await readFile("public/data/portfolio.json", "utf8")));
const songs: Song[] = JSON.parse(await readFile("public/data/demo-songs.json", "utf8"));
const records = recordings(songs, portfolio);
const template = await readFile("dist/index.html", "utf8");
const paths = ["/poetry/", ...catalog.poets.flatMap(poet => [poetryUrl(poet.slug), ...(poet.poems ?? []).map(poem => poetryUrl(poet.slug, poem.slug))])];
for (const path of paths) {
  const page = renderPoetry(catalog, path, "ka", records);
  const head = `<title>${e(page.title)} — Zura Alexandria</title><meta name="description" content="${e(page.description)}"><link rel="canonical" href="${e(page.canonical)}"><meta property="og:type" content="article"><meta property="og:site_name" content="Zura Alexandria"><meta property="og:title" content="${e(page.title)}"><meta property="og:description" content="${e(page.description)}"><meta property="og:url" content="${e(page.canonical)}"><meta property="og:image" content="${e(page.cover ?? "https://zuraalexandria.com/assets/zura-hero.jpg")}"><meta name="twitter:image" content="${e(page.cover ?? "https://zuraalexandria.com/assets/zura-hero.jpg")}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${e(page.title)}"><meta name="twitter:description" content="${e(page.description)}"><script type="application/ld+json">${JSON.stringify(page.jsonLd).replaceAll("<", "\\u003c")}</script>`;
  const html = template.replace(/<title>[\s\S]*?<\/title>/g, "").replace(/<meta\s+(?:name="(?:description|twitter:[^"]+)"|property="og:[^"]+")[\s\S]*?>/g, "").replace(/<link rel="canonical"[^>]*>/g, "").replace("</head>", head + "</head>").replace(/<div id="app">[\s\S]*?<\/div>/, `<div id="app">${renderHeader("ka").replaceAll('href="#', 'href="/#')}${page.html}${renderFooter("ka")}</div>`);
  const folder = "dist" + decodeURI(path).replace(/\/$/, "");
  await mkdir(folder, { recursive: true });
  await writeFile(folder + "/index.html", html);
}
const sitemap = paths.map(path => `<url><loc>https://zuraalexandria.com${e(path)}</loc></url>`).join("");
await writeFile("dist/poetry-sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${sitemap}</urlset>`);
console.log(`Poetry: ${paths.length} static pages; ${records.filter(record => matchPoem(record, catalog)).length} matched recordings.`);
