"""Submit one resumable 480p two-scene/two-prompt pilot; never duplicate it."""
from pathlib import Path
import json
import sys

PROGRAM = Path(r'D:\Prog\MusicToVideo\Program')
sys.path.insert(0, str(PROGRAM))
import film_builder as fb

marker = fb.ROOT / 'pilot_2026-12-14.json'
if marker.exists():
    job = fb.load(json.loads(marker.read_text(encoding='utf-8'))['id'])
    print(json.dumps({'id': job['id'], 'state': job['state'], 'error': job['error']}, ensure_ascii=False))
else:
    job = fb.create(dict(name='Film Builder pilot 2026-12-14', quality=480, seconds=5,
        base='1. A peaceful Georgian mountain valley at dawn. Wide shot, realistic landscape, no people, locked camera.\n\n2. A peaceful river through a Georgian forest. Wide shot, realistic landscape, no people, locked camera.',
        dynamic='1.1 The same mountain valley. Thin clouds slowly move over the distant peaks. Very gentle forward camera movement.\n\n1.2 The same valley and mountains. Morning light gradually brightens the meadow. Calm steady camera.\n\n2.1 The same river and forest. Water flows gently over the stones. Calm steady camera.\n\n2.2 The same river and forest. A light breeze moves the leaves. Very gentle backward camera movement.'))
    fb.save(marker, {'id': job['id'], 'note': '2 bases + 4 continuation clips, 480p, 5 seconds per new clip; automatic GPU gate'})
    fb.launch(job, 'pilot')
    print(json.dumps({'id': job['id'], 'state': 'queued', 'path': str(fb.job_dir(job['id']))}, ensure_ascii=False))
