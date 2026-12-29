/** Local-only repair: map editor timing to a public song snapshot; never upload. */
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { manifestFromRenderedTiming, normalizedText, type RenderedTiming } from "../src/karaoke/rendered-timing";
import type { KaraokeArtifactManifest } from "../src/karaoke/contracts";
import { planKaraokeUpload } from "./publish-karaoke-artifacts";

interface PublicSong { id: string; slug: string; status: string; lyrics_ka: string | null }
export function repairRenderedManifest(previous: KaraokeArtifactManifest, timing: RenderedTiming, song: PublicSong) {
  if (song.id !== previous.songId || song.slug !== previous.slug || song.status !== "published") throw new Error("Published song identity differs from the package.");
  const lyrics = song.lyrics_ka?.replace(/\r\n/g, "\n").trim();
  if (!lyrics) throw new Error("Authoritative Georgian lyrics are missing.");
  const canonical = lyrics.split("\n").map((text, index) => ({ text, lineNumber: index + 1, key: normalizedText(text) })).filter(line => line.key);
  const mapping = timing.lines.map((line, index) => {
    const matches = canonical.filter(candidate => candidate.key === normalizedText(line.text));
    if (!matches.length) throw new Error(`Editor line ${index + 1} has no authoritative lyric match; manual review required.`);
    return { editorLine: index + 1, authoritativeLines: matches.map(match => match.lineNumber) };
  });
  if (canonical.some(line => !mapping.some(row => row.authoritativeLines.includes(line.lineNumber)))) throw new Error("Authoritative lyric lines are absent from editor timing; manual review required.");
  const duration = previous.timeline?.canonicalDurationSeconds;
  if (!duration) throw new Error("Existing package has no canonical duration.");
  const result = manifestFromRenderedTiming(timing, { id: song.id, slug: song.slug, lyrics }, previous.sourceAudioSha256, duration);
  result.manifest.provenance!.notes += " Authoritative text from published songs.lyrics_ka snapshot. Editor clock and performance repeats preserved; normalized exact-line mapping in lyric-line-map.json. Listening review required.";
  return { ...result, mapping };
}

async function main() {
  const arg = (name: string) => process.argv.find(item => item.startsWith(`--${name}=`))?.slice(name.length + 3);
  const input = arg("input"), editor = arg("timing"), catalog = arg("catalog"), output = arg("output");
  if (!input || !editor || !catalog || !output) throw new Error("--input, --timing, --catalog and a NEW --output directory are required.");
  const previous = JSON.parse(await readFile(path.join(input, "manifest.json"), "utf8")) as KaraokeArtifactManifest;
  const timingBytes = await readFile(editor);
  const timing = JSON.parse(timingBytes.toString("utf8")) as RenderedTiming;
  const songs = JSON.parse(await readFile(catalog, "utf8")) as PublicSong[];
  const matches = songs.filter(song => song.id === previous.songId && song.slug === previous.slug);
  if (matches.length !== 1) throw new Error("Expected exactly one authoritative song snapshot.");
  const result = repairRenderedManifest(previous, timing, matches[0]);
  // Only accept the existing rendered adapter's two local audio tracks.
  if (previous.audio.originalUrl !== "./original.mp3" || previous.audio.instrumentalUrl !== "./instrumental.mp3" || previous.audio.vocalUrl) throw new Error("Unexpected audio layout.");
  const audio = await Promise.all(["original.mp3", "instrumental.mp3"].map(file => readFile(path.join(input, file))));
  await mkdir(output); // Refuse to replace an earlier package.
  for (const file of ["original.mp3", "instrumental.mp3"]) await copyFile(path.join(input, file), path.join(output, file));
  for (const file of ["rendered-vocal.timing.json", "rendered-minus.timing.json"]) await writeFile(path.join(output, file), timingBytes);
  const json = async (file: string, value: unknown) => writeFile(path.join(output, file), JSON.stringify(value, null, 2) + "\n");
  const sha = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
  await json("manifest.json", result.manifest);
  await json("upload-plan.json", planKaraokeUpload(result.manifest));
  await json("lyric-line-map.json", result.mapping);
  await json("sources.json", { previousPackage: path.resolve(input), editorTiming: path.resolve(editor), timingSha256: sha(timingBytes), authoritativeLyricsSha256: sha(result.manifest.alignment.authoritativeText), originalMp3Sha256: sha(audio[0]), instrumentalMp3Sha256: sha(audio[1]), timingVersion: "v2-editor", ownerReviewRequired: true, warnings: result.warnings });
  console.log(JSON.stringify({ output, lines: result.mapping.length, warnings: result.warnings }));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch(error => { console.error(error instanceof Error ? error.message : "Repair failed"); process.exitCode = 1; });
