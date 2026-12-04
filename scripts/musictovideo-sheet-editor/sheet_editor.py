"""Local MusicXML correction engine. No archive/database writes or network access."""
from __future__ import annotations

import copy
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import threading
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from fractions import Fraction
from pathlib import Path

LOCK = threading.RLock()
TYPES = {'16th': Fraction(1, 4), 'eighth': Fraction(1, 2), 'quarter': Fraction(1),
         'half': Fraction(2), 'whole': Fraction(4), '32nd': Fraction(1, 8)}
STEPS = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
KINDS = {'': 'major', 'm': 'minor', '7': 'dominant', 'maj7': 'major-seventh',
         'm7': 'minor-seventh', 'dim': 'diminished', 'aug': 'augmented',
         'sus2': 'suspended-second', 'sus4': 'suspended-fourth'}


def put(parent, tag, value):
    node = parent.find(tag)
    if node is None:
        node = ET.SubElement(parent, tag)
    node.text = str(value)
    return node


def remove(parent, *tags):
    for tag in tags:
        for node in parent.findall(tag):
            parent.remove(node)


def xml_text(root):
    return '<?xml version="1.0" encoding="utf-8"?>\n' + ET.tostring(root, encoding='unicode')


def parse(text):
    # MusicXML's standard external DOCTYPE is tolerated; custom entities are not.
    if '<!ENTITY' in text or len(text.encode('utf-8')) > 8_000_000:
        raise ValueError('MusicXML: entities/oversized documents are unsupported')
    root = ET.fromstring(text)
    if root.tag != 'score-partwise' or len(root.findall('part')) != 1:
        raise ValueError('რედაქტორი იღებს ერთხმიან, ერთპარტიან lead-sheet MusicXML-ს')
    if root.findall('.//backup') or root.findall('.//forward') or root.findall('.//chord') or root.findall('.//time-modification'):
        raise ValueError('მრავალხმიანობა და tuplets ამ რედაქტორში ჯერ არ არის მხარდაჭერილი')
    for note in root.findall('.//note'):
        if note.find('grace') is not None or int(note.findtext('duration', '0')) <= 0:
            raise ValueError('MusicXML: every note/rest needs a positive duration')
    return root


def midi(note):
    p = note.find('pitch')
    if p is None:
        return None
    return (int(p.findtext('octave')) + 1) * 12 + STEPS[p.findtext('step')] + int(p.findtext('alter', '0'))


