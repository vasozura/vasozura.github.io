/** Conservative, editable draft notation. Inferred decisions remain review items. */
export interface SheetNote { beat: number; duration: number; midi: number; velocity: number }
export interface Syllable { text: string; syllabic: "single" | "begin" | "middle" | "end" }
export const DRAFT_NOTICE = "DRAFT — to be corrected by the composer";
const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const snap = (n: number): number => Math.round(n * 4) / 4;

export function quantizeMelody(input: SheetNote[]): { notes: SheetNote[]; uncertainBeats: number[]; discarded: number } {
  const groups = new Map<number, SheetNote[]>();
  for (const n of input) {
    if (![n.beat, n.duration, n.midi, n.velocity].every(Number.isFinite) || n.beat < 0 || n.duration <= 0 || !Number.isInteger(n.midi) || n.midi < 0 || n.midi > 127) throw new Error("Invalid MIDI note");
    const b = snap(n.beat); groups.set(b, [...(groups.get(b) ?? []), n]);
  }
  const uncertainBeats: number[] = [];
  const notes = [...groups].sort(([a], [b]) => a - b).map(([beat, group]) => {
    // Suno can split the same vocal into several tracks. Keep one attack, log ambiguity.
    const source = [...group].sort((a, b) => b.velocity - a.velocity || b.duration - a.duration)[0];
    const duration = Math.max(0.25, snap(source.beat + source.duration) - beat);
    if (group.length > 1 || Math.abs(beat - source.beat) > 0.08 || Math.abs(duration - source.duration) > 0.08) uncertainBeats.push(beat);
    return { ...source, beat, duration };
  });
  notes.forEach((n, i) => {
    const next = notes[i + 1];
    if (next && n.beat + n.duration > next.beat) { uncertainBeats.push(n.beat); n.duration = next.beat - n.beat; }
  });
  return { notes, uncertainBeats: [...new Set(uncertainBeats)], discarded: input.length - notes.length };
}

/** A mechanical vowel-nucleus split, deliberately not a Georgian linguistic authority. */
export function syllabifyLyrics(text: string): Syllable[] {
  return (text.replace(/\[[^\]]*\]/g, " ").match(/[ა-ჰA-Za-z]+/gu) ?? []).flatMap(word => {
    const vowels = [...word.matchAll(/[აეიოუaeiouy]/giu)].map(m => m.index!);
    const pieces: string[] = []; let from = 0;
    for (let i = 1; i < vowels.length; i++) {
      const cut = Math.max(vowels[i - 1] + 1, vowels[i] - 1);
      pieces.push(word.slice(from, cut)); from = cut;
    }
    pieces.push(word.slice(from));
    return pieces.map((text, i) => ({ text, syllabic: pieces.length === 1 ? "single" as const : i === 0 ? "begin" as const : i === pieces.length - 1 ? "end" as const : "middle" as const }));
  });
}

export function assignSyllables(notes: SheetNote[], syllables: Syllable[]): { mapping: Map<number, Syllable>; unassigned: Syllable[] } {
  const mapping = new Map<number, Syllable>();
  const count = Math.min(notes.length, syllables.length);
  for (let i = 0; i < count; i++) mapping.set(Math.floor(i * notes.length / count), syllables[i]);
  return { mapping, unassigned: syllables.slice(count) };
}

const names = ["C", "D-", "D", "E-", "E", "F", "G-", "G", "A-", "A", "B-", "B"];
export function inferKey(notes: SheetNote[]): { tonic: number; mode: "major" | "minor"; fifths: number } {
  const weights = Array<number>(12).fill(0);
  notes.forEach(n => weights[n.midi % 12] += n.duration);
  const profiles = { major: [6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88], minor: [6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17] };
  let best = { tonic: 0, mode: "major" as "major" | "minor", fifths: 0 }, score = -Infinity;
  const wMean = weights.reduce((a,b)=>a+b,0)/12;
  for (const mode of ["major", "minor"] as const) for (let tonic=0; tonic<12; tonic++) {
    const profile = profiles[mode], mean = profile.reduce((a,b)=>a+b,0)/12;
    const own = weights.reduce((sum, w, pc) => sum + (w-wMean)*(profile[(pc-tonic+12)%12]-mean),0);
    if (own>score) { score=own; const relative = mode === "minor" ? (tonic+3)%12 : tonic; best={tonic, mode, fifths:[0,-5,2,-3,4,-1,-6,1,-4,3,-2,5][relative]}; }
  }
  return best;
}

