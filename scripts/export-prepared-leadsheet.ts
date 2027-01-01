import { readFile, writeFile, mkdir, access, realpath } from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import pkg from "@tonejs/midi";
import type { KaraokeArtifactManifest, KaraokeChord } from "../src/karaoke/contracts";
import { buildLeadSheet, DRAFT_NOTICE, type SheetNote } from "../src/learning/leadsheet";
import { suppliedSheetChords, timedSheetLyrics } from "../src/learning/prepared-leadsheet";
const { Midi } = pkg as unknown as typeof import("@tonejs/midi");

export async function exportPreparedLeadSheet(directory: string, option: (name: string) => string | undefined) {
  const manifestPath = path.join(directory, "manifest.json");
  const original = await readFile(manifestPath, "utf8");
  const manifest = JSON.parse(original) as KaraokeArtifactManifest;
  if (manifest.exports.leadSheetMusicXml || manifest.exports.leadSheetPdf || manifest.leadSheet) throw new Error("Lead sheet already registered; use a new copied review package");
  const title = option("title"), titleEn = option("title-en"), lyricist = option("lyricist");
  if (!title || !titleEn || !lyricist) throw new Error("Prepared mode requires --title, --title-en and --lyricist");
  const local = async (relative: string) => {
    if (/^(?:[a-z]+:|[\\/])/i.test(relative) || relative.includes("\\") || relative.split("/").includes("..")) throw new Error("Expected a local package-relative input");
    const filename = await realpath(path.join(directory, relative));
    const contained = path.relative(await realpath(directory), filename);
    if (contained.startsWith("..") || path.isAbsolute(contained)) throw new Error("Input resolves outside the copied review package");
    return filename;
  };
  // An explicitly selected supplied Suno vocal MIDI takes precedence over an extracted one.
  const relative = option("suno-midi") ?? manifest.exports.lyricsMidi;
  if (!relative) throw new Error("No supplied Suno MIDI or learning-melody-lyrics.mid export; melody source required");
  const midi = new Midi(await readFile(await local(relative)));
  const notes: SheetNote[] = midi.tracks.filter(t => !t.instrument.percussion).flatMap(t => t.notes.map(n => ({ beat: n.ticks / midi.header.ppq, duration: n.durationTicks / midi.header.ppq, midi: n.midi, velocity: n.velocity })));
  if (!notes.length) throw new Error("Selected MIDI has no melody notes");
  const tempos = midi.header.tempos;
  if (tempos.length > 1 && tempos.some(t => Math.abs(t.bpm - tempos[0].bpm) > 0.01)) throw new Error("Changing MIDI tempo requires a manually prepared score");
  const bpm = tempos[0]?.bpm ?? Number(option("bpm"));
  if (!Number.isFinite(bpm) || bpm <= 0) throw new Error("Missing MIDI tempo: provide --bpm=<reviewed quarter-note BPM>");
  if (!tempos.length) { midi.header.tempos = [{ ticks: 0, bpm }]; midi.header.update(); }
  const signatures = midi.header.timeSignatures;
  if (signatures.some(s => s.timeSignature.join("/") !== signatures[0].timeSignature.join("/"))) throw new Error("Changing MIDI metre requires a manually prepared score");
  const override = option("meter")?.match(/^(\d+)\/(2|4|8|16)$/);
  if (option("meter") && !override) throw new Error("--meter must be a fraction such as 4/4 or 6/8");
  const meter = override ? [Number(override[1]), Number(override[2])] as [number, number] : signatures[0]?.timeSignature as [number, number] | undefined;
  if (!meter || !Number.isInteger(meter[0]) || meter[0] <= 0 || meter[0] > 32) throw new Error("Missing/invalid MIDI metre: provide --meter=<reviewed metre>");
  const beatAt = (seconds: number) => midi.header.secondsToTicks(seconds) / midi.header.ppq;
  const raw = JSON.parse(await readFile(await local("raw-chords.json"), "utf8")) as { chords: KaraokeChord[] };
  if (!Array.isArray(raw.chords)) throw new Error("raw-chords.json must contain a chords array");
  const result = buildLeadSheet({ title, titleEn, lyricist, notes, accompaniment: [], lyrics: manifest.alignment.authoritativeText, bpm, meter,
    meterSource: override ? "explicit reviewed override" : "MIDI meta-event", timedLyrics: timedSheetLyrics(notes, manifest.alignment, beatAt), suppliedChords: suppliedSheetChords(raw.chords, beatAt) });
  await mkdir(path.join(directory, "exports"), { recursive: true });
  await local("exports");
  const out = path.join(directory, "exports", "lead-sheet");
  try { await access(out); throw new Error("Refusing to replace an existing lead-sheet directory"); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  await mkdir(out, { recursive: true });
  await writeFile(path.join(out, "leadsheet.musicxml"), result.xml, { flag: "wx" });
  await writeFile(path.join(out, "review.json"), JSON.stringify({ ...result.review, melodyFile: relative, melodySource: option("suno-midi") ? "explicit supplied Suno vocal MIDI" : "prepared canonical-clock lyrics MIDI" }, null, 2) + "\n", { flag: "wx" });
  await writeFile(path.join(out, "notes.md"), `# ${title}\n\n${DRAFT_NOTICE}\n\nSupplied syllable intervals and chord labels retained. Review key estimate, quantisation, metre, pickup, melody take identity and all syllables against the recording. Unassigned text stays in review.json. No notes or harmony generated.\n`, { flag: "wx" });
  const render = spawnSync(option("python") ?? "python", [path.join(import.meta.dirname, "render-leadsheet.py"), out, option("musescore") ?? "C:/Program Files/MuseScore 4/bin/MuseScore4.exe"], { stdio: "inherit", windowsHide: true });
  if (render.error) throw render.error;
  if (render.status !== 0) throw new Error("MuseScore rendering failed; manifest unchanged; retain output for review");
  if (await readFile(manifestPath, "utf8") !== original) throw new Error("Manifest changed during rendering; no registration performed");
  await writeFile(`${manifestPath}.before-lead-sheet`, original, { flag: "wx" });
  manifest.exports.leadSheetMusicXml = "./exports/lead-sheet/leadsheet.musicxml";
  manifest.exports.leadSheetPdf = "./exports/lead-sheet/leadsheet_DRAFT.pdf";
  manifest.leadSheet = { status: "review", melodyFile: relative, unassignedSyllables: result.review.unassignedSyllables.length };
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`Local draft: ${out}; ${result.review.assignedSyllables}/${result.review.syllables} supplied syllables. Review required before publication.`);
}
