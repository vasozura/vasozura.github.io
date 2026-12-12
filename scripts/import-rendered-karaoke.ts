/** Local-only adapter. A catalog snapshot contains public song fields, never a server key.
 * pnpm exec tsx scripts/import-rendered-karaoke.ts --catalog=tmp/catalog.json --output=<local packages>
 */
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { copyFile, mkdir, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { manifestFromRenderedTiming, normalizedText, type RenderedTiming } from "../src/karaoke/rendered-timing";
import { planKaraokeUpload } from "./publish-karaoke-artifacts";

const argument = (name: string): string | undefined => process.argv.find(item => item.startsWith(`--${name}=`))?.slice(name.length + 3);
const library = path.resolve(argument("library") ?? "D:/Prog/MusicToVideo/Library");
const output = argument("output");
const catalogFile = argument("catalog");
if (!output || !catalogFile) throw new Error("--catalog=<public catalog JSON> and --output=<local package root> are required.");
const destination = path.resolve(output);
const json = async (file: string) => JSON.parse(await readFile(file, "utf8"));
interface CatalogSong { id: string; slug: string; title_ka: string; title_en: string; lyrics_ka: string | null; lyrics_en: string | null; status: string }
interface Release { title?: string; title_en?: string; audio_original?: string; audio?: string }
const catalog = await json(catalogFile) as CatalogSong[];
const portfolio = await json("public/data/portfolio.json") as { hidden: string[]; order: Record<string, unknown> };
const releasesFolder = path.join(library, "_agent/distrokid/releases");
const releases: Release[] = await Promise.all((await readdir(releasesFolder)).filter(file => file.endsWith(".json")).map(file => json(path.join(releasesFolder, file))));
const sheets = path.join(library, "_agent/sheets");
const sheetEntries = await readdir(sheets, { recursive: true, withFileTypes: true });
const sheetFolders = sheetEntries.filter(entry => entry.isFile() && entry.name === "leadsheet-input.json").map(entry => entry.parentPath);
// v1 timing was rejected by the owner. Never fall back to it on missing v2 media.
const renderRoot = path.join(library, "_agent/karaoke/out_v2");
const mapping = await json(argument("mapping") ?? "docs/karaoke/claude-mapping-2026-12-06.json") as {
  folders: Record<string, { slug: string | null; lyrics?: string; why?: string }>;
};
const libraryPath = (value: string): string => {
  if (!value.startsWith("LIB:")) throw new Error("Rendered audio source must be library-relative.");
  const resolved = path.resolve(library, value.slice(4));
  const relative = path.relative(library, resolved);
  if (relative.startsWith("..") || path.isAbsolute(relative)) throw new Error("Rendered source escapes library.");
  return resolved;
};
const probe = (file: string): number => {
  const result = spawnSync(argument("ffprobe") ?? "ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" });
  const duration = Number(result.stdout?.trim());
  if (result.status !== 0 || !Number.isFinite(duration) || duration <= 0) throw new Error(`Invalid or incomplete media: ${file}`);
  return duration;
};
const exists = async (file: string) => (await stat(file).catch(() => null))?.isFile() ?? false;
const stemRoot = path.join(sheets, ".editor_audio");
const stems = (await Promise.all((await readdir(stemRoot)).map(async name => {
  const file = path.join(stemRoot, name, "no_vocals.wav");
  return await exists(file) ? { name, file, duration: probe(file) } : null;
}))).filter(item => item !== null);
const encode = (source: string, target: string): void => {
  const result = spawnSync(argument("ffmpeg") ?? "ffmpeg", ["-v", "error", "-y", "-i", source, "-vn", "-c:a", "libmp3lame", "-b:a", "192k", target], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(`Audio encode failed: ${result.stderr}`);
};
const sha256 = async (file: string): Promise<string> => {
  const hash = createHash("sha256"); for await (const chunk of createReadStream(file)) hash.update(chunk); return hash.digest("hex");
};
const report: Array<{ folder: string; status: "ready" | "held"; slug?: string; title?: string; reason?: string; warnings?: string[]; sourceSha256?: string; package?: string }> = [];
await mkdir(destination, { recursive: true });
for (const entry of (await readdir(renderRoot, { withFileTypes: true })).filter(item => item.isDirectory())) {
  try {
    const override = mapping.folders[entry.name];
    if (override?.slug === null) throw new Error(`Canonical mapping held: ${override.why ?? "no site row"}`);
    const rendered = path.join(renderRoot, entry.name);
    const vocalTiming = path.join(rendered, "karaoke_vocal.timing.json");
    const minusTiming = path.join(rendered, "karaoke_minus.timing.json");
    const required = ["karaoke_vocal.mp4", "karaoke_minus.mp4", "karaoke_vocal.timing.json", "karaoke_minus.timing.json"];
    if (!(await Promise.all(required.map(file => exists(path.join(rendered, file))))).every(Boolean)) throw new Error("Waiting for both completed MP4s and timing sidecars.");
    const timing = await json(vocalTiming) as RenderedTiming;
    if (JSON.stringify(timing) !== JSON.stringify(await json(minusTiming))) throw new Error("Vocal/minus timing files differ.");
    const folders = sheetFolders.filter(folder => path.basename(folder) === entry.name);
    if (folders.length !== 1) throw new Error("Sheet folder is missing or ambiguous.");
    const meta = await json(path.join(folders[0], "leadsheet-input.json"));
    const names = new Set([entry.name, meta.title ?? "", meta.titleEn ?? ""].map(normalizedText).filter(Boolean));
    const matched = releases.filter(release => [release.title, release.title_en].some(name => name && names.has(normalizedText(name))));
    const audios = new Set<string>();
    for (const release of matched) for (const audio of [release.audio_original, release.audio]) if (audio && await exists(audio)) { audios.add(path.resolve(audio)); break; }
    if (audios.size !== 1) throw new Error("Original release audio is missing or ambiguous.");
    const sources = await json(path.join(rendered, "sources.json")) as { vocal_audio: string; minus_audio: string };
    const original = libraryPath(sources.vocal_audio);
    if (!audios.has(original)) throw new Error("Rendered source differs from original release audio.");
    const duration = probe(original);
    const info = await stat(original, { bigint: true });
    const fingerprint = createHash("sha256").update(`${original}|${info.size}|${info.mtimeNs}`).digest("hex");
    const stem = stems.find(item => item.name === fingerprint);
    if (!stem) throw new Error("No cached stem with this exact source fingerprint; duration alone is not identity.");
    if (libraryPath(sources.minus_audio) !== path.resolve(stem.file)) throw new Error("Rendered stem differs from source fingerprint.");
    const rendererStem = stems.filter(item => Math.abs(item.duration - duration) < .6).sort((a, b) => Math.abs(a.duration - duration) - Math.abs(b.duration - duration))[0];
    if (rendererStem?.name !== stem.name) throw new Error("Renderer's duration-based stem choice differs from the source fingerprint.");
    for (const video of ["karaoke_vocal.mp4", "karaoke_minus.mp4"]) if (Math.abs(probe(path.join(rendered, video)) - duration) > .6) throw new Error("Rendered video/audio durations differ.");
    const matches = catalog.filter(song => song.status === "published" && !portfolio.hidden.includes(song.slug) && [song.title_ka, song.title_en].some(name => name && names.has(normalizedText(name))));
    const preferred = matches.filter(song => song.slug in portfolio.order);
    const songs = override?.slug
      ? catalog.filter(song => song.slug === override.slug && song.status === "published" && !portfolio.hidden.includes(song.slug))
      : preferred.length ? preferred : matches;
    if (songs.length !== 1) throw new Error(`Published song match is ambiguous or absent: ${songs.map(song => song.slug).join(", ")}`);
    const song = songs[0];
    if (override?.slug && !path.basename(original).startsWith(song.slug.split("-").at(-1)! + "__")) throw new Error("Canonical mapping does not match rendered Suno audio id.");
    const reviewLyrics = override?.lyrics ? await readFile(override.lyrics, "utf8") : undefined;
    const lyrics = (reviewLyrics ?? song.lyrics_ka ?? song.lyrics_en ?? "").replace(/\r\n/g, "\n").trim();
    if (!lyrics) throw new Error("Published song has no authoritative lyrics.");
    const checksum = await sha256(original);
    const { manifest, warnings } = manifestFromRenderedTiming(timing, { id: song.id, slug: song.slug, lyrics }, checksum, duration);
    if (reviewLyrics !== undefined && manifest.provenance) {
      const warning = "OWNER REVIEW REQUIRED: lyrics from lead-sheet lyrics.txt; not authoritative published lyrics.";
      warnings.push(warning);
      manifest.provenance.lyricsSource = "lead-sheet lyrics.txt (owner review required)";
      manifest.provenance.notes += " " + warning;
    }
    // A content-addressed package avoids replacing an earlier owner-reviewed package.
    const timingHash = createHash("sha256").update(await readFile(vocalTiming)).digest("hex").slice(0, 12);
    const finalDir = path.join(destination, song.slug, checksum.slice(0, 12) + "-" + timingHash + "-v2-" + createHash("sha256").update(lyrics).digest("hex").slice(0, 12) + (reviewLyrics === undefined ? "" : "-review"));
    if (await exists(path.join(finalDir, "manifest.json"))) {
      for (const file of ["original.mp3", "instrumental.mp3", "rendered-vocal.timing.json", "rendered-minus.timing.json"]) if (!await exists(path.join(finalDir, file))) throw new Error("Existing package is incomplete; retained for inspection.");
      report.push({ folder: entry.name, status: "ready", slug: song.slug, title: timing.title, warnings, sourceSha256: checksum, package: finalDir });
      continue;
    }
    const packageDir = finalDir + `.preparing-${Date.now()}`;
    await mkdir(packageDir, { recursive: true });
    encode(original, path.join(packageDir, "original.mp3")); encode(stem.file, path.join(packageDir, "instrumental.mp3"));
    for (const audio of ["original.mp3", "instrumental.mp3"]) if (Math.abs(probe(path.join(packageDir, audio)) - duration) > .1) throw new Error("Packaged audio lost timeline duration.");
    await copyFile(vocalTiming, path.join(packageDir, "rendered-vocal.timing.json"));
    await copyFile(minusTiming, path.join(packageDir, "rendered-minus.timing.json"));
    await writeFile(path.join(packageDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
    await writeFile(path.join(packageDir, "upload-plan.json"), JSON.stringify(planKaraokeUpload(manifest), null, 2) + "\n");
    await writeFile(path.join(packageDir, "sources.json"), JSON.stringify({ original, instrumental: stem.file, fingerprint, vocalTiming, minusTiming, originalSha256: checksum, timingSha256: await sha256(vocalTiming), timingVersion: "v2", lyricsSource: override?.lyrics ?? "published catalog", ownerReviewRequired: true, warnings }, null, 2) + "\n");
    // The owner runs this from the same existing upload workflow; this run never executes it.
    const launcher = `@echo off\r\ncd /d "${process.cwd()}"\r\ncall pnpm.cmd publish:karaoke -- --input="${finalDir}" --dry-run\r\nif errorlevel 1 goto end\r\nset /p KARAOKE_APPROVAL=Publish this karaoke package using your owner-managed credential environment? Type yes: \r\nif /I "%KARAOKE_APPROVAL%"=="yes" call pnpm.cmd publish:karaoke -- --input="${finalDir}"\r\n:end\r\npause\r\n`;
    await writeFile(path.join(packageDir, "UPLOAD_AFTER_REVIEW.bat"), launcher);
    await rename(packageDir, finalDir);
    report.push({ folder: entry.name, status: "ready", slug: song.slug, title: timing.title, warnings, sourceSha256: checksum, package: finalDir });
  } catch (error) { report.push({ folder: entry.name, status: "held", reason: error instanceof Error ? error.message : String(error) }); }
}
await writeFile(path.join(destination, "index.json"), JSON.stringify({ generatedAt: new Date().toISOString(), report }, null, 2) + "\n");
await writeFile(path.join(destination, "README.md"), "# კარაოკე — ადგილობრივი პაკეტები\n\nვერაფერი აიტვირთა. მოსმენა და ადამიანის შემოწმება საჭიროა. Ready = ტექნიკურად მომზადებულია; არა დამტკიცებული.\n\n" + report.map(row => `- ${row.status}: ${row.title ?? row.folder} — ${row.slug ?? row.reason}${row.package ? ` — ${row.package}` : ""}${row.warnings?.length ? ` (${row.warnings.length} timing text warnings)` : ""}`).join("\n") + "\n");
console.log(JSON.stringify(report, null, 2));