export interface SheetChord { beat: number; root: number; kind: string; label: string }
export function inferChords(notes: SheetNote[], end: number, bar: number): SheetChord[] {
  const chords: SheetChord[] = [];
  const templates: Array<[string, string, number[]]> = [["major","",[0,4,7]],["minor","m",[0,3,7]],["dominant","7",[0,4,7,10]],["major-seventh","maj7",[0,4,7,11]],["minor-seventh","m7",[0,3,7,10]]];
  const window = bar/2;
  for (let beat=0; beat<end; beat+=window) {
    const weights=Array<number>(12).fill(0);
    notes.forEach(n => { const overlap=Math.min(beat+window,n.beat+n.duration)-Math.max(beat,n.beat); if(overlap>0) weights[n.midi%12]+=overlap*(n.midi<55?1.5:1); });
    if (!weights.some(w=>w>0)) continue;
    let best: SheetChord | undefined, score=-Infinity;
    for(let root=0;root<12;root++) for(const [kind,suffix,pcs] of templates) {
      // Do not invent a seventh or third absent from the MIDI evidence.
      if(!pcs.every(pc=>weights[(root+pc)%12]>0)) continue;
      const own=weights.reduce((s,w,pc)=>s+w*(pcs.includes((pc-root+12)%12)?1:-1.5),0)-0.15*(pcs.length-3);
      if(own>score) {score=own;best={beat,root,kind,label:names[root].replace('-','b')+suffix};}
    }
    if(best) chords.push(best);
  }
  return chords;
}

const durations: Array<[number,string,boolean]> = [[16,"whole",false],[12,"half",true],[8,"half",false],[6,"quarter",true],[4,"quarter",false],[3,"eighth",true],[2,"eighth",false],[1,"16th",false]];
const flatPitches = [["C",0],["D",-1],["D",0],["E",-1],["E",0],["F",0],["G",-1],["G",0],["A",-1],["A",0],["B",-1],["B",0]] as const;
const sharpPitches = [["C",0],["C",1],["D",0],["D",1],["E",0],["F",0],["F",1],["G",0],["G",1],["A",0],["A",1],["B",0]] as const;
export interface LeadSheetInput { title: string; titleEn: string; lyricist: string; notes: SheetNote[]; accompaniment: SheetNote[]; lyrics: string; bpm: number; meter: [number,number]; meterSource: string;
  timedLyrics?: { mapping: Map<number, Syllable>; unassigned: Syllable[]; total: number };
  suppliedChords?: SheetChord[];
}

