"""Isolated acceptance fixture, never points at real Film Builder jobs or GPU."""
import os
from pathlib import Path
import sys
import tempfile
from fastapi import FastAPI
from fastapi.responses import FileResponse
import uvicorn

import film_builder as fb
from install import install

fixture = Path(os.environ['FILM_FIXTURE'])
fixture.mkdir(parents=True, exist_ok=True)
fb.ROOT = fixture / 'jobs'
fb.FILMS = fixture / 'Films'
target = fixture / 'Program'
target.mkdir(exist_ok=True)
for name in ('main.py', 'ui.html'):
    (target / name).write_bytes((Path(r'D:\Prog\MusicToVideo\Program') / name).read_bytes())
install(target)
app = FastAPI()
app.include_router(fb.router())

@app.get('/studio')
def studio():
    return FileResponse(target / 'ui.html', media_type='text/html')

uvicorn.run(app, host='127.0.0.1', port=8037)