def pitch(note, value, fifths=0):
    value = max(12, min(119, int(value)))
    remove(note, 'rest', 'pitch', 'accidental')
    pc = value % 12
    if fifths < 0:
        names = [('C', 0), ('D', -1), ('D', 0), ('E', -1), ('E', 0), ('F', 0), ('G', -1), ('G', 0), ('A', -1), ('A', 0), ('B', -1), ('B', 0)]
    else:
        names = [('C', 0), ('C', 1), ('D', 0), ('D', 1), ('E', 0), ('F', 0), ('F', 1), ('G', 0), ('G', 1), ('A', 0), ('A', 1), ('B', 0)]
    step, alter = names[pc]
    p = ET.Element('pitch')
    put(p, 'step', step)
    if alter:
        put(p, 'alter', alter)
    put(p, 'octave', value // 12 - 1)
    note.insert(0, p)


def duration(note, ticks, divisions):
    ticks = Fraction(ticks)
    found = None
    for kind, beats in TYPES.items():
        for dotted in (False, True):
            if beats * divisions * (Fraction(3, 2) if dotted else 1) == ticks:
                found = (kind, dotted)
    if found is None or ticks.denominator != 1:
        raise ValueError('აირჩიეთ 1/32…მთელი ან წერტილიანი ხანგრძლივობა')
    remove(note, 'type', 'dot', 'beam')
    put(note, 'duration', int(ticks))
    # MusicXML child order: duration, tie, voice, type, dot, notations, lyric.
    index = next((i for i, n in enumerate(note) if n.tag in ('notations', 'lyric')), len(note))
    t = ET.Element('type'); t.text = found[0]; note.insert(index, t)
    if found[1]:
        note.insert(index + 1, ET.Element('dot'))


def rest(ticks, divisions):
    n = ET.Element('note'); ET.SubElement(n, 'rest'); duration(n, ticks, divisions)
    return n


def untie(root, note):
    """Clear both ends of adjacent ties when changing a tied event."""
    notes = root.findall('./part/measure/note')
    i = notes.index(note)
    targets = [note]
    if any(t.get('type') == 'start' for t in note.findall('tie')) and i + 1 < len(notes):
        targets.append(notes[i + 1])
    if any(t.get('type') == 'stop' for t in note.findall('tie')) and i:
        targets.append(notes[i - 1])
    for n in targets:
        remove(n, 'tie')
        notation = n.find('notations')
        if notation is not None:
            remove(notation, 'tied')


def tie_pair(left, right):
    # MusicXML tie precedes type; tied is a notation.
    for n, kind in ((left, 'start'), (right, 'stop')):
        t = ET.Element('tie', type=kind)
        n.insert(list(n).index(n.find('duration')) + 1, t)
        notation = n.find('notations')
        if notation is None:
            notation = ET.SubElement(n, 'notations')
            lyric = n.find('lyric')
            if lyric is not None:
                n.remove(notation); n.insert(list(n).index(lyric), notation)
        ET.SubElement(notation, 'tied', type=kind)


def model(root):
    divisions, beats, beat_type, fifths, bpm = 4, 4, 4, 0, 120.0
    seconds = 0.0
    rows, measures = [], []
    for mi, measure in enumerate(root.findall('./part/measure')):
        divisions = int(measure.findtext('attributes/divisions', str(divisions)))
        beats = int(measure.findtext('attributes/time/beats', str(beats)))
        beat_type = int(measure.findtext('attributes/time/beat-type', str(beat_type)))
        fifths = int(measure.findtext('attributes/key/fifths', str(fifths)))
        sound = measure.find('.//sound[@tempo]')
        if sound is not None:
            bpm = float(sound.get('tempo'))
        start, offset = seconds, 0
        if divisions <= 0 or bpm <= 0 or beats <= 0 or beat_type <= 0:
            raise ValueError('MusicXML: invalid divisions, tempo or time signature')
        chords = []
        cursor_ticks = 0
        for child in measure:
            if child.tag == 'note':
                cursor_ticks += int(child.findtext('duration', '0'))
            elif child.tag == 'harmony':
                chords.append({'ticks': cursor_ticks + int(child.findtext('offset', '0')),
                               'root': child.findtext('root/root-step', '') + {-1: 'b', 0: '', 1: '#'}.get(int(child.findtext('root/root-alter', '0')), ''),
                               'kind': child.findtext('kind', '')})
        for ni, note in enumerate(measure.findall('note')):
            ticks = int(note.findtext('duration'))
            lyric = note.find('lyric')
            rows.append({'measure': mi, 'note': ni, 'midi': midi(note), 'ticks': ticks,
                         'divisions': divisions, 'fifths': fifths, 'beat': offset / divisions,
                         'start': seconds, 'seconds': ticks / divisions * 60 / bpm,
                         'type': note.findtext('type', ''), 'dot': note.find('dot') is not None,
                         'tieStart': any(t.get('type') == 'start' for t in note.findall('tie')),
                         'tieStop': any(t.get('type') == 'stop' for t in note.findall('tie')),
                         'lyric': '' if lyric is None else lyric.findtext('text', ''),
                         'syllabic': '' if lyric is None else lyric.findtext('syllabic', 'single'),
                         'melisma': lyric is not None and lyric.find('extend') is not None})
            offset += ticks; seconds += ticks / divisions * 60 / bpm
        expected = Fraction(beats * 4 * divisions, beat_type)
        measures.append({'index': mi, 'number': measure.get('number', str(mi + 1)),
                         'start': start, 'end': seconds, 'bpm': bpm, 'beats': beats,
                         'beatType': beat_type, 'fifths': fifths, 'divisions': divisions,
                         'pickup': measure.get('implicit') == 'yes', 'ticks': offset,
                         'expected': float(expected), 'chords': chords,
                         'problem': offset != expected and not (measure.get('implicit') == 'yes' and 0 < offset < expected)})
    return {'notes': rows, 'measures': measures, 'seconds': seconds}


def apply(root, command):
    mi, ni = int(command.get('measure', 0)), int(command.get('note', 0))
    measure = root.findall('./part/measure')[mi]
    notes = measure.findall('note')
    note = notes[ni]
    info = model(root)['measures'][mi]
    divisions, fifths = info['divisions'], info['fifths']
    op = command['op']
    if op == 'pitch':
        old = midi(note)
        value = int(command.get('midi', (old if old is not None else 60) + int(command.get('delta', 0))))
        if command.get('stayInKey') and 'delta' in command and abs(int(command['delta'])) < 12:
            tonic = (7 * fifths) % 12
            scale = {(tonic + n) % 12 for n in (0, 2, 4, 5, 7, 9, 11)}
            step = 1 if int(command['delta']) > 0 else -1
            while value % 12 not in scale:
                value += step
        untie(root, note); pitch(note, value, fifths)
    elif op == 'rest':
        if note.find('lyric') is not None:
            raise ValueError('ჯერ გადაანაცვლეთ ან წაშალეთ მარცვალი; ტექსტი არ იკარგება')
        untie(root, note); remove(note, 'pitch', 'accidental', 'rest'); note.insert(0, ET.Element('rest'))
    elif op == 'deleteRest':
        if midi(note) is not None or len(notes) <= 1:
            raise ValueError('შეგიძლიათ მხოლოდ პაუზის ამოღება; ბოლო ელემენტი უნდა დარჩეს')
        measure.remove(note)
        return mi, max(0, ni - 1)
    elif op in ('duration', 'dot'):
        old = int(note.findtext('duration'))
        ticks = TYPES[command.get('type', note.findtext('type'))] * divisions
        dotted = command.get('dot', note.find('dot') is not None)
        if op == 'dot':
            dotted = note.find('dot') is None
        ticks *= Fraction(3, 2) if dotted else 1
        difference = ticks - old
        following = notes[ni + 1] if ni + 1 < len(notes) else None
        if difference > 0:
            if following is None or following.find('rest') is None or int(following.findtext('duration')) < difference:
                raise ValueError('გახანგრძლივებას მომდევნო პაუზა სჭირდება; ნოტები არ იშლება')
            remaining = int(following.findtext('duration')) - difference
            if remaining:
                duration(following, remaining, divisions)
            else:
                measure.remove(following)
        elif difference < 0:
            measure.insert(list(measure).index(note) + 1, rest(-difference, divisions))
        untie(root, note); duration(note, ticks, divisions)
    elif op in ('split', 'insert'):
        old = int(note.findtext('duration'))
        if old % 2:
            for element in root.iter():
                if element.tag in ('divisions', 'duration', 'offset') and element.text:
                    element.text = str(int(element.text) * 2)
            old *= 2; divisions *= 2
        half = Fraction(old, 2)
        second = copy.deepcopy(note)
        remove(second, 'lyric', 'tie', 'beam')
        if second.find('notations') is not None:
            remove(second.find('notations'), 'tied')
        untie(root, note); duration(note, half, divisions); duration(second, half, divisions)
        if op == 'insert':
            if command.get('rest'):
                remove(second, 'pitch', 'accidental'); second.insert(0, ET.Element('rest'))
            else:
                pitch(second, int(command.get('midi', midi(note) or 60)), fifths)
        elif midi(note) is not None:
            tie_pair(note, second)
        measure.insert(list(measure).index(note) + 1, second)
        return mi, ni + (op == 'insert')
    elif op == 'merge':
        if ni + 1 >= len(notes):
            raise ValueError('მომდევნო ნოტა ამ ტაქტში არ არის')
        second = notes[ni + 1]
        if midi(note) != midi(second) or second.find('lyric') is not None:
            raise ValueError('შეაერთეთ ერთი სიმაღლის ნოტები, მეორე მარცვლის გარეშე')
        ticks = int(note.findtext('duration')) + int(second.findtext('duration'))
        untie(root, note); untie(root, second); duration(note, ticks, divisions); measure.remove(second)
    elif op == 'tie':
        all_notes = root.findall('./part/measure/note'); index = all_notes.index(note)
        if index + 1 >= len(all_notes) or midi(note) is None or midi(note) != midi(all_notes[index + 1]):
            raise ValueError('ლიგას მომდევნო იმავე სიმაღლის ნოტა სჭირდება')
        second = all_notes[index + 1]
        existed = any(t.get('type') == 'start' for t in note.findall('tie'))
        untie(root, note)
        if not existed:
            if second.find('lyric') is not None:
                raise ValueError('ჯერ მომდევნო მარცვალი გადაანაცვლეთ')
            untie(root, second); tie_pair(note, second)
    elif op == 'lyric':
        if midi(note) is None:
            raise ValueError('მარცვალი ნოტაზე მოათავსეთ')
        text = str(command.get('text', '')).strip()
        remove(note, 'lyric')
        if text:
            lyric = ET.SubElement(note, 'lyric', number='1')
            syllabic = command.get('syllabic', 'single')
            if syllabic not in ('single', 'begin', 'middle', 'end'):
                raise ValueError('Invalid syllabic')
            put(lyric, 'syllabic', syllabic); put(lyric, 'text', text)
            if command.get('melisma'):
                ET.SubElement(lyric, 'extend', type='start')
    elif op == 'shift':
        pitched = [n for n in root.findall('./part/measure/note') if midi(n) is not None and not any(t.get('type') == 'stop' for t in n.findall('tie'))]
        index = pitched.index(note)
        direction = int(command['direction'])
        if direction not in (-1, 1):
            raise ValueError('Invalid direction')
        lyrics = [copy.deepcopy(n.find('lyric')) for n in pitched]
        if direction == 1:
            if lyrics[-1] is not None:
                raise ValueError('ბოლო მარცვლისთვის დაამატეთ ნოტა; ტექსტი არ იკარგება')
            lyrics[index + 1:] = lyrics[index:-1]; lyrics[index] = None
        else:
            if index == 0 or lyrics[index - 1] is not None:
                raise ValueError('წინა ნოტა თავისუფალი უნდა იყოს')
            lyrics[index - 1:-1] = lyrics[index:]; lyrics[-1] = None
        for n, lyric in zip(pitched, lyrics):
            remove(n, 'lyric')
            if lyric is not None:
                n.append(lyric)
    elif op == 'chord':
        # Insert at the selected onset, respecting the MusicXML harmony cursor.
        onset = int(command.get('ticks', sum(int(n.findtext('duration')) for n in notes[:ni])))
        if onset < 0:
            raise ValueError('Invalid chord offset')
        cursor = 0
        for child in list(measure):
            if child.tag == 'note':
                cursor += int(child.findtext('duration'))
            elif child.tag == 'harmony' and cursor + int(child.findtext('offset', '0')) == onset:
                measure.remove(child)
        symbol = command.get('symbol', '').strip()
        if symbol:
            match = re.fullmatch(r'([A-G])([#b]?)(maj7|m7|m|7|dim|aug|sus2|sus4)?', symbol)
            if not match:
                raise ValueError('აკორდი: C, F#, Bb, Am, G7, Cmaj7, Dm7, Bdim, Csus4')
            h = ET.Element('harmony'); r = ET.SubElement(h, 'root'); put(r, 'root-step', match[1])
            if match[2]:
                put(r, 'root-alter', 1 if match[2] == '#' else -1)
            put(h, 'kind', KINDS[match[3] or ''])
            put(h, 'offset', onset)
            measure.insert(list(measure).index(notes[0]), h)
    elif op == 'measure':
        attrs = measure.find('attributes')
        if attrs is None:
            attrs = ET.Element('attributes'); measure.insert(0, attrs)
        # Keep attribute child order from the MusicXML schema.
        remove(attrs, 'key', 'time')
        key = ET.Element('key'); put(key, 'fifths', max(-7, min(7, int(command['fifths']))))
        put(key, 'mode', 'major'); t = ET.Element('time')
        beats, beat_type = int(command['beats']), int(command['beatType'])
        if not 1 <= beats <= 32 or beat_type not in (1, 2, 4, 8, 16):
            raise ValueError('არასწორი ზომა')
        put(t, 'beats', beats); put(t, 'beat-type', beat_type)
        idx = 1 if attrs.find('divisions') is not None else 0
        attrs.insert(idx, key); attrs.insert(idx + 1, t)
        measure.set('implicit', 'yes' if command.get('pickup') else 'no')
        bpm = float(command['bpm'])
        if not 20 <= bpm <= 300:
            raise ValueError('ტემპი: 20–300')
        # Remove prior tempo instructions, preserving unrelated words/dynamics.
        for direction in measure.findall('direction'):
            remove(direction, 'sound')
            for dt in direction.findall('direction-type'):
                remove(dt, 'metronome')
        direction = ET.Element('direction', placement='above')
        dt = ET.SubElement(direction, 'direction-type'); met = ET.SubElement(dt, 'metronome')
        put(met, 'beat-unit', 'quarter'); put(met, 'per-minute', bpm)
        ET.SubElement(direction, 'sound', tempo=str(bpm)); measure.insert(list(measure).index(attrs) + 1, direction)
    elif op == 'insertMeasure':
        parent = root.find('part'); new = ET.Element('measure')
        attrs = ET.SubElement(new, 'attributes'); put(attrs, 'divisions', divisions)
        # Fill with representable rests, preserving the inherited meter/key.
        left = Fraction(info['expected'])
        for ticks in (4 * divisions, 2 * divisions, divisions, Fraction(divisions, 2), Fraction(divisions, 4)):
            while left >= ticks:
                new.append(rest(ticks, divisions)); left -= ticks
        parent.insert(list(parent).index(measure) + 1, new)
    elif op == 'deleteMeasure':
        if len(root.findall('./part/measure')) <= 1:
            raise ValueError('ბოლო ტაქტს ვერ წაშლით')
        # Undo retains all removed content. Explicit UI confirmation is required.
        for n in notes:
            untie(root, n)
        measures = root.findall('./part/measure')
        if mi + 1 < len(measures):
            following = measures[mi + 1]
            attrs = following.find('attributes')
            if attrs is None:
                attrs = ET.Element('attributes'); following.insert(0, attrs)
            # Preserve the effective settings of the remaining music, even if the
            # deleted first measure held the only divisions/key/clef instruction.
            inherited = {}
            for previous in measures[:mi + 1]:
                for a in previous.findall('attributes/*'):
                    inherited[a.tag] = copy.deepcopy(a)
            for tag in ('divisions', 'key', 'time', 'clef'):
                if attrs.find(tag) is None and tag in inherited:
                    attrs.append(inherited[tag])
            order = {'divisions':0,'key':1,'time':2,'clef':3}
            attrs[:] = sorted(attrs, key=lambda a: order.get(a.tag,4))
            if following.find('.//sound[@tempo]') is None:
                direction = ET.Element('direction')
                ET.SubElement(direction, 'sound', tempo=str(info['bpm']))
                following.insert(list(following).index(attrs) + 1, direction)
        root.find('part').remove(measure)
        for i, m in enumerate(root.findall('./part/measure')):
            m.set('number', str(i + 1))
        return max(0, mi - 1), 0
    else:
        raise ValueError('უცნობი ბრძანება')
    if op in ('insertMeasure', 'deleteMeasure'):
        for i, m in enumerate(root.findall('./part/measure')):
            m.set('number', str(i + 1))
    return mi, ni


def atomic(path, text):
    temp = path.with_name(path.name + '.tmp')
    with temp.open('w', encoding='utf-8', newline='\n') as handle:
        handle.write(text); handle.flush(); os.fsync(handle.fileno())
    os.replace(temp, path)


def read_json(path, default=None):
    if not path.exists():
        return default if default is not None else {}
    return json.loads(path.read_text(encoding='utf-8-sig'))


class Editor:
    def __init__(self, library):
        self.library = Path(library).resolve()
        self.root = self.library / '_agent' / 'sheets'

    def folder(self, song):
        folder = (self.root / song).resolve()
        if not folder.is_relative_to(self.root.resolve()) or not (folder / 'leadsheet.musicxml').is_file():
            raise ValueError('უცნობი სიმღერა')
        return folder

    def songs(self):
        result = []
        for xml in sorted(self.root.rglob('leadsheet.musicxml')):
            if any(part == 'editor_backups' or part.startswith('sheet-export-') for part in xml.relative_to(self.root).parts):
                continue
            if not xml.resolve().is_relative_to(self.root.resolve()):
                continue
            try:
                review = read_json(xml.parent / 'review.json')
                root = parse(xml.read_text(encoding='utf-8-sig'))
                result.append({'id': xml.parent.relative_to(self.root).as_posix(),
                               'title': root.findtext('movement-title', xml.parent.name).replace('\n', ' '),
                               'reviewed': review.get('reviewed', False),
                               'problems': review.get('uncertainBars', []),
                               'unassigned': len(review.get('unassignedSyllables', []))})
            except (ValueError, ET.ParseError) as error:
                result.append({'id': xml.parent.relative_to(self.root).as_posix(), 'title': xml.parent.name, 'error': str(error)})
        return result

    def load(self, song):
        folder = self.folder(song)
        source = folder / 'leadsheet.musicxml'
        work = folder / 'leadsheet.work.musicxml'
        text = (work if work.exists() else source).read_text(encoding='utf-8-sig')
        root = parse(text)
        data = model(root)
        data.update(xml=text, revision=hashlib.sha256(text.encode()).hexdigest(),
                    review=read_json(folder / 'review.json'),
                    notesText=(folder / 'notes.md').read_text(encoding='utf-8') if (folder / 'notes.md').exists() else '',
                    recovered=work.exists())
        state = read_json(folder / 'leadsheet.editor.json')
        data.update(canUndo=bool(state.get('undo')), canRedo=bool(state.get('redo')))
        return data

    def edit(self, song, command, revision):
        with LOCK:
            folder = self.folder(song); data = self.load(song)
            if revision != data['revision']:
                raise ValueError('ფაილი სხვა ფანჯარაში შეიცვალა — განაახლეთ გვერდი')
            state_path = folder / 'leadsheet.editor.json'
            state = read_json(state_path, {'undo': [], 'redo': []})
            op = command['op']
            selected = (command.get('measure', 0), command.get('note', 0))
            if op in ('undo', 'redo'):
                stack, other = (state['undo'], state['redo']) if op == 'undo' else (state['redo'], state['undo'])
                if not stack:
                    return data
                other.append(data['xml']); text = stack.pop()
            else:
                root = parse(data['xml']); selected = apply(root, command)
                text = xml_text(root); parse(text)
                state['undo'] = (state['undo'] + [data['xml']])[-30:]; state['redo'] = []
            backup = folder / 'leadsheet.musicxml.orig'
            if not backup.exists():
                with backup.open('xb') as handle:
                    handle.write((folder / 'leadsheet.musicxml').read_bytes())
            atomic(state_path, json.dumps(state, ensure_ascii=False))
            atomic(folder / 'leadsheet.work.musicxml', text)
            result = self.load(song); result['selection'] = selected
            return result

    def export(self, song, revision, reviewed, executable):
        from sheet_render import render
        with LOCK:
            folder = self.folder(song); data = self.load(song)
            if data['revision'] != revision:
                raise ValueError('ფაილი შეიცვალა — თავიდან ჩატვირთეთ')
            if any(m['problem'] for m in data['measures']):
                raise ValueError('ჯერ გაასწორეთ წითლად მონიშნული ტაქტების ხანგრძლივობა')
            root = parse(data['xml'])
            if reviewed:
                for measure in root.findall('./part/measure'):
                    for direction in measure.findall('direction'):
                        for dt in direction.findall('direction-type'):
                            for words in dt.findall('words'):
                                if (words.text or '').startswith('DRAFT —'):
                                    dt.remove(words)
            text = xml_text(root)
            # Stage all CLI work before replacing any composer's output.
            with tempfile.TemporaryDirectory(prefix='sheet-export-', dir=folder) as tmp:
                stage = Path(tmp); (stage / 'leadsheet.musicxml').write_text(text, encoding='utf-8')
                render(stage, executable, reviewed=reviewed)
                pdf_name = 'leadsheet_FINAL.pdf' if reviewed else 'leadsheet_CORRECTION.pdf'
                targets = [('leadsheet.musicxml', 'leadsheet.musicxml'), ('leadsheet.mscz', 'leadsheet.mscz'),
                           ('leadsheet_DRAFT.pdf', pdf_name)]
                stamp = datetime.now().strftime('%Y%m%d_%H%M%S_%f')
                history = folder / 'editor_backups' / stamp
                history.mkdir(parents=True)
                for _, name in targets:
                    target = folder / name
                    if target.exists():
                        shutil.copy2(target, history / name)
                shutil.copy2(folder / 'review.json', history / 'review.json') if (folder / 'review.json').exists() else None
                if not (folder / 'leadsheet.musicxml.orig').exists():
                    with (folder / 'leadsheet.musicxml.orig').open('xb') as handle:
                        handle.write((folder / 'leadsheet.musicxml').read_bytes())
                for staged, target in targets:
                    os.replace(stage / staged, folder / target)
            review = data['review']; review['reviewed'] = bool(reviewed)
            review['reviewedAt'] = datetime.now(timezone.utc).isoformat() if reviewed else None
            review['reviewedMusicxmlSha256'] = hashlib.sha256(text.encode()).hexdigest() if reviewed else None
            atomic(folder / 'review.json', json.dumps(review, ensure_ascii=False, indent=2) + '\n')
            atomic(folder / 'leadsheet.work.musicxml', text)
            return {'ok': True, 'pdf': pdf_name, 'reviewed': bool(reviewed), 'data': self.load(song)}

    def audio(self, song):
        folder = self.folder(song)
        manifest = read_json(folder / 'leadsheet-input.json')
        keys = {re.sub(r'\W', '', str(x).casefold()) for x in (folder.name, manifest.get('title', ''), manifest.get('titleEn', '')) if x}
        matches = []
        for file in (self.library / '_agent' / 'distrokid' / 'releases').glob('*.json'):
            release = read_json(file)
            names = {re.sub(r'\W', '', str(release.get(k, '')).casefold()) for k in ('title', 'title_en')}
            if keys & (names - {''}):
                for key in ('audio_original', 'audio'):
                    path = Path(release.get(key, ''))
                    if path.is_file() and path.suffix.lower() in ('.mp3', '.wav', '.flac', '.m4a', '.ogg'):
                        matches.append(path.resolve()); break
        matches = list(dict.fromkeys(matches))
        if len(matches) == 1:
            return matches[0]
        if len(matches) > 1:
            raise ValueError('რამდენიმე აუდიო მოიძებნა — MP3 აირჩიეთ მოსასმენად')
        raise ValueError('ორიგინალი ვერ მოიძებნა — MP3 აირჩიეთ მოსასმენად')
