import { mkdir, readFile, realpath, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

type ObjectValue = Record<string, unknown>;
const object = (value: unknown): ObjectValue => value !== null && typeof value === "object" && !Array.isArray(value) ? value as ObjectValue : {};
const text = (value: unknown): string => typeof value === "string" ? value : "";
const within = (root: string, file: string): boolean => {
  const relative = path.relative(root, file);
  return relative === "" || (!path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(`..${path.sep}`));
};
async function localFile(root: string, file: string): Promise<string> {
  if (!within(root, file)) throw new Error("Path outside package root");
  const resolved = await realpath(file);
  if (!within(root, resolved)) throw new Error("Link outside package root");
  const info = await stat(resolved);
  if (!info.isFile() || !info.size) throw new Error("Missing or empty file");
  return resolved;
}
async function json(file: string): Promise<unknown> {
  if ((await stat(file)).size > 32 * 1024 * 1024) throw new Error("JSON exceeds 32 MiB limit");
  return JSON.parse(await readFile(file, "utf8"));
}
export interface PackageStatus {
  title: string; slug: string; indexedStatus: string;
  karaoke: "files-present" | "incomplete" | "held" | "error";
  score: "files-present" | "incomplete" | "absent" | "unknown";
  scoreReview: string; source: string; errors: string[]; warnings: string[];
}
export interface StatusReport { schema: "zura-karaoke-status/v1"; generatedAt: string; indexGeneratedAt: string; rows: PackageStatus[]; }

/** Offline inventory only: never reads credentials, fetches URLs or modifies a package. */
export async function inspectKaraokePackages(indexFile: string, generatedAt = new Date().toISOString()): Promise<StatusReport> {
  const root = await realpath(path.dirname(path.resolve(indexFile)));
  const index = object(await json(await localFile(root, path.resolve(indexFile))));
  if (!Array.isArray(index.report)) throw new Error("Expected a site_packages index with a report array");
  const rows: PackageStatus[] = [];
  for (const value of index.report) {
    const entry = object(value);
    const row: PackageStatus = {
      title: text(entry.title) || text(entry.folder) || "Unknown", slug: text(entry.slug),
      indexedStatus: text(entry.status) || "unknown", karaoke: "held", score: "unknown",
      scoreReview: "unknown", source: "unknown", errors: [],
      warnings: Array.isArray(entry.warnings) ? entry.warnings.filter((item): item is string => typeof item === "string") : [],
    };
    rows.push(row);
    if (row.indexedStatus !== "ready" || row.slug === "winter") {
      row.warnings.push(row.slug === "winter" ? "Winter: owner hold" : text(entry.reason) || "Index entry is not ready");
      continue;
    }
    try {
      const packagePath = text(entry.package);
      // Never allow an index row to cause network-share access.
      if (!packagePath || /^(?:[a-z]+:\/\/|[\\/]{2})/i.test(packagePath)) throw new Error("Expected a local package path");
      const directory = path.resolve(root, packagePath);
      const manifestFile = await localFile(root, path.join(directory, "manifest.json"));
      const packageRoot = await realpath(directory);
      const manifest = object(await json(manifestFile));
      if (manifest.version !== 1 || !row.slug || manifest.slug !== row.slug) throw new Error("Manifest version or indexed slug mismatch");
      const asset = async (value: unknown, label: string): Promise<boolean> => {
        const url = text(value);
        if (!url) { row.errors.push(`${label}: not supplied`); return false; }
        if (/^[a-z][a-z\d+.-]*:/i.test(url) || /^[\\/]/.test(url) || url.includes("\\")) {
          row.errors.push(`${label}: not a package-relative file (remote assets are not fetched)`); return false;
        }
        try { await localFile(packageRoot, path.resolve(packageRoot, decodeURIComponent(url))); return true; }
        catch { row.errors.push(`${label}: missing, empty or outside package`); return false; }
      };
      const audio = object(manifest.audio);
      const original = await asset(audio.originalUrl, "Original audio");
      const instrumental = await asset(audio.instrumentalUrl, "Instrumental audio");
      const alignment = object(manifest.alignment);
      const lines = Array.isArray(alignment.lines) ? alignment.lines : [];
      const timed = lines.length > 0 && lines.every(value => {
        const line = object(value);
        return typeof line.startSeconds === "number" && Number.isFinite(line.startSeconds) && line.startSeconds >= 0 &&
          typeof line.endSeconds === "number" && Number.isFinite(line.endSeconds) && line.endSeconds > line.startSeconds && !!text(line.text).trim();
      });
      if (!timed) row.errors.push("Lyrics: missing or invalid timed lines");
      row.karaoke = original && instrumental && timed ? "files-present" : "incomplete";
      const exports = object(manifest.exports);
      if (exports.leadSheetMusicXml || exports.leadSheetPdf) {
        const xml = await asset(exports.leadSheetMusicXml, "Score MusicXML");
        const pdf = await asset(exports.leadSheetPdf, "Score PDF");
        row.score = xml && pdf ? "files-present" : "incomplete";
      } else row.score = "absent";
      row.scoreReview = text(object(manifest.leadSheet).status) || "unknown";
      row.source = text(manifest.melodySource) || "unknown";
      row.warnings.push("File inventory only; timing, stem quality, take identity and approval are not certified.");
    } catch (error) {
      row.karaoke = "error";
      row.errors.push(error instanceof Error ? error.message : "Package read failed");
    }
  }
  return { schema: "zura-karaoke-status/v1", generatedAt, indexGeneratedAt: text(index.generatedAt), rows };
}

const escape = (value: string): string => value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
export function statusHtml(report: StatusReport): string {
  const cells = report.rows.map(row => `<tr data-status="${escape(row.karaoke)}"><td>${escape(row.title)}<small>${escape(row.slug)}</small></td><td>${escape(row.karaoke)}</td><td>${escape(row.score)}<small>${escape(row.scoreReview)}</small></td><td>${escape(row.source)}</td><td>${[...row.errors, ...row.warnings].map(escape).join("<br>")}</td></tr>`).join("");
  return `<!doctype html><html lang="ka"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><title>კარაოკეს სტატუსი / Karaoke status</title>
<style>body{font:16px system-ui;margin:24px;color:#eee;background:#171b24}input,select{font:inherit;padding:10px;margin:8px;max-width:90%}table{border-collapse:collapse;width:100%;min-width:720px}th,td{text-align:left;vertical-align:top;padding:12px;border-bottom:1px solid #596170;overflow-wrap:anywhere}small{display:block;color:#c0cad8}main{overflow-x:auto}label{display:inline-block}p{max-width:90ch}td:last-child{min-width:220px}</style>
<h1>კარაოკეს სტატუსი / Karaoke status</h1><p>ლოკალური ფაილების სია — საჭიროა მოსმენა და შემოწმება. Local file inventory; no certification of timing, source identity, musical approval or publication.</p>
<p>Snapshot: ${escape(report.generatedAt)} · Index: ${escape(report.indexGeneratedAt || "unknown")} · ${report.rows.length} entries. Includes held entries; this is not the full site catalog. “files-present” means nonempty local files and basic timed-line structure only; “unknown” means not inspected. Score review is the recorded manifest value.</p>
<label>ძიება / Search <input id="search" type="search"></label><label>კარაოკე / Karaoke <select id="status"><option value="">ყველა / All</option><option>files-present</option><option>incomplete</option><option>held</option><option>error</option></select></label><p id="count" role="status"></p>
<main tabindex="0" aria-label="Package status table"><table><thead><tr><th>სიმღერა / Song</th><th>კარაოკე / Karaoke</th><th>ნოტები / Score</th><th>წყარო / Source (recorded)</th><th>შეცდომები / Errors &amp; review</th></tr></thead><tbody>${cells}</tbody></table></main>
<script>const search=document.getElementById('search'),status=document.getElementById('status'),rows=[...document.querySelectorAll('tbody tr')];function filter(){let count=0;for(const row of rows){row.hidden=!!((status.value&&row.dataset.status!==status.value)||!row.textContent.toLocaleLowerCase().includes(search.value.toLocaleLowerCase()));if(!row.hidden)count++}document.getElementById('count').textContent=count+' / '+rows.length}search.addEventListener('input',filter);status.addEventListener('change',filter);filter();</script></html>`;
}

export async function writeStatusReport(index: string, output: string): Promise<StatusReport> {
  const inputRoot = await realpath(path.dirname(path.resolve(index)));
  const outputPath = path.join(await realpath(path.dirname(path.resolve(output))), path.basename(output));
  if (within(inputRoot, outputPath)) throw new Error("Report output must be outside the package root");
  const report = await inspectKaraokePackages(index);
  // Exclusive directory creation refuses existing reports and package directories alike.
  await mkdir(output);
  await writeFile(path.join(output, "status.json"), JSON.stringify(report, null, 2) + "\n", { flag: "wx" });
  await writeFile(path.join(output, "index.html"), statusHtml(report), { flag: "wx" });
  return report;
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const args = process.argv.slice(2).filter(value => value !== "--");
  if (args.length !== 2) throw new Error("Usage: pnpm status:karaoke -- <site_packages/index.json> <new-output-directory>");
  const report = await writeStatusReport(args[0], args[1]);
  console.log(JSON.stringify({ entries: report.rows.length, karaoke: report.rows.reduce<Record<string, number>>((counts, row) => { counts[row.karaoke] = (counts[row.karaoke] ?? 0) + 1; return counts; }, {}) }));
}
