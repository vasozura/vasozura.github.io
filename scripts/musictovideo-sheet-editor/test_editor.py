"""Safety and real-draft regressions; all writes go to isolated fixture copies."""
import copy
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET
from pathlib import Path

from fastapi import APIRouter, FastAPI
from fastapi.testclient import TestClient
from sheet_editor import Editor, apply, model, parse, xml_text
from sheet_editor_routes import mount

SOURCE = Path(r'D:\Prog\MusicToVideo\Library\_agent\sheets\batch2')
MUSESCORE = r'C:\Program Files\MuseScore 4\bin\MuseScore4.exe'
FIXTURES = Path(__file__).resolve().parents[2] / 'tmp' / 'sheet-editor-test'


class EditorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sources = sorted(SOURCE.glob('*/leadsheet.musicxml'))[:2]
        if len(cls.sources) != 2:
            raise RuntimeError('Two real batch2 songs are required for this integration suite')
        cls.hashes = {str(p): hashlib.sha256(p.read_bytes()).hexdigest() for source in cls.sources for p in source.parent.iterdir() if p.is_file()}
        FIXTURES.mkdir(parents=True, exist_ok=True)

    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory(dir=FIXTURES)
        self.library = Path(self.temporary.name)
        self.editor = Editor(self.library)
        for i, source in enumerate(self.sources):
            folder = self.editor.root / str(i); folder.mkdir(parents=True)
            for name in ('leadsheet.musicxml', 'leadsheet.mscz', 'leadsheet_DRAFT.pdf', 'review.json', 'notes.md', 'leadsheet-input.json'):
                shutil.copy2(source.parent / name, folder / name)

    def tearDown(self):
        self.temporary.cleanup()

    @classmethod
    def tearDownClass(cls):
        for name, digest in cls.hashes.items():
            assert hashlib.sha256(Path(name).read_bytes()).hexdigest() == digest, name

    def command(self, data, command):
        return self.editor.edit('0', command, data['revision'])

    def test_roundtrip_pitch_duration_lyrics_chords_on_two_real_songs(self):
        for i in ('0', '1'):
            data = self.editor.load(i); before = parse(data['xml'])
            lyric = next(n for n in data['notes'] if n['lyric'] and not n['tieStart'] and not n['tieStop'] and n['ticks'] >= 2)
            loc = {'measure':lyric['measure'], 'note':lyric['note']}
            data = self.editor.edit(i, {**loc, 'op':'pitch', 'delta':1}, data['revision'])
            original_pitch = lyric['midi']; edited = next(n for n in data['notes'] if (n['measure'],n['note']) == (loc['measure'],loc['note']))
            self.assertEqual(edited['midi'], original_pitch + 1)
            # Splitting a note makes a safe empty attack; clear the tie so it accepts lyrics.
            data = self.editor.edit(i, {**loc, 'op':'insert', 'midi':original_pitch + 1}, data['revision'])
            lyrics_before = [n['lyric'] for n in data['notes'] if n['lyric']]
            # Free the last lyric destination without losing a source syllable.
            last = next(n for n in reversed(data['notes']) if n['midi'] is not None and n['lyric'])
            # Most drafts have a rest outro; insertion provides a destination when needed.
            data = self.editor.edit(i, {'measure':last['measure'],'note':last['note'],'op':'insert','midi':last['midi']}, data['revision'])
            data = self.editor.edit(i, {**loc,'op':'shift','direction':1}, data['revision'])
            self.assertEqual([n['lyric'] for n in data['notes'] if n['lyric']], lyrics_before)
            data = self.editor.edit(i, {**loc,'op':'chord','symbol':'F#m7'}, data['revision'])
            root = parse(data['xml'])
            self.assertEqual(len(root.findall('./part/measure')), len(before.findall('./part/measure')))
            self.assertEqual(len(root.findall('./part')), 1)
            self.assertFalse(any(m['problem'] for m in data['measures']))
            # XML import/export through the actual MuseScore executable.
            folder = self.editor.folder(i)
            out = folder / 'roundtrip.musicxml'; score = folder / 'roundtrip.mscz'
            subprocess.run([MUSESCORE,'-o',str(score),str(folder / 'leadsheet.work.musicxml')],check=True,capture_output=True,timeout=180)
            subprocess.run([MUSESCORE,'-o',str(out),str(score)],check=True,capture_output=True,timeout=180)
            imported = ET.parse(out)
            self.assertEqual(len(imported.findall('.//lyric/text')), len(root.findall('.//lyric/text')))
            self.assertEqual([n.text for n in imported.findall('.//lyric/text')], [n.text for n in root.findall('.//lyric/text')])
            self.assertTrue(imported.findall('.//harmony/kind'))
            imported_model = model(parse(out.read_text(encoding='utf-8')))
            self.assertEqual([n['midi'] for n in imported_model['notes']], [n['midi'] for n in data['notes']])
            self.assertEqual([n['ticks'] / n['divisions'] for n in imported_model['notes']], [n['ticks'] / n['divisions'] for n in data['notes']])
            self.assertTrue(any(h.findtext('root/root-step') == 'F' and h.findtext('root/root-alter') == '1' and h.findtext('kind') == 'minor-seventh' for h in imported.findall('.//harmony')))

    def test_original_autosave_undo_redo_and_stale_revision(self):
        data = self.editor.load('0'); original = data['xml']
        data = self.command(data, {'op':'pitch','delta':1})
        self.assertEqual((self.editor.folder('0') / 'leadsheet.musicxml').read_text(encoding='utf-8-sig'), original)
        self.assertEqual((self.editor.folder('0') / 'leadsheet.musicxml.orig').read_text(encoding='utf-8-sig'), original)
        with self.assertRaises(ValueError):
            self.command({'revision':'stale'}, {'op':'pitch','delta':1})
        data = self.command(data, {'op':'undo'}); self.assertEqual(data['xml'], original)
        data = self.command(data, {'op':'redo'}); self.assertNotEqual(data['xml'], original)
        self.assertEqual(Editor(self.library).load('0')['xml'], data['xml'])

    def test_failed_operations_are_transactional(self):
        data = self.editor.load('0')
        loc = next(n for n in data['notes'] if n['lyric'])
        with self.assertRaises(ValueError):
            self.command(data, {'op':'rest','measure':loc['measure'],'note':loc['note']})
        self.assertEqual(self.editor.load('0')['xml'], data['xml'])
        with self.assertRaises(ValueError):
            self.command(data, {'op':'chord','symbol':'garbage'})
        self.assertEqual(self.editor.load('0')['xml'], data['xml'])

    def test_short_split_and_measure_lifecycle(self):
        data = self.editor.load('0')
        n = next(n for n in data['notes'] if n['ticks'] == 1)
        data = self.command(data, {'op':'split','measure':n['measure'],'note':n['note']})
        self.assertFalse(any(m['problem'] for m in data['measures']))
        count = len(data['measures'])
        data = self.command(data, {'op':'insertMeasure'})
        self.assertEqual(len(data['measures']), count + 1)
        data = self.command(data, {'op':'deleteMeasure','measure':1})
        self.assertEqual(len(data['measures']), count)
        self.assertFalse(any(m['problem'] for m in data['measures']))
        data = self.command(data, {'op':'deleteMeasure','measure':0})
        self.assertEqual(data['measures'][0]['divisions'],8)
        self.assertFalse(any(m['problem'] for m in data['measures']))

    def test_duration_and_chord_deletion(self):
        data = self.editor.load('0')
        n = next(n for n in data['notes'] if n['ticks'] == n['divisions'] and not n['tieStart'] and not n['tieStop'])
        loc = {'measure':n['measure'],'note':n['note']}
        data = self.command(data, {**loc,'op':'duration','type':'eighth','dot':False})
        self.assertFalse(any(m['problem'] for m in data['measures']))
        data = self.command(data, {**loc,'op':'duration','type':'quarter','dot':False})
        self.assertFalse(any(m['problem'] for m in data['measures']))
        data = self.command(data, {**loc,'op':'chord','symbol':'Bbmaj7'})
        data = self.command(data, {**loc,'op':'chord','symbol':''})
        self.assertFalse(any(c['ticks'] == n['beat'] * n['divisions'] for c in data['measures'][n['measure']]['chords']))

    def test_pickup_meter_tempo_key_and_remove_rest(self):
        data = self.editor.load('0')
        data = self.command(data, {'op':'insertMeasure'})
        data = self.command(data, {'op':'duration','measure':1,'type':'half','dot':False})
        data = self.command(data, {'op':'deleteRest','measure':1,'note':1})
        self.assertTrue(data['measures'][1]['problem'])
        data = self.command(data, {'op':'measure','measure':1,'beats':4,'beatType':4,'fifths':-2,'bpm':90,'pickup':True})
        self.assertFalse(data['measures'][1]['problem'])
        self.assertEqual(data['measures'][1]['bpm'],90)
        self.assertEqual(data['measures'][1]['fifths'],-2)
        self.assertTrue(data['measures'][1]['pickup'])
        data = self.command(data, {'op':'measure','measure':1,'beats':2,'beatType':4,'fifths':0,'bpm':100,'pickup':False})
        self.assertFalse(data['measures'][1]['problem'])
        self.assertEqual(data['measures'][1]['expected'],8)
        data = self.command(data, {'op':'pitch','measure':1,'midi':60})
        data = self.command(data, {'op':'pitch','measure':1,'delta':1,'stayInKey':True})
        self.assertEqual(next(n['midi'] for n in data['notes'] if n['measure'] == 1),62)

    def test_paths_and_entities(self):
        for name in ('../outside', 'C:/Windows', '0/../..'):
            with self.assertRaises(ValueError): self.editor.folder(name)
        with self.assertRaises(ValueError): parse('<!ENTITY x "x"><score-partwise/>')

    def test_routes_and_isolated_vocal_cache(self):
        calls = []
        def demucs(source, want, cache_dir=None):
            calls.append(cache_dir); cache_dir.mkdir(parents=True); (cache_dir / 'vocals.wav').write_bytes(b'test stem')
        releases = self.library / '_agent' / 'distrokid' / 'releases'; releases.mkdir(parents=True)
        for i in ('0','1'):
            manifest = json.loads((self.editor.folder(i) / 'leadsheet-input.json').read_text(encoding='utf-8'))
            audio = self.library / (i + '.wav'); audio.write_bytes(b'test source')
            (releases / (i + '.json')).write_text(json.dumps({'title':manifest['title'],'audio_original':str(audio)}),encoding='utf-8')
        app = FastAPI(); router = APIRouter(prefix='/audio-editor'); mount(router,self.library,demucs); app.include_router(router)
        client = TestClient(app)
        self.assertEqual(len(client.get('/audio-editor/sheets/list').json()), 2)
        self.assertEqual(client.get('/audio-editor/sheets').status_code,200)
        data = client.get('/audio-editor/sheets/load',params={'song':'0'}).json()
        result = client.post('/audio-editor/sheets/edit',json={'song':'0','revision':data['revision'],'command':{'op':'pitch','delta':1}})
        self.assertEqual(result.status_code,200)
        self.assertEqual(client.get('/audio-editor/sheets/asset/not-allowed').status_code,404)
        self.assertEqual(client.get('/audio-editor/sheets/load',params={'song':'../outside'}).status_code,409)
        self.assertEqual(calls, [])
        for i in ('0','1'):
            self.assertEqual(client.head('/audio-editor/sheets/audio',params={'song':i}).status_code,200)
            self.assertEqual(client.post('/audio-editor/sheets/vocals',json={'song':i}).status_code,200)
        import time
        for _ in range(100):
            if all(client.get('/audio-editor/sheets/vocals',params={'song':i}).json()['status'] == 'done' for i in ('0','1')): break
            time.sleep(.01)
        self.assertEqual(len(calls),2)
        self.assertNotEqual(calls[0],calls[1])
        self.assertTrue(all(p.is_relative_to(self.editor.root / '.editor_audio') for p in calls))

    def test_failed_export_preserves_every_file(self):
        folder = self.editor.folder('0'); before = {p.name:p.read_bytes() for p in folder.iterdir() if p.is_file()}
        data = self.editor.load('0')
        with patch('sheet_render.render',side_effect=RuntimeError('test CLI failure')):
            with self.assertRaises(RuntimeError): self.editor.export('0',data['revision'],True,MUSESCORE)
        self.assertEqual(before,{p.name:p.read_bytes() for p in folder.iterdir() if p.is_file()})

    def test_final_export_only_on_fixture_explicit_review_and_draft_preserved(self):
        data = self.editor.load('0'); folder = self.editor.folder('0')
        draft_hash = hashlib.sha256((folder / 'leadsheet_DRAFT.pdf').read_bytes()).hexdigest()
        result = self.editor.export('0',data['revision'],False,MUSESCORE)
        self.assertFalse(result['reviewed']); self.assertFalse((folder / 'leadsheet_FINAL.pdf').exists())
        result = self.editor.export('0',result['data']['revision'],True,MUSESCORE)
        self.assertTrue(result['data']['review']['reviewed'])
        self.assertTrue(result['data']['review']['reviewedAt'])
        self.assertEqual(hashlib.sha256((folder / 'leadsheet_DRAFT.pdf').read_bytes()).hexdigest(),draft_hash)
        text = subprocess.run(['pdftotext','-enc','UTF-8',str(folder / 'leadsheet_FINAL.pdf'),'-'],check=True,capture_output=True).stdout.decode('utf-8')
        self.assertNotIn('DRAFT',text)
        self.assertIn('Zura Alexandria',text)
        self.assertEqual(len(self.editor.songs()),2)  # export backups are not songs
        keep = FIXTURES / 'pdf-sample'; keep.mkdir(exist_ok=True)
        shutil.copy2(folder / 'leadsheet_FINAL.pdf',keep / 'test-only_FINAL.pdf')
        shutil.copy2(folder / 'leadsheet_CORRECTION.pdf',keep / 'test-only_CORRECTION.pdf')


if __name__ == '__main__':
    unittest.main(verbosity=2)
