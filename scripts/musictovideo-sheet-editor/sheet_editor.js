'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const base = '/audio-editor/sheets';
  let data, index = 0, song = '', busy = false, osmd, graphicNotes = [], localURL, chordTicks;
  let context, timer, voices = [], playback = null, requestToken = 0, stemPoll;
  const status = (text, error = false) => { $('status').textContent = text; $('status').classList.toggle('error', error); };
  const selected = () => data?.notes[index];
  const api = async (path, body) => {
    const response = await fetch(base + path, body === undefined ? {cache:'no-store'} : {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    if (!response.ok) { let message; try { message = (await response.json()).detail; } catch { message = response.statusText; } throw Error(typeof message === 'string' ? message : JSON.stringify(message)); }
    return response.json();
  };
  const attempt = fn => async (...args) => { try { await fn(...args); } catch (e) { status(e.message, true); } };
  const pitchName = m => m === null ? 'პაუზა' : ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'][m % 12] + (Math.floor(m / 12) - 1);
  const problem = mi => data.measures[mi].problem || (data.review.uncertainBars || []).includes(Number(data.measures[mi].number));

  function highlight(scroll = false) {
    if (!data || !selected()) return;
    graphicNotes.forEach((g, i) => {
      const color = i === index ? '#0369ca' : data.measures[data.notes[i]?.measure]?.problem ? '#d32424' : data.notes[i] && problem(data.notes[i].measure) ? '#a15b14' : '#111111';
      g?.setColor(color, {applyToBeams:false,applyToStem:true,applyToFlag:true});
    });
    const n = selected(), m = data.measures[n.measure];
    $('noteInfo').textContent = `ტაქტი ${m.number} · ${n.note + 1} · ${pitchName(n.midi)} · ${n.ticks}/${n.divisions} დარტყმა`;
    $('lyric').value = n.lyric; $('syllabic').value = n.syllabic || 'single'; $('melisma').checked = n.melisma;
    $('duration').value = n.type;
    for (const key of ['beats','beatType','fifths','bpm']) $(key).value = m[key];
    $('pickup').checked = m.pickup;
    const chord = m.chords.find(c => Math.abs(c.ticks / n.divisions - n.beat) < .0001);
    const suffix = {'major':'','minor':'m','dominant':'7','major-seventh':'maj7','minor-seventh':'m7','diminished':'dim','augmented':'aug','suspended-second':'sus2','suspended-fourth':'sus4'};
    $('chord').value = chord ? chord.root + (suffix[chord.kind] ?? '') : '';
    chordTicks = undefined;
    $('noteList').replaceChildren();
    data.notes.forEach((row, i) => {
      if (row.measure !== n.measure) return;
      const b = document.createElement('button'); b.textContent = `${row.note + 1}: ${pitchName(row.midi)} ${row.lyric}`;
      b.className = (i === index ? 'selected ' : '') + (problem(row.measure) ? 'problem' : '');
      b.onclick = () => select(i); $('noteList').append(b);
    });
    $('chordList').replaceChildren();
    for (const c of m.chords) {
      const b = document.createElement('button'); b.textContent = `${c.root}${suffix[c.kind] ?? c.kind} · ${1 + c.ticks / n.divisions}`;
      b.onclick = () => { chordTicks = c.ticks; $('chord').value = c.root + (suffix[c.kind] ?? ''); $('chord').focus(); status('არჩეულია აკორდი · დარტყმა ' + (1 + c.ticks / n.divisions)); };
      $('chordList').append(b);
    }
    const dropRest = document.createElement('button'); dropRest.textContent = 'პაუზის ამოღება';
    dropRest.disabled = n.midi !== null; dropRest.onclick = attempt(() => edit({op:'deleteRest'})); $('chordList').append(dropRest);
    if (scroll) graphicNotes[index]?.getSVGGElement()?.scrollIntoView({block:'nearest',inline:'nearest'});
  }

  function select(i, scroll = false) { index = Math.max(0, Math.min(data.notes.length - 1, i)); highlight(scroll); }

  async function render() {
    if (!osmd) osmd = new opensheetmusicdisplay.OpenSheetMusicDisplay('notation', {
      autoResize:false, backend:'svg', drawTitle:true, drawComposer:true, drawMeasureNumbers:true,
      drawPartNames:false, drawTimeSignatures:true, renderSingleHorizontalStaffline:false,
      defaultFontFamily:'Sylfaen', defaultColorMusic:'#111111'
    });
    // One staff; notes/lyrics/chords stay in the same MusicXML.
    const display = new DOMParser().parseFromString(data.xml, 'text/xml');
    // The exporter stores both a work title and movement title. OSMD draws both;
    // consolidate only the preview and keep source metadata untouched.
    const movement = display.querySelector('movement-title');
    const title = display.querySelector('work-title');
    if (movement && title) { title.textContent = movement.textContent.replace(/\s+/g, ' '); movement.remove(); }
    display.querySelectorAll('direction-type words').forEach(words => {
      if (words.textContent.startsWith('DRAFT —')) words.closest('direction').remove();
    });
    // Anchor offset-based harmonies beside their note onset for OSMD's layout.
    // Keep the actual saved harmony offsets unchanged.
    display.querySelectorAll('part > measure').forEach(measure => {
      let ticks = 0; const harmonies = [], anchors = [];
      [...measure.children].forEach(child => {
        if (child.tagName === 'note') { anchors.push({node:child,ticks}); ticks += Number(child.querySelector('duration').textContent); }
        else if (child.tagName === 'harmony') harmonies.push({node:child,ticks:ticks + Number(child.querySelector('offset')?.textContent || 0)});
      });
      for (const h of harmonies) h.node.remove();
      for (const h of harmonies) {
        const anchor = [...anchors].reverse().find(n => n.ticks <= h.ticks) || anchors[0];
        if (!anchor) continue;
        let offset = h.node.querySelector('offset');
        if (!offset) { offset = display.createElement('offset'); h.node.append(offset); }
        offset.textContent = h.ticks - anchor.ticks;
        measure.insertBefore(h.node, anchor.node);
      }
    });
    await osmd.load(new XMLSerializer().serializeToString(display)); osmd.render();
    graphicNotes = [];
    for (const measures of osmd.graphic.MeasureList) {
      const measure = measures[0];
      for (const staff of measure.staffEntries) {
        for (const voice of staff.graphicalVoiceEntries) {
          for (const note of voice.notes) graphicNotes.push(note);
        }
      }
    }
    if (graphicNotes.length !== data.notes.length) throw Error(`ნოტების ნახაზის შეუსაბამობა: ${graphicNotes.length}/${data.notes.length}`);
    graphicNotes.forEach((note, i) => {
      const el = note.getSVGGElement();
      if (el) { el.classList.add('note-hit'); el.dataset.noteIndex = i; el.onclick = e => { if ($('mouseInsert').checked) return; e.stopPropagation(); select(i); }; }
    });
    $('undo').disabled = !data.canUndo; $('redo').disabled = !data.canRedo;
    highlight();
  }

  async function edit(command) {
    if (!data || busy) return;
    stop(); busy = true; status('ინახება…');
    try {
      const n = selected();
      const result = await api('/edit', {song, revision:data.revision, command:{measure:n.measure,note:n.note,...command}});
      data = result;
      if (result.selection) {
        const next = data.notes.findIndex(n => n.measure === result.selection[0] && n.note === result.selection[1]);
        index = next < 0 ? Math.min(index, data.notes.length - 1) : next;
      } else index = Math.min(index, data.notes.length - 1);
      $('reviewed').checked = false;
      $('download').classList.add('hidden');
      await render(); status('სამუშაო ასლი შენახულია ✓');
    } finally { busy = false; }
  }

  async function list() {
    const rows = await api('/list'); $('song').replaceChildren();
    for (const row of rows) {
      const option = document.createElement('option'); option.value = row.id;
      option.textContent = `${row.title} · ${row.error || `${row.problems.length} ტაქტი / ${row.unassigned} მარცვალი შესამოწმებელია`}`;
      option.disabled = !!row.error; $('song').append(option);
    }
    if (song) $('song').value = song;
    status(`${rows.length} პარტიტურა`);
  }

  async function load() {
    if (busy) return;
    stop(); clearInterval(stemPoll); busy = true;
    try {
      const nextSong = $('song').value;
      if (nextSong !== song) {
        if (localURL) URL.revokeObjectURL(localURL);
        localURL = undefined; $('localAudio').value = ''; $('audioSource').value = 'original';
      }
      $('vocals').disabled = false;
      song = nextSong; data = await api('/load?song=' + encodeURIComponent(song)); index = 0;
      $('reviewed').checked = false; $('download').classList.add('hidden');
      const r = data.review;
      $('problems').textContent = `გადასამოწმებელი ტაქტები: ${(r.uncertainBars || []).join(', ')}\nმიუნიჭებელი მარცვლები: ${(r.unassignedSyllables || []).join(' ')}\n${data.notesText}`;
      $('offset').value = localStorage.getItem('sheet-offset:' + song) || '0';
      await render();
      status(data.recovered ? 'სამუშაო ასლი აღდგენილია ✓' : 'ორიგინალი გახსნილია — ცვლილებები სამუშაო ასლში შეინახება');
      await audioSource();
    } finally { busy = false; }
  }

  async function audioSource() {
    stop();
    const source = $('audioSource').value;
    if (source === 'none') { $('audio').removeAttribute('src'); return; }
    if (source === 'local') {
      if (localURL) $('audio').src = localURL;
      else { $('audio').removeAttribute('src'); status('მოსასმენად აირჩიეთ MP3/WAV'); }
      return;
    }
    if (source === 'vocals') {
      const state = await api('/vocals?song=' + encodeURIComponent(song));
      if (state.status !== 'done') { $('audio').removeAttribute('src'); status('ჯერ დააჭირეთ „ვოკალის გამოყოფა“'); return; }
    }
    const url = base + '/audio?song=' + encodeURIComponent(song) + '&vocals=' + (source === 'vocals');
    // Fail visibly instead of starting a silent/wrong source alongside notation.
    const response = await fetch(url, {method:'HEAD'});
    if (response.status === 405) { $('audio').src = url; return; }
    if (!response.ok) { $('audio').removeAttribute('src'); throw Error('აუდიო ვერ მოიძებნა — აირჩიეთ MP3/WAV'); }
    $('audio').src = url;
  }

  function tone(frequency, start, length, gain = .07, wave = 'triangle') {
    const osc = context.createOscillator(), volume = context.createGain();
    osc.type = wave; osc.frequency.value = frequency;
    volume.gain.setValueAtTime(0, start); volume.gain.linearRampToValueAtTime(gain, start + .008);
    volume.gain.setValueAtTime(gain, Math.max(start + .009, start + length - .03));
    volume.gain.linearRampToValueAtTime(0, start + length);
    osc.connect(volume).connect(context.destination); osc.start(start); osc.stop(start + length + .02); voices.push(osc);
  }

  function stop() {
    ++requestToken; clearInterval(timer); timer = null; playback = null;
    $('audio').pause();
    for (const osc of voices) { try { osc.stop(); } catch {} } voices = [];
  }

  async function play() {
    if (!data || busy) return;
    stop(); const token = requestToken;
    context ||= new AudioContext(); await context.resume();
    const m = data.measures[selected().measure], looping = $('loop').checked;
    const end = looping ? m.end : data.seconds, begin = m.start, speed = Number($('speed').value) / 100;
    const audio = $('audio'), useAudio = $('audioSource').value !== 'none';
    let at;
    if (useAudio) {
      if (!audio.getAttribute('src')) throw Error('აირჩიეთ აუდიო ან „მხოლოდ ნოტები“');
      if (audio.readyState < 1) {
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => { cleanup(); reject(Error('აუდიო ვერ ჩაიტვირთა')); }, 15000);
          const ready = () => { cleanup(); resolve(); }, fail = () => { cleanup(); reject(Error('აუდიო მიუწვდომელია — აირჩიეთ MP3/WAV')); };
          const cleanup = () => { clearTimeout(timeout); audio.removeEventListener('loadedmetadata', ready); audio.removeEventListener('error', fail); };
          audio.addEventListener('loadedmetadata', ready, {once:true}); audio.addEventListener('error', fail, {once:true});
        });
      }
      const target = begin + Number($('offset').value || 0);
      if (target < 0 || target >= audio.duration) throw Error('წანაცვლება აუდიოს საზღვრებს სცდება');
      audio.playbackRate = speed; audio.currentTime = target;
      await audio.play();
      if (token !== requestToken) { audio.pause(); return; }
      // Use media time as the clock, so buffering cannot silently drift from notes.
      at = context.currentTime + .04;
    } else at = context.currentTime + .04;
    if (token !== requestToken) return;
    for (let i = 0; i < data.notes.length; i++) {
      const n = data.notes[i]; if (n.start < begin || n.start >= end || n.midi === null || n.tieStop) continue;
      let duration = n.seconds, next = i;
      while (data.notes[next]?.tieStart && data.notes[next + 1]?.tieStop && data.notes[next + 1].start < end) duration += data.notes[++next].seconds;
      tone(440 * 2 ** ((n.midi - 69) / 12), at + (n.start - begin) / speed, duration / speed * .94);
    }
    if ($('metro').checked) for (const bar of data.measures) {
      if (bar.start < begin || bar.start >= end) continue;
      for (let beat = 0; beat < bar.ticks / bar.divisions; beat += 4 / bar.beatType) {
        tone(beat === 0 ? 1500 : 1000, at + (bar.start - begin + beat * 60 / bar.bpm) / speed, .035, .035, 'sine');
      }
    }
    playback = {begin,end,at,speed};
    timer = setInterval(() => {
      if (!playback) return;
      const t = begin + (context.currentTime - at) * speed;
      const found = data.notes.findIndex(n => n.start <= t && n.start + n.seconds > t);
      if (found >= 0 && found !== index) select(found, true);
      if (useAudio && Math.abs((audio.currentTime - Number($('offset').value || 0)) - t) > .25) {
        stop(); status('აუდიო შეფერხდა — დაკვრა თავიდან დაიწყეთ', true); return;
      }
      if (t >= end) { stop(); if (looping) { index = data.notes.findIndex(n => n.measure === m.index); attempt(play)(); } }
    }, 40);
  }

  document.querySelectorAll('[data-op]').forEach(button => button.onclick = attempt(() => {
    const c = {op:button.dataset.op};
    if (button.dataset.delta) Object.assign(c, {delta:Number(button.dataset.delta),stayInKey:$('inKey').checked});
    if (button.dataset.rest) c.rest = true;
    return edit(c);
  }));
  $('prev').onclick = () => data && select(index - 1, true); $('next').onclick = () => data && select(index + 1, true);
  $('notation').onclick = attempt(async event => {
    if (!$('mouseInsert').checked || !data || busy) return;
    // Resolve staff coordinates through the SVG transform (works at any zoom).
    const svg = event.target.closest('svg'); if (!svg) return;
    const point = svg.createSVGPoint(); point.x = event.clientX; point.y = event.clientY;
    const local = point.matrixTransform(svg.getScreenCTM().inverse());
    let nearest, distance = Infinity;
    graphicNotes.forEach((g, i) => {
      const el = g.getSVGGElement(); if (!el || el.ownerSVGElement !== svg) return;
      const vf = g.vfnote[0], stave = vf.getStave();
      const d = Math.hypot(vf.getAbsoluteX() - local.x, (stave.getYForLine(2) - local.y) * 3);
      if (d < distance) { distance = d; nearest = i; }
    });
    if (nearest === undefined) return;
    const stave = graphicNotes[nearest].vfnote[0].getStave();
    const lineStep = (stave.getYForLine(4) - stave.getYForLine(3)) / 2;
    const diatonic = 4 * 7 + 2 + Math.round((stave.getYForLine(4) - local.y) / lineStep); // E4, treble clef
    const degree = ((diatonic % 7) + 7) % 7;
    const value = (Math.floor(diatonic / 7) + 1) * 12 + [0,2,4,5,7,9,11][degree];
    index = nearest; await edit({op:'insert',midi:value});
  });
  $('duration').onchange = attempt(() => edit({op:'duration',type:$('duration').value}));
  $('insertNote').onclick = attempt(() => { const value = prompt('ნოტი A–G, #/b და ოქტავა (მაგ. C4, F#3)', pitchName(selected().midi ?? 60)); if (value === null) return; return insertPitch(value); });
  function insertPitch(text) {
    const match = /^([A-Ga-g])([#b]?)([0-8])$/.exec(text.trim()); if (!match) throw Error('მაგალითი: C4 ან F#3');
    const semitones = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
    return edit({op:'insert',midi:(Number(match[3]) + 1) * 12 + semitones[match[1].toUpperCase()] + (match[2] === '#' ? 1 : match[2] === 'b' ? -1 : 0)});
  }
  $('setLyric').onclick = attempt(() => edit({op:'lyric',text:$('lyric').value,syllabic:$('syllabic').value,melisma:$('melisma').checked}));
  $('shiftLeft').onclick = attempt(() => edit({op:'shift',direction:-1})); $('shiftRight').onclick = attempt(() => edit({op:'shift',direction:1}));
  $('setChord').onclick = attempt(() => edit({op:'chord',symbol:$('chord').value,...(chordTicks === undefined ? {} : {ticks:chordTicks})}));
  $('setMeasure').onclick = attempt(() => edit({op:'measure',beats:$('beats').value,beatType:$('beatType').value,fifths:$('fifths').value,bpm:$('bpm').value,pickup:$('pickup').checked}));
  $('deleteMeasure').onclick = attempt(() => confirm('წაიშალოს მთელი ტაქტი, ნოტებით და ტექსტით? უკან დაბრუნება შესაძლებელია.') && edit({op:'deleteMeasure'}));
  $('load').onclick = attempt(load); $('refresh').onclick = attempt(list);
  $('play').onclick = attempt(play); $('stop').onclick = stop;
  $('speed').oninput = () => { stop(); $('speedValue').textContent = $('speed').value + '%'; };
  $('offset').onchange = () => { stop(); localStorage.setItem('sheet-offset:' + song, $('offset').value); };
  $('audioSource').onchange = attempt(audioSource);
  $('audio').addEventListener('pause', () => { if (playback) stop(); });
  $('localAudio').onchange = attempt(() => { stop(); if (localURL) URL.revokeObjectURL(localURL); localURL = URL.createObjectURL($('localAudio').files[0]); $('audioSource').value = 'local'; return audioSource(); });
  $('vocals').onclick = attempt(async () => {
    if (!song) return;
    await api('/vocals', {song}); status('ვოკალი გამოიყოფა… (ქეში თითო სიმღერაზე)'); $('vocals').disabled = true;
    const startedSong = song;
    clearInterval(stemPoll); stemPoll = setInterval(attempt(async () => {
      const state = await api('/vocals?song=' + encodeURIComponent(startedSong));
      if (state.status === 'running') return;
      clearInterval(stemPoll); $('vocals').disabled = false;
      if (state.status === 'error') throw Error(state.error);
      if (startedSong === song) { $('audioSource').value = 'vocals'; await audioSource(); status('ვოკალი მზად არის ✓'); }
    }), 2000);
  });
  $('export').onclick = attempt(async () => {
    if (!data || busy) return;
    stop(); busy = true; $('export').disabled = true; status('MuseScore ქმნის MSCZ / PDF-ს…');
    try {
      const result = await api('/export', {song,revision:data.revision,reviewed:$('reviewed').checked});
      data = result.data; await render();
      $('download').href = base + '/pdf?song=' + encodeURIComponent(song) + '&final=' + result.reviewed;
      $('download').classList.remove('hidden'); status(`${result.pdf} შენახულია ✓`);
    } finally { busy = false; $('export').disabled = false; }
  });
  document.addEventListener('keydown', attempt(async event => {
    if (/INPUT|TEXTAREA|SELECT/.test(event.target.tagName) || !data || event.altKey || event.metaKey) return;
    const k = event.key, ctrl = event.ctrlKey;
    let command;
    if (ctrl && k.toLowerCase() === 'z') command = {op:event.shiftKey ? 'redo' : 'undo'};
    else if (ctrl && k.toLowerCase() === 'y') command = {op:'redo'};
    else if (k === 'ArrowLeft' || k === 'ArrowRight') { event.preventDefault(); select(index + (k === 'ArrowLeft' ? -1 : 1), true); return; }
    else if (k === 'ArrowUp' || k === 'ArrowDown') command = {op:'pitch',delta:(k === 'ArrowUp' ? 1 : -1) * (ctrl ? 12 : 1),stayInKey:$('inKey').checked};
    else if (k === 'Delete') command = {op:'rest'};
    else if (k === '.') command = {op:'dot'};
    else if (['3','4','5','6','7'].includes(k)) command = {op:'duration',type:['16th','eighth','quarter','half','whole'][Number(k) - 3]};
    else if (!ctrl && /^[a-g]$/i.test(k)) { event.preventDefault(); await insertPitch(k.toUpperCase() + Math.floor((selected().midi ?? 60) / 12 - 1)); return; }
    else if (k.toLowerCase() === 'r' && !ctrl) command = {op:'insert',rest:true};
    if (command) { event.preventDefault(); await edit(command); }
  }));
  window.addEventListener('beforeunload', stop);
  attempt(list)();
})();
