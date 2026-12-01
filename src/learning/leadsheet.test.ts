import { describe, expect, it } from "vitest";
import { assignSyllables, buildLeadSheet, inferChords, quantizeMelody, syllabifyLyrics, type SheetNote } from "./leadsheet";
const n=(beat:number,duration=1,midi=60,velocity=0.8):SheetNote=>({beat,duration,midi,velocity});
describe("draft lead-sheet export",()=>{
  it("quantises attacks, retains absolute intro timing, and resolves polyphony without overlap",()=>{
    const q=quantizeMelody([n(8.96,1.2,60,0.2),n(9.01,1.3,64),n(9.51,0.5,67)]);
    expect(q.notes.map(x=>[x.beat,x.duration,x.midi])).toEqual([[9,0.5,64],[9.5,0.5,67]]);
    expect(q.discarded).toBe(1);expect(q.uncertainBeats).toContain(9);
  });
  it("does not silently accept corrupt timing",()=>expect(()=>quantizeMelody([n(NaN)])).toThrow());
  it("preserves Georgian letters and explicit syllabic positions",()=>{
    const s=syllabifyLyrics("[Chorus] სიყვარული ასე");
    expect(s.map(x=>x.text).join('')).toBe("სიყვარულიასე");
    expect(s.slice(0,4).map(x=>x.syllabic)).toEqual(['begin','middle','middle','end']);
  });
  it("retains overflow lyrics rather than fabricating melody notes",()=>{
    const a=assignSyllables([n(0)],syllabifyLyrics('ასე'));
    expect(a.mapping.size).toBe(1);expect(a.unassigned.map(s=>s.text)).toEqual(['სე']);
  });
  it("allows melisma without repeating source syllables",()=>{
    const a=assignSyllables([n(0),n(1),n(2),n(3)],syllabifyLyrics('ასე'));
    expect([...a.mapping.keys()]).toEqual([0,2]);expect(a.unassigned).toEqual([]);
  });
  it("infers a triad and seventh from sustained accompaniment",()=>{
    expect(inferChords([n(0,4,60),n(0,4,64),n(0,4,67)],4,4)[0].label).toBe('C');
    expect(inferChords([n(0,4,60),n(0,4,64),n(0,4,67),n(0,4,70)],4,4)[0].label).toBe('C7');
    expect(inferChords([n(0,4,60)],4,4)).toEqual([]);
  });
  it("splits a bar-crossing note into tied durations, with one lyric and escaped metadata",()=>{
    const r=buildLeadSheet({title:'ა & ბ',titleEn:'Title',lyricist:'Poet',notes:[n(3.5,2,60)],accompaniment:[],lyrics:'ცა',bpm:90,meter:[4,4],meterSource:'test'});
    expect(r.xml).toContain('ა &amp; ბ');expect(r.xml).toContain('<tie type="start"/>');expect(r.xml).toContain('<tie type="stop"/>');
    expect(r.xml.match(/<lyric number/g)).toHaveLength(1);
    // Each complete bar carries exactly sixteen sixteenth units including rests.
    const bars=[...r.xml.matchAll(/<measure[^>]*>(.*?)<\/measure>/gs)];
    expect(bars).toHaveLength(2);
    for(const bar of bars)expect([...bar[1].matchAll(/<duration>(\d+)<\/duration>/g)].reduce((sum,m)=>sum+Number(m[1]),0)).toBe(16);
    expect(r.review.status).toBe('review');
  });
});
