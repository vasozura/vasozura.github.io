"""QA only: installed MP3 router with copies of real sheets and test-only audio."""
import json
import os
import shutil
import sys
import uuid
import wave
from pathlib import Path

import uvicorn
from fastapi import FastAPI

REPO = Path(__file__).resolve().parents[2]
LIBRARY = REPO / 'tmp' / 'sheet-editor-browser' / uuid.uuid4().hex
source = Path(r'D:\Prog\MusicToVideo\Library\_agent\sheets')
for i, xml in enumerate(sorted(source.glob('**/leadsheet.musicxml'))):
    if any(part == 'editor_backups' or part.startswith('sheet-export-') for part in xml.relative_to(source).parts):
        continue
    folder = LIBRARY / '_agent' / 'sheets' / str(i); folder.mkdir(parents=True)
    for name in ('leadsheet.musicxml', 'review.json', 'notes.md', 'leadsheet-input.json'):
        shutil.copy2(xml.parent / name, folder / name)
    if i == 0:
        # Silence just proves the media synchronization path, not audible quality.
        audio = LIBRARY / 'fixture.wav'
        with wave.open(str(audio), 'wb') as wav:
            wav.setnchannels(1); wav.setsampwidth(2); wav.setframerate(8000); wav.writeframes(b'\0\0' * 8000 * 300)
        manifest = json.loads((folder / 'leadsheet-input.json').read_text(encoding='utf-8'))
        releases = LIBRARY / '_agent' / 'distrokid' / 'releases'; releases.mkdir(parents=True)
        (releases / 'fixture.json').write_text(json.dumps({'title':manifest['title'],'audio_original':str(audio)}), encoding='utf-8')
os.environ['MV_LIBRARY_ROOT'] = str(LIBRARY)
sys.path.insert(0, r'D:\Prog\MusicToVideo\Program')
import audio_editor
app = FastAPI(); app.include_router(audio_editor.router)
print('Fixture library:', LIBRARY, flush=True)
uvicorn.run(app, host='127.0.0.1', port=18761, log_level='warning')
