import { readFile, writeFile, mkdir, access } from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import type { KaraokeArtifactManifest } from "../src/karaoke/contracts";

// Work only in a copied, local review package. Publishing remains a separate command.
const args = process.argv.slice(2);
const option = (key: string) => args.find(a => a.startsWith(`--${key}=`))?.slice(key.length + 3);
const input = option("input");
const title = option("title");
if (!input || !title) throw new Error("Usage: pnpm export:chords -- --input=<copied prepared package> --title=<title> [--python=<exe>] [--font=<ttf>]");
const directory = path.resolve(input);
const manifestPath = path.join(directory, "manifest.json");
const original = await readFile(manifestPath, "utf8");
const manifest = JSON.parse(original) as KaraokeArtifactManifest;
if (manifest.exports.chordSheetPdf) throw new Error("A chord PDF is already registered; use a new review package");
const relative = manifest.exports.chordedText;
if (!relative || /^(?:[a-z]+:|[\\/])/i.test(relative) || relative.includes("\\") || relative.split("/").includes("..")) {
  throw new Error("A local chordedText export inside the package is required");
}
const output = path.join(directory, "exports", "chord-sheet.pdf");
await mkdir(path.dirname(output), { recursive: true });
try { await access(output); throw new Error("Refusing to replace an existing PDF"); }
catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
const render = spawnSync(option("python") ?? "python", [path.join(import.meta.dirname, "chord-sheet.py"),
  "--input", path.resolve(directory, relative), "--output", output, "--title", title,
  ...(option("font") ? ["--font", option("font")!] : [])], { stdio: "inherit", windowsHide: true });
if (render.error) throw render.error;
if (render.status !== 0) throw new Error(`Chord PDF rendering failed (${render.status}); manifest unchanged`);
if (await readFile(manifestPath, "utf8") !== original) throw new Error("Manifest changed during rendering; PDF left for review, manifest unchanged");
await writeFile(`${manifestPath}.before-chord-sheet`, original, { flag: "wx" });
manifest.exports.chordSheetPdf = "./exports/chord-sheet.pdf";
await writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Local review PDF: ${output}. Review chord anchors/diagrams before the separate owner-approved upload.`);