export function buildLeadSheet(input: LeadSheetInput) {
  if (!input.notes.length || !Number.isFinite(input.bpm) || input.bpm<=0 || !input.meter.every(Number.isFinite) || input.meter[0]<=0 || ![2,4,8,16].includes(input.meter[1])) throw new Error("Invalid or empty lead sheet");
  const quantized=quantizeMelody(input.notes), notes=quantized.notes;
  const bar=input.meter[0]*4/input.meter[1], barUnits=bar*4;
  const end=Math.max(...notes.map(n=>n.beat+n.duration));
  const key=inferKey([...input.accompaniment,...notes]);
  const syllables=syllabifyLyrics(input.lyrics), lyrics=input.timedLyrics ?? assignSyllables(notes,syllables);
  const chords=input.suppliedChords ?? inferChords(input.accompaniment,end,bar);
  const pitchTable=key.fifths<0?flatPitches:sharpPitches;
  const pitch=(midi:number)=>{const [step,alter]=pitchTable[midi%12];return `<pitch><step>${step}</step>${alter?`<alter>${alter}</alter>`:""}<octave>${Math.floor(midi/12)-1}</octave></pitch>`;};
  let cursor=0, noteIndex=0; const measures:string[]=[];
  for(let measure=0;measure<Math.ceil(end/bar);measure++) {
    const start=measure*barUnits, finish=start+barUnits;
    let xml=measure===0?`<attributes><divisions>4</divisions><key><fifths>${key.fifths}</fifths><mode>${key.mode}</mode></key><time><beats>${input.meter[0]}</beats><beat-type>${input.meter[1]}</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes><direction placement="above"><direction-type><words font-size="9">${esc(DRAFT_NOTICE)}</words></direction-type></direction><direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${Math.round(input.bpm)}</per-minute></metronome></direction-type><sound tempo="${input.bpm.toFixed(3)}"/></direction>`:"";
    // Timed harmonies use offsets; they do not move the MusicXML voice cursor.
    for(const c of chords.filter(c=>c.beat>=start/4 && c.beat<finish/4)) {
      const [step,alter]=pitchTable[c.root];
      xml+=`<harmony><root><root-step>${step}</root-step>${alter?`<root-alter>${alter}</root-alter>`:""}</root><kind>${c.kind}</kind><offset>${Math.round(c.beat*4-start)}</offset></harmony>`;
    }
    cursor=start;
    while(cursor<finish) {
      while(noteIndex<notes.length && (notes[noteIndex].beat+notes[noteIndex].duration)*4<=cursor)noteIndex++;
      const n=notes[noteIndex]; const active=n && n.beat*4<=cursor;
      const stop=active?Math.min(finish,Math.round((n.beat+n.duration)*4)):Math.min(finish,n?Math.round(n.beat*4):finish);
      const remaining=stop-cursor;
      if(remaining<=0)throw new Error("Non-progressing score cursor");
      // Split at beat boundaries before choosing printable durations.
      const boundary=cursor%4 ? 4-cursor%4 : remaining;
      const length=Math.min(remaining,boundary);
      const [units,type,dotted]=durations.find(([units])=>units<=length)!;
      const tiedIn=active && cursor>n.beat*4, tiedOut=active && cursor+units<(n.beat+n.duration)*4;
      const syllable=active && !tiedIn?lyrics.mapping.get(noteIndex):undefined;
      const ties=`${tiedIn?'<tie type="stop"/>':""}${tiedOut?'<tie type="start"/>':""}`;
      xml+=`<note>${active?pitch(n.midi):"<rest/>"}<duration>${units}</duration>${ties}<type>${type}</type>${dotted?"<dot/>":""}${tiedIn||tiedOut?`<notations>${tiedIn?'<tied type="stop"/>':""}${tiedOut?'<tied type="start"/>':""}</notations>`:""}${syllable?`<lyric number="1"><syllabic>${syllable.syllabic}</syllabic><text>${esc(syllable.text)}</text></lyric>`:""}</note>`;
      cursor+=units;
    }
    measures.push(`<measure number="${measure+1}">${xml}</measure>`);
  }
  const title=`${input.title} (${input.titleEn})`;
  const xml=`<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n<score-partwise version="4.0"><work><work-title>${esc(title)}</work-title></work><movement-title>${esc(input.title)}\n(${esc(input.titleEn)})</movement-title><identification><creator type="composer">Music: Zura Alexandria</creator><creator type="lyricist">Lyrics: ${esc(input.lyricist)}</creator><rights>© 2026 Zura Alexandria</rights><encoding><software>Zura draft lead-sheet exporter</software></encoding></identification><defaults><scaling><millimeters>7</millimeters><tenths>40</tenths></scaling><word-font font-family="Sylfaen"/><lyric-font font-family="Sylfaen" font-size="11"/></defaults><part-list><score-part id="P1"><part-name>Voice</part-name></score-part></part-list><part id="P1">${measures.join("\n")}</part></score-partwise>`;
  return { xml, review: { status:"review", title, bpm:input.bpm, meter:input.meter, meterSource:input.meterSource, key:`${names[key.tonic]} ${key.mode}`, bars:measures.length, sourceNotes:input.notes.length, melodyNotes:notes.length, discardedSimultaneousAttacks:quantized.discarded, uncertainBars:[...new Set(quantized.uncertainBeats.map(b=>Math.floor(b/bar)+1))], syllables:input.timedLyrics?.total ?? syllables.length, assignedSyllables:lyrics.mapping.size, unassignedSyllables:lyrics.unassigned, chordCount:chords.length, firstVocalBeat:notes[0].beat, lyricAlignment:input.timedLyrics?"supplied timed syllables mapped to quantized attacks; composer review required":"provisional ordinal allocation, not audio aligned", chords:input.suppliedChords?"supplied chord symbols retained; no harmony recognition":"duration-weighted instrument MIDI triad/seventh estimates", pickup:"bar grid starts at MIDI tick zero; pickup requires composer review", repeats:"expanded MIDI form retained; no repeat signs inferred" } };
}
