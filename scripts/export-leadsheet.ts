import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import pkg from "@tonejs/midi";
import { exportPreparedLeadSheet } from "./export-prepared-leadsheet";
import { buildLeadSheet, DRAFT_NOTICE, type SheetNote } from "../src/learning/leadsheet";
const { Midi } = pkg as unknown as typeof import("@tonejs/midi");

// Explicit local source manifests avoid guessing between alternate takes in the archive.
const args=process.argv.slice(2).filter(a=>a!=="--");
const option=(name:string)=>args.find(a=>a.startsWith(`--${name}=`))?.slice(name.length+3);
const directory=option("input");
if(!directory)throw new Error("Usage: pnpm export:leadsheet -- --input=<folder with leadsheet-input.json> [--musescore=<exe>] [--python=<exe>]");
const dir=path.resolve(directory);
if (!await fs.access(path.join(dir,"leadsheet-input.json")).then(()=>true,()=>false)) {
  await exportPreparedLeadSheet(dir, option);
} else {
const config=JSON.parse(await fs.readFile(path.join(dir,"leadsheet-input.json"),"utf8")) as { title:string;titleEn:string;lyricist:string;melodyMidi:string;accompanimentMidis:string[];lyricsFile:string;meter?:[number,number] };
const readMidi=async(p:string)=>new Midi(await fs.readFile(path.resolve(dir,p)));
const melody=await readMidi(config.melodyMidi);
const convert=(m:InstanceType<typeof Midi>):SheetNote[]=>m.tracks.filter(t=>!t.instrument.percussion).flatMap(t=>t.notes.map(n=>({beat:n.ticks/m.header.ppq,duration:n.durationTicks/m.header.ppq,midi:n.midi,velocity:n.velocity})));
const instruments=await Promise.all(config.accompanimentMidis.map(readMidi));
const tempos=melody.header.tempos.map(t=>t.bpm).sort((a,b)=>a-b);
const signatures=melody.header.timeSignatures;
if(signatures.length>1 && signatures.some(s=>s.timeSignature.join('/')!==signatures[0].timeSignature.join('/')))throw new Error("Changing metre requires a manually prepared score");
const meter=config.meter ?? signatures[0]?.timeSignature as [number,number] | undefined;
// Missing metre cannot be recovered reliably from melody alone: explicit provisional 4/4.
const result=buildLeadSheet({ title:config.title,titleEn:config.titleEn,lyricist:config.lyricist,notes:convert(melody),accompaniment:instruments.flatMap(convert),lyrics:await fs.readFile(path.resolve(dir,config.lyricsFile),"utf8"),bpm:tempos[Math.floor(tempos.length/2)]??120,meter:meter??[4,4],meterSource:config.meter?"source-manifest override":meter?"MIDI meta-event":"provisional 4/4; MIDI has no metre event" });
// Never replace an existing draft or a composer's corrected file.
for(const name of ["leadsheet.musicxml","leadsheet.mscz","leadsheet_DRAFT.pdf","notes.md","review.json"]) {
  try{await fs.access(path.join(dir,name));throw new Error(`Refusing to overwrite ${name}; use a new output folder`);}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw e;}
}
await fs.writeFile(path.join(dir,"leadsheet.musicxml"),result.xml,{flag:"wx"});
await fs.writeFile(path.join(dir,"review.json"),JSON.stringify(result.review,null,2)+"\n",{flag:"wx"});
await fs.writeFile(path.join(dir,"notes.md"),`# ${config.title} — DRAFT\n\n${DRAFT_NOTICE}\n\nLyrics: ${config.lyricist} · Music: Zura Alexandria\n© 2026 Zura Alexandria\n\n- Key estimate: ${result.review.key}; median MIDI tempo ${result.review.bpm.toFixed(2)} BPM. Tempo-map fluctuations simplified for printed notation.\n- Metre: ${result.review.meter.join('/')} (${result.review.meterSource}). Confirm by listening, including compound metre and pickup.\n- Quantisation: straight sixteenth-note grid; review triplets, ornaments and these bars: ${result.review.uncertainBars.join(', ')}.\n- Vocal MIDI attacks: ${result.review.sourceNotes}; monophonic attacks: ${result.review.melodyNotes}; simultaneous alternatives omitted: ${result.review.discardedSimultaneousAttacks}. Check every omitted/overlapping voice against the recording.\n- Lyrics: ${result.review.assignedSyllables}/${result.review.syllables} syllables provisionally allocated in order. This is NOT audio alignment. Correct every syllable, consonant boundary, melisma and repeated phrase by listening. Unassigned syllables are retained in review.json; no notes were invented to fit them.\n- Chords: ${result.review.chordCount} duration-weighted triad/seventh estimates from instrument MIDIs, two windows per bar; confirm roots, quality, changes, and empty windows.\n- Pickup: first vocal attack at MIDI beat ${result.review.firstVocalBeat}; complete bar grid from tick zero, not an asserted pickup.\n- Repeats: full expanded MIDI form, no repeat signs inferred. Confirm intro/outro and section order.\n- Keep the DRAFT footer until the composer has corrected melody, metre, key, chords and lyric alignment by hand. Export final separately as leadsheet_FINAL.pdf.\n`,{flag:"wx"});
const python=option("python")??"python";
{
  const render=spawnSync(python,["scripts/render-leadsheet.py",dir,option("musescore")??"C:/Program Files/MuseScore 4/bin/MuseScore4.exe"],{stdio:"inherit",windowsHide:true});
  if(render.status!==0)throw new Error(`MuseScore rendering failed: ${render.status}`);
}
console.log(JSON.stringify(result.review));
}
