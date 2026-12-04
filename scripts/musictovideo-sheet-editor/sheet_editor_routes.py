"""Attach to the existing MP3 editor router; only sheet work copies change on edit."""
import hashlib
import threading
from pathlib import Path

from fastapi import HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel

from sheet_editor import Editor


class EditRequest(BaseModel):
    song: str
    revision: str
    command: dict


class ExportRequest(BaseModel):
    song: str
    revision: str
    reviewed: bool = False


class SongRequest(BaseModel):
    song: str


def mount(router, library, demucs):
    editor = Editor(library)
    assets = Path(__file__).parent
    jobs = {}
    job_lock = threading.Lock()

    def call(function, *args):
        try:
            return function(*args)
        except (ValueError, IndexError, KeyError) as error:
            raise HTTPException(409, str(error)) from error

    def stem_key(song):
        audio = editor.audio(song)
        fingerprint = f'{audio}|{audio.stat().st_size}|{audio.stat().st_mtime_ns}'
        return hashlib.sha256(fingerprint.encode()).hexdigest(), audio

    @router.get('/sheets')
    def page():
        return FileResponse(assets / 'sheet_editor.html', headers={'Cache-Control': 'no-store'})

    @router.get('/sheets/asset/{name}')
    def asset(name: str):
        files = {'editor.js': assets / 'sheet_editor.js',
                 'osmd.js': assets / 'vendor' / 'opensheetmusicdisplay.min.js'}
        if name not in files:
            raise HTTPException(404)
        return FileResponse(files[name], media_type='text/javascript')

    @router.get('/sheets/list')
    def songs():
        return call(editor.songs)

    @router.get('/sheets/load')
    def load(song: str):
        return call(editor.load, song)

    @router.post('/sheets/edit')
    def edit(request: EditRequest):
        return call(editor.edit, request.song, request.command, request.revision)

    @router.post('/sheets/export')
    def export(request: ExportRequest):
        executable = r'C:\Program Files\MuseScore 4\bin\MuseScore4.exe'
        return call(editor.export, request.song, request.revision, request.reviewed, executable)

    @router.get('/sheets/pdf')
    def pdf(song: str, final: bool = False):
        folder = call(editor.folder, song)
        name = 'leadsheet_FINAL.pdf' if final else 'leadsheet_CORRECTION.pdf'
        if not (folder / name).is_file():
            raise HTTPException(404)
        return FileResponse(folder / name, media_type='application/pdf')

    @router.head('/sheets/audio')
    @router.get('/sheets/audio')
    def audio(song: str, vocals: bool = False):
        if vocals:
            key, _ = call(stem_key, song)
            path = editor.root / '.editor_audio' / key / 'vocals.wav'
            if not path.is_file():
                raise HTTPException(409, 'ჯერ ვოკალი გამოყავით')
        else:
            path = call(editor.audio, song)
        return FileResponse(path)

    @router.get('/sheets/vocals')
    def vocals_status(song: str):
        key, _ = call(stem_key, song)
        path = editor.root / '.editor_audio' / key / 'vocals.wav'
        return {'status': 'done'} if path.exists() else jobs.get(key, {'status': 'idle'})

    @router.post('/sheets/vocals')
    def vocals(request: SongRequest):
        key, source = call(stem_key, request.song)
        with job_lock:
            if jobs.get(key, {}).get('status') == 'running':
                return jobs[key]
            jobs[key] = {'status': 'running'}
        def run():
            try:
                # Separate per source fingerprint. Never reuse the global MP3 editor cache.
                demucs(source, 'vocals', cache_dir=editor.root / '.editor_audio' / key)
                jobs[key] = {'status': 'done'}
            except Exception as error:
                jobs[key] = {'status': 'error', 'error': str(error)[-500:]}
        threading.Thread(target=run, daemon=True).start()
        return jobs[key]
