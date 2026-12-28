"""Local Film Builder. Persistent jobs; only private job directories are cleaned.

Installed beside main.py. CLI workers survive HTTP server restarts. Wan2GP and
its settings are read-only; queues use explicit predecessor paths (V), equivalent
to resolving the UI's Continue Last Video (L) without a shared gallery.
"""
from __future__ import annotations

import argparse
import contextlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time
import uuid

HERE = Path(__file__).resolve().parent
ROOT = Path(os.environ.get('FILM_BUILDER_ROOT', str(HERE.parent / 'Library' / '_agent' / 'film_builder')))
FILMS = Path(os.environ.get('FILM_BUILDER_FILMS', r'D:\Clip\Films'))
RESOLUTIONS = {480: '832x480', 720: '1280x720', 1080: '1920x1080'}
MODEL = 'vace_14B_fusionix'
REFERENCE_MODEL = 'krea2_turbo_edit'
FLAGS = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
ACTIVE = ('queued', 'waiting_gpu', 'running', 'paused')


def save(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + '.' + uuid.uuid4().hex + '.tmp')
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')
    try:
        # 2026-12-20: 6 tries (~1 s) was not enough — job 5001's worker died on WinError 5
        # while job.json was briefly held by a reader. Retry for up to ~15 s.
        for attempt in range(40):
            try:
                os.replace(tmp, path)
                break
            except PermissionError as error:
                if getattr(error, 'winerror', None) not in (5, 32, 33) or attempt == 39:
                    raise
                time.sleep(min(.05 * (attempt + 1), .5))
    finally:
        # Only this call's temporary file; keep the previous destination intact.
        try:
            tmp.unlink(missing_ok=True)
        except OSError:
            pass


def job_dir(job_id):
    if not re.fullmatch(r'[a-f0-9]{32}', job_id):
        raise ValueError('პროექტის ნომერი არასწორია')
    return ROOT / job_id


def load(job_id):
    return json.loads((job_dir(job_id) / 'job.json').read_text(encoding='utf-8'))


def persist(job):
    job['updated_at'] = time.time()
    save(job_dir(job['id']) / 'job.json', job)


def status(job_id):
    """A released OS lock detects dead workers, even if their final save failed.

    Report without writing: a read request must work when persistence is broken.
    The launch grace period covers the handoff from parent to child.
    """
    job = load(job_id)
    if job['state'] not in ACTIVE or job['state'] == 'paused':
        return job
    if time.time() - job.get('updated_at', job['created_at']) < 30:
        return job
    try:
        with idle_job(job_id):
            job = load(job_id)
            if job['state'] in ACTIVE:
                job.update(state='error', error='მუშა შეწყდა. შეამოწმეთ worker.log და ხელახლა გაუშვით ეტაპი; შენახული შედეგები დარჩენილია.')
    except OSError:
        pass  # A worker still owns the lock (including while waiting for the GPU).
    return job


def set_mode(job, mode):
    if mode not in ('generate', 'direct'):
        raise ValueError('არასწორი გაშვების რეჟიმი')
    if mode != job.get('start_mode', 'direct') and any(s['base'] or s['steps'] or s['final'] for s in job['scenes']):
        raise ValueError('რეჟიმის შესაცვლელად ჯერ საყრდენი ვიდეოები თავიდან გენერაციაზე მონიშნეთ')
    job['start_mode'] = mode
    persist(job)
    return job


def numbered(text, dynamic=False):
    """Numbered paragraphs may span lines. Reject duplicates, gaps and orphans."""
    pattern = r'(?m)^\s*(\d+)\.(\d+)[.):]?\s+(.+)' if dynamic else r'(?m)^\s*(\d+)[.):]\s+(.+)'
    matches = list(re.finditer(pattern, text.strip()))
    text = text.strip()
    if not matches or text[:matches[0].start()].strip():
        raise ValueError(('Scene dynamic' if dynamic else 'Scene base') + ': თითო აბზაცი დაიწყეთ სცენის ნომრით (მაგ. ' + ('499.06 ...' if dynamic else '499. ...') + ')')
    result = {}
    for i, match in enumerate(matches):
        key = (int(match[1]), int(match[2])) if dynamic else int(match[1])
        start = match.start(3 if dynamic else 2)
        prompt = text[start:matches[i + 1].start() if i + 1 < len(matches) else len(text)].strip()
        if key in result or not prompt or len(prompt) > 10000:
            raise ValueError('გამეორებული ნომერი ან არასწორი პრომპტი')
        result[key] = prompt
    return result


def create(payload):
    name = str(payload['name']).strip()
    if not name or len(name) > 100 or re.search(r'[<>:"/\\|?*\x00-\x1f]', name) or name in ('.', '..') or name.endswith(('.', ' ')):
        raise ValueError('ფილმის სახელი არასწორია')
    if re.fullmatch(r'(?i)(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?', name):
        raise ValueError('ფილმის სახელი დაცულია Windows-ში')
    quality, seconds = int(payload['quality']), float(payload['seconds'])
    if quality not in RESOLUTIONS or not math.isfinite(seconds) or not 3 <= seconds <= 10:
        raise ValueError('აირჩიეთ 480/720/1080 და 3–10 წამი')
    bases, dynamics = numbered(payload['base']), numbered(payload['dynamic'], True)
    if not bases:
        raise ValueError('Scene base video ცარიელია')
    if any(scene not in bases for scene, _ in dynamics):
        raise ValueError('დინამიკურ პრომპტს საყრდენი სცენა არ აქვს')
    scenes = []
    for n, prompt in sorted(bases.items()):
        parts = sorted((p, value) for (s, p), value in dynamics.items() if s == n)
        if not parts:
            raise ValueError(f'სცენა {n}-ს არცერთი გაგრძელება არ აქვს ({n}.xx)')
        scenes.append({'number': n, 'prompt': prompt, 'dynamic': [v for _, v in parts], 'image': '', 'base': '', 'final': '', 'steps': []})
    job = dict(id=uuid.uuid4().hex, name=name, quality=quality, seconds=seconds,
               scenes=scenes, order=sorted(bases), state='draft', error='', action='', created_at=time.time())
    return set_mode(job, payload.get('start_mode', 'generate'))


@contextlib.contextmanager
def locked(path, blocking=False):
    """OS lock releases on process death; no stale PID/lock-file guessing."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open('a+b') as stream:
        if stream.tell() == 0:
            stream.write(b'0')
            stream.flush()
        stream.seek(0)
        if os.name == 'nt':
            import msvcrt
            msvcrt.locking(stream.fileno(), msvcrt.LK_LOCK if blocking else msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(stream, fcntl.LOCK_EX | (0 if blocking else fcntl.LOCK_NB))
        try:
            yield
        finally:
            stream.seek(0)
            if os.name == 'nt':
                msvcrt.locking(stream.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                fcntl.flock(stream, fcntl.LOCK_UN)


def idle_job(job_id):
    return locked(job_dir(job_id) / 'worker.lock')


@contextlib.contextmanager
def try_idle(job_id):
    """Yields True with the job lock held, or False when a worker owns the job."""
    lock = idle_job(job_id)
    try:
        lock.__enter__()
    except OSError:
        yield False
        return
    try:
        yield True
    finally:
        lock.__exit__(None, None, None)


# --- Generation queue control (Claude 2026-12-20, owner request) -------------------------
# control.json is separate from job.json: the worker owns job.json while running, so the
# queue, per-scene skip/hold/remove, global pause and deferred scene changes live here and
# the worker re-reads it between scenes. Nothing here deletes media files.
QUEUE_KEYS = ('queue', 'skip', 'hold', 'removed')


def read_control(job):
    numbers = [s['number'] for s in job['scenes']]
    try:
        c = json.loads((job_dir(job['id']) / 'control.json').read_text(encoding='utf-8'))
    except (OSError, ValueError):
        c = {}
    c['original'] = [n for n in c.get('original') or sorted(numbers) if n in numbers]
    c['original'] += [n for n in sorted(numbers) if n not in c['original']]
    queue = [n for n in c.get('queue') or c['original'] if n in numbers]
    c['queue'] = list(dict.fromkeys(queue + [n for n in c['original'] if n not in queue]))
    for key in ('skip', 'hold', 'removed'):
        c[key] = sorted({n for n in c.get(key, []) if n in numbers})
    c['paused'] = bool(c.get('paused'))
    c.setdefault('history', [])
    c.setdefault('overrides', {})
    return c


@contextlib.contextmanager
def control_edit(job):
    with locked(job_dir(job['id']) / 'control.lock', blocking=True):
        c = read_control(job)
        yield c
        save(job_dir(job['id']) / 'control.json', c)


def view(job):
    c = read_control(job)
    job['control'] = {k: c[k] for k in QUEUE_KEYS + ('original', 'paused')}
    job['control'].update(undo=len(c['history']), pending=sorted(int(k) for k in c['overrides']))
    job['summary'] = progress_summary(job, c)
    return job


def progress_summary(job, control=None):
    c = control or read_control(job)
    done = total = 0
    times = []
    action = job.get('action', 'pilot')
    for s in job['scenes']:
        if s['number'] in set(c['removed'] + c['skip'] + c['hold']):
            continue
        image = action == 'images' or job.get('start_mode') == 'generate'
        base = action in ('bases', 'chain', 'pilot')
        chain = action in ('chain', 'pilot')
        total += int(image) + int(base) + (len(s['dynamic']) if chain else 0)
        done += int(image and bool(s['image'])) + int(base and bool(s['base']))
        done += (len(s['dynamic']) if s['final'] else len(s['steps'])) if chain else 0
        times.extend(p['seconds'] for p in s['steps'] if p.get('seconds', 0) > 0)
        times.extend(s[k]['seconds'] for k in ('image_result', 'base_result')
                     if s.get(k, {}).get('seconds', 0) > 0)
    average = sum(times) / len(times) if times else None
    return dict(done=done, total=total, percent=round(100 * done / total, 1) if total else 0,
                eta_seconds=(total - done) * average if average else None,
                scene=job.get('current_scene'), step=job.get('current_step'))


def gallery(job, scene=0, offset=0, limit=12):
    """Bounded response; never create thousands of video elements in the panel."""
    if offset < 0 or not 1 <= limit <= 48:
        raise ValueError('Invalid gallery page')
    entries = []
    for s in job['scenes']:
        if scene and s['number'] != scene:
            continue
        for kind, step, path, timestamp in (
            [('image', 0, s['image'], s.get('image_result', {}).get('completed_at', 0)),
             ('base', 0, s['base'], s.get('base_result', {}).get('completed_at', 0))] +
            [('dynamic', i + 1, p['path'], p.get('completed_at', 0)) for i, p in enumerate(s['steps'])] +
            [('final', 0, s['final'], 0)]):
            if path:
                try:
                    file = artifact(job, path)
                except ValueError:
                    continue  # Legacy jobs may have cleaned intermediate files.
                entries.append(dict(scene=s['number'], kind=kind, step=step, path=path,
                                    completed_at=timestamp or file.stat().st_mtime))
    entries.sort(key=lambda e: (e['completed_at'], e['scene'], e['step']), reverse=True)
    return dict(total=len(entries), offset=offset, items=entries[offset:offset + limit])


def queue_op(job, op, n=None):
    with control_edit(job) as c:
        q = c['queue']
        if op in ('pause', 'resume'):
            c['paused'] = op == 'pause'
            return job
        if op == 'undo':
            if not c['history']:
                raise ValueError('დასაბრუნებელი აღარაფერია')
            c.update(c['history'].pop())
            return job
        before = {k: list(c[k]) for k in QUEUE_KEYS}
        if op == 'reset_all':
            c.update(queue=list(c['original']), skip=[], hold=[])
        else:
            n = int(n)
            if n not in q:
                raise ValueError(f'სცენა {n} ვერ მოიძებნა')
            i = q.index(n)
            if op == 'up' and i > 0:
                q[i - 1], q[i] = q[i], q[i - 1]
            elif op == 'down' and i < len(q) - 1:
                q[i + 1], q[i] = q[i], q[i + 1]
            elif op in ('top', 'bottom'):
                q.remove(n)
                q.insert(0, n) if op == 'top' else q.append(n)
            elif op in ('skip', 'hold', 'remove'):
                key = {'remove': 'removed'}.get(op, op)
                c[key] = sorted(set(c[key]) | {n})
            elif op in ('unskip', 'unhold', 'restore'):
                key = {'restore': 'removed'}.get(op, op[2:])
                c[key] = [m for m in c[key] if m != n]
            elif op == 'reset':
                pos = {m: k for k, m in enumerate(c['original'])}
                q.remove(n)
                q.insert(next((k for k, m in enumerate(q) if pos[m] > pos[n]), len(q)), n)
                c['skip'] = [m for m in c['skip'] if m != n]
                c['hold'] = [m for m in c['hold'] if m != n]
            elif op not in ('up', 'down'):
                raise ValueError('არასწორი რიგის მოქმედება')
        if before != {k: list(c[k]) for k in QUEUE_KEYS}:
            c['history'] = (c['history'] + [before])[-100:]
    return job


def reset_scene(job, scene, keep_base):
    """Old receipts and finals are renamed (kept), never deleted."""
    n, root = scene['number'], job_dir(job['id'])
    receipts = root / 'receipts'
    prefixes = (f'dynamic_{n}_',) if keep_base else (f'base_{n}_', f'dynamic_{n}_')
    for p in receipts.glob('*') if receipts.exists() else []:
        if p.name.startswith(prefixes):
            p.rename(p.with_name('old_' + uuid.uuid4().hex[:8] + '_' + p.name))
    scene.update(steps=[], final='')
    if not keep_base:
        scene['base'] = ''
        scene.pop('base_origin', None)
    old = root / 'final' / f'scene{n:03d}.mp4'
    if old.exists():
        old.rename(old.with_name(f'old_{uuid.uuid4().hex[:8]}_{old.name}'))


def change_scene(job, scene, ov):
    """Prompt edit / regenerate / replaced image, base or final video for one scene."""
    prompt = str(ov['prompt']).strip() if 'prompt' in ov else scene['prompt']
    if not prompt or len(prompt) > 10000:
        raise ValueError('პრომპტი არასწორია')
    dynamic = ov.get('dynamic', scene['dynamic'])
    if not isinstance(dynamic, list) or not dynamic or any(not isinstance(p, str) or not p.strip() or len(p) > 10000 for p in dynamic):
        raise ValueError('არასწორი დინამიკური პრომპტები')
    regen = ov.get('regenerate_step')
    if regen is not None:
        if isinstance(regen, bool) or not isinstance(regen, int) or not 1 <= regen <= len(scene['steps']):
            raise ValueError('აირჩიეთ უკვე გენერირებული ნაბიჯი')
        for entry in scene['steps'][:regen - 1]:
            artifact(job, entry['path'])
    retained = regen - 1 if regen is not None else len(scene['steps'])
    if dynamic[:retained] != scene['dynamic'][:retained] or len(dynamic) < retained:
        raise ValueError('მზა ნაბიჯის შესაცვლელად ჯერ აირჩიეთ თავიდან გენერაცია')
    for key in ('image', 'base', 'final'):
        if ov.get(key):
            artifact(job, ov[key])
    changed = prompt != scene['prompt']
    manual_base = scene.get('base_origin') in ('folder', 'manual')
    if ov.get('base') or ov.get('regenerate'):
        reset_scene(job, scene, keep_base=False)
    elif ov.get('image') or changed:
        reset_scene(job, scene, keep_base=manual_base)
    if changed and job.get('start_mode') == 'generate' and scene['image'] and scene.get('image_origin') != 'manual' and not ov.get('image'):
        receipt = job_dir(job['id']) / 'receipts' / f'image_{scene["number"]}_0.json'
        if receipt.exists():
            receipt.rename(receipt.with_name('old_' + uuid.uuid4().hex[:8] + '_' + receipt.name))
        scene['image'] = ''
    scene['prompt'] = prompt
    if regen is not None:
        root = job_dir(job['id'])
        for index in range(regen - 1, len(scene['steps'])):
            receipt = root / 'receipts' / f'dynamic_{scene["number"]}_{index}.json'
            if receipt.exists():
                receipt.rename(receipt.with_name('old_' + uuid.uuid4().hex[:8] + '_' + receipt.name))
        scene['steps'] = scene['steps'][:regen - 1]
        old = root / 'final' / f'scene{scene["number"]:03d}.mp4'
        if old.exists():
            old.rename(old.with_name('old_' + uuid.uuid4().hex[:8] + '_' + old.name))
        scene['final'] = ''
    scene['dynamic'] = [p.strip() for p in dynamic]
    if ov.get('image'):
        scene.update(image=ov['image'], image_origin='manual')
    if ov.get('base'):
        scene.update(base=ov['base'], base_origin='manual')
    if ov.get('final'):
        scene.update(final=ov['final'], final_origin='manual')
    job.pop('merged', None)
    job.pop('upscaled', None)
    (job_dir(job['id']) / 'receipts' / 'upscale_0_0.json').unlink(missing_ok=True)


def change(job_id, n, ov, top=True):
    """Apply now when idle; while a worker runs, defer to control.json (applied between scenes)."""
    with try_idle(job_id) as idle:
        pending = job_dir(job_id) / 'pending.json'
        if idle and pending.exists() and time.time() - pending.stat().st_mtime < 30:
            idle = False
        job = load(job_id)
        scene = next(s for s in job['scenes'] if s['number'] == n)
        if idle:
            change_scene(job, scene, ov)
            persist(job)
        else:
            with control_edit(job) as c:
                c['overrides'][str(n)] = {**c['overrides'].get(str(n), {}), **ov}
    if top:
        queue_op(job, 'top', n)
    return load(job_id)


def media_info(path):
    raw = subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0',
        '-show_entries', 'stream=width,height,r_frame_rate:format=duration', '-of', 'json', str(path)], creationflags=FLAGS)
    info = json.loads(raw)
    stream = info['streams'][0]
    return dict(duration=float(info['format']['duration']), width=int(stream['width']), height=int(stream['height']))


def artifact(job, relative):
    root = job_dir(job['id']).resolve()
    path = (root / relative).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise ValueError('ფაილი ვერ მოიძებნა')
    return path


class Runtime:
    """Use existing queue builders and GPU guard. Never modify Wan2GP defaults."""
    def __init__(self):
        import config
        from generator import wan_cli
        self.cfg, self.cli = config, wan_cli
        self.app = Path(wan_cli._resolve(config)[1])

    def run(self, job, queue, out):
        # The marker opts into wan_cli's serialized launch, idle check and watcher.
        Path(str(queue) + '.engine.json').write_text('{"engine":"wan22"}', encoding='utf-8')
        while True:
            clip_boundary(job)
            if (job_dir(job['id']) / 'STOP').exists():
                raise RuntimeError('შეჩერებულია მომხმარებლის მიერ')
            job.update(state='waiting_gpu', waiting_since=job.get('waiting_since', time.time()))
            persist(job)
            try:
                run = self.cli.start(self.cfg, queue, out, label='Film Builder ' + job['name'])
                break
            except RuntimeError as error:
                if not any(s in str(error) for s in ('GPU is busy', 'Another GPU runtime', 'already running')):
                    raise
                time.sleep(30)
        job.update(state='running', run_id=run['run_id'])
        persist(job)
        last = time.time()
        while not run['done']:
            time.sleep(2)
            if time.time() - last > 15:  # light progress for the page (job.json is large)
                last = time.time()
                job['progress'] = {'percent': run.get('percent'), 'note': str(run.get('note') or '')[:120]}
                persist(job)
            if (job_dir(job['id']) / 'STOP').exists():
                self.cli.cancel(run['run_id'])
            run = self.cli.snapshot(run['run_id'], log_lines=8)
        if run['state'] != 'ok' or run.get('errors') or run.get('skipped'):
            raise RuntimeError('Wan2GP: ' + json.dumps(run, ensure_ascii=False))
        return max(0, (run.get('finished_at') or time.time()) - (run.get('started_at') or time.time()))

    def images(self, job, scene, queue):
        # Owner 2026-12-19: images via Wan (Vace) with FIXED generated faces (job['faces']); Krea dropped
        # because it did not follow the prompt. Vace renders a short clip; execute() keeps its last frame.
        faces = face_refs(job, scene)
        if faces:
            from generator.wan_queue import build_wan_queue
            return build_wan_queue([{'clip_index': scene['number'], 'wan_prompt': scene['prompt'],
                'ref_images': faces}], job['id'][:8], queue.with_suffix('.zip'),
                resolution=RESOLUTIONS[job['quality']], video_length=5, i2v_model=MODEL, model_type=MODEL)
        from generator.wan_queue import build_image_queue
        return build_image_queue([{'clip_index': scene['number'], 'wan_prompt': scene['prompt']}],
            job['id'][:8], queue.with_suffix('.zip'), resolution=RESOLUTIONS[job['quality']],
            model_type=getattr(self.cfg, 'Z_IMAGE_MODEL', 'z_image'), steps=getattr(self.cfg, 'Z_IMAGE_STEPS', 8),
            guidance=getattr(self.cfg, 'Z_IMAGE_GUIDANCE', 0), lora=False)

    def base(self, job, scene, queue):
        from generator.wan_queue import build_wan_queue
        if job.get('start_mode', 'direct') == 'direct':
            # No first frame: Vace renders the base clip directly with the portrait reference(s).
            return build_wan_queue([{'clip_index': scene['number'], 'wan_prompt': scene['prompt'],
                'ref_images': face_refs(job, scene)}], job['id'][:8], queue.with_suffix('.zip'),
                resolution=RESOLUTIONS[job['quality']], video_length=frames(job['seconds']), i2v_model=MODEL, model_type=MODEL)
        return build_wan_queue([{'clip_index': scene['number'], 'wan_prompt': scene['prompt'],
            'start_image_file': str(artifact(job, scene['image'])), 'face_ref_files': face_refs(job, scene),
            'start': 0, 'end': job['seconds']}],
            job['id'][:8], queue.with_suffix('.zip'), resolution=RESOLUTIONS[job['quality']],
            video_length=frames(job['seconds']), i2v_model=MODEL)

    def continuation(self, job, prompt, source, queue):
        defaults = json.loads((self.app / 'defaults' / (MODEL + '.json')).read_text(encoding='utf-8'))
        defaults.pop('model', None)
        defaults.update(model_type=MODEL, prompt=prompt, resolution=RESOLUTIONS[job['quality']],
                        video_length=frames(job['seconds']), image_mode=0, image_prompt_type='V',
                        video_source=str(source), keep_frames_video_source='', video_prompt_type='',
                        sliding_window_size=81, sliding_window_overlap=5, force_fps='16',
                        seed=42, repeat_generation=1)
        save(queue, defaults)
        return queue

    def upscale(self, job, source, queue):
        save(queue, {'mode': 'edit_postprocessing', 'video_source': str(source), 'spatial_upsampling': 'flashvsr*2'})
        return queue


def face_refs(job, scene):
    """Fixed identity faces: job-level list (owner-chosen generated faces) or the scene's own reference."""
    faces = [str(artifact(job, f)) for f in (job.get('faces') or []) if f]
    if not faces and scene.get('reference'):
        faces = [str(artifact(job, scene['reference']))]
    return faces


def combined_prompt(scene, step):
    """Wan2GP gets base scene prompt + this step's dynamic (difference-only) text."""
    base = str(scene.get('prompt', '')).strip().rstrip('.')
    extra = str(scene['dynamic'][step]).strip()
    return f"{base}. {extra}" if base and extra else (base or extra)


def frames(seconds):
    return int(math.ceil(seconds * 16 / 4) * 4 + 1)


def execute(job, runtime, kind, scene=None, step=None):
    """One committed request per isolated attempt. Reuse only validated receipts."""
    root = job_dir(job['id'])
    key = f'{kind}_{scene["number"] if scene else 0}_{step if step is not None else 0}'
    receipt = root / 'receipts' / (key + '.json')
    if receipt.exists():
        result = json.loads(receipt.read_text(encoding='utf-8'))
        artifact(job, result['path'])
        return result
    # Failed/interrupted attempts stay available for diagnosis, never guessed as completed.
    attempt = root / 'work' / (key + '_' + uuid.uuid4().hex[:8])
    attempt.mkdir(parents=True)
    queue, output = attempt / 'settings.json', attempt / 'output'
    output.mkdir()
    source = None
    if kind == 'image':
        queue = runtime.images(job, scene, queue)
    elif kind == 'base':
        queue = runtime.base(job, scene, queue)
    elif kind == 'dynamic':
        previous = scene['steps'][-1]['path'] if scene['steps'] else scene['base']
        source = artifact(job, previous)
        # Owner requested staging under Wan outputs. Use an exclusively created job namespace.
        staged = runtime.app / 'outputs' / ('film_' + job['id']) / f'basevideo{scene["number"]}'
        staged.mkdir(parents=True, exist_ok=True)
        staged_source = staged / (uuid.uuid4().hex + source.suffix)
        shutil.copy2(source, staged_source)
        save(attempt / 'owned_external.json', [str(staged_source)])
        queue = runtime.continuation(job, combined_prompt(scene, step), staged_source, queue)
    elif kind == 'upscale':
        source = artifact(job, job['merged'])
        queue = runtime.upscale(job, source, queue)
    else:
        raise ValueError(kind)
    start = time.monotonic()
    render_seconds = runtime.run(job, queue, output)
    if kind == 'image':
        for clip in [p for p in output.rglob('*') if p.suffix.lower() in {'.mp4', '.mov', '.mkv'} and p.is_file()]:
            still = clip.with_suffix('.png')
            subprocess.run(['ffmpeg', '-y', '-v', 'error', '-sseof', '-0.1', '-i', str(clip), '-frames:v', '1',
                            str(still)], check=True, creationflags=FLAGS)
            clip.rename(clip.with_suffix(clip.suffix + '.src'))
    suffixes = {'.png', '.jpg', '.jpeg', '.webp'} if kind == 'image' else {'.mp4', '.mov', '.mkv'}
    files = [p for p in output.rglob('*') if p.suffix.lower() in suffixes and p.is_file()]
    if kind != 'image' and len(files) > 1:
        # 2026-12-20: with 2+ sliding windows Wan2GP saves one file per window; the longest
        # (then newest) is the complete result. Others are renamed *.window, never deleted.
        length = {p: media_info(p)['duration'] for p in files}
        best = max(files, key=lambda p: (length[p], p.stat().st_mtime))
        for p in files:
            if p != best:
                p.rename(p.with_name(p.name + '.window'))
        files = [best]
    if len(files) != 1:
        raise RuntimeError(f'{key}: expected one final media output, found {len(files)}; retained for review')
    elapsed = time.monotonic() - start
    result = dict(path=files[0].relative_to(root).as_posix(),
                  seconds=render_seconds if render_seconds is not None else elapsed,
                  elapsed_including_gpu_wait=elapsed, completed_at=time.time())
    if kind != 'image':
        result.update(media_info(files[0]))
        if not math.isfinite(result['duration']) or result['duration'] <= 0:
            raise RuntimeError('Generated video has no valid duration')
    if kind == 'dynamic' and result['duration'] < media_info(source)['duration'] + job['seconds'] - 1:
        raise RuntimeError('Continuation did not grow by the requested duration; all intermediates retained')
    save(receipt, result)
    return result


def finalize_scene(job, scene):
    root = job_dir(job['id'])
    candidates = scene['steps']
    last = candidates[-1]
    if last['duration'] < max(s['duration'] for s in candidates):
        raise RuntimeError('Last clip is not the longest; retained for review')
    # Private archive first, publish local copy last, then clean only exact job-owned files.
    archive = root / f'basevideo{scene["number"]}'
    archive.mkdir(exist_ok=True)
    destination = root / 'final' / f'scene{scene["number"]:03d}.mp4'
    destination.parent.mkdir(exist_ok=True)
    if not destination.exists():
        for index, entry in enumerate(candidates):
            src = artifact(job, entry['path'])
            dst = archive / f'{index:03d}{src.suffix}'
            shutil.copy2(src, dst)
        tmp = destination.with_suffix('.part.mp4')
        shutil.copy2(archive / f'{len(candidates)-1:03d}{Path(last["path"]).suffix}', tmp)
        os.replace(tmp, destination)
    scene['final'] = destination.relative_to(root).as_posix()
    # Never overwrite an existing owner film or another job's output.
    export = FILMS / job['name'] / job['id'] / (last['path'].split('/')[-3] + '_' + destination.name)
    export.parent.mkdir(parents=True, exist_ok=True)
    if not export.exists():
        shutil.copy2(destination, export)
    scene['export'] = str(export)
    persist(job)  # recovery can now use final rather than removed intermediate paths
    # Keep exact predecessor paths and receipts for previews and partial regeneration.
    # The work files remain authoritative; archived copies are retained as recovery media.
    for ownership in (root / 'work').glob('dynamic_*/owned_external.json'):
        for item in json.loads(ownership.read_text(encoding='utf-8')):
            path = Path(item).resolve()
            expected = Path(job['wan_outputs']).resolve() / ('film_' + job['id'])
            if path.is_relative_to(expected) and path.is_file():
                path.unlink()


def worker(job_id):
    with idle_job(job_id), locked(ROOT / 'gpu-worker.lock', blocking=True):
        job = load(job_id)
        (job_dir(job_id) / 'pending.json').unlink(missing_ok=True)
        try:
            runtime = Runtime()
            job['wan_outputs'] = str(runtime.app / 'outputs')
            action = job['action']
            job.pop('queue_note', None)
            if action in ('images', 'bases', 'chain', 'pilot'):
                run_queue(job, runtime, action)
                job['state'] = {'images': 'review_images', 'bases': 'review_bases', 'chain': 'ready', 'pilot': 'ready'}[action]
            elif action == 'upscale':
                job['upscaled'] = execute(job, runtime, 'upscale')['path']
                export = FILMS / job['name'] / job['id'] / ('upscaled_' + uuid.uuid4().hex[:8] + '.mp4')
                export.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(artifact(job, job['upscaled']), export)
                job['state'] = 'ready'
            else:
                raise ValueError('Unknown action')
            job['error'] = ''
        except PauseRequested:
            job.update(state='paused', error='')
        except Exception as error:
            job.update(state='error', error=str(error))
        job.pop('current_scene', None)
        job.pop('progress', None)
        job['stage'] = 'პაუზაზეა' if job['state'] == 'paused' else 'შეცდომა' if job['state'] == 'error' else 'დასრულდა'
        persist(job)


def finished(scene, action):
    return bool(scene['image'] if action == 'images' else scene['base'] if action == 'bases' else scene['final'])


def process_scene(job, runtime, action, scene):
    generate = job.get('start_mode', 'direct') == 'generate'
    need_base = action in ('bases', 'chain', 'pilot')
    n, total = scene['number'], len(scene['dynamic'])
    if not scene['image'] and (action == 'images' or (need_base and generate and not scene['base'])):
        clip_boundary(job)
        job['current_step'] = f'{n}.სურათი'
        stage(job, f'სცენა {n} · სურათი')
        scene['image_result'] = execute(job, runtime, 'image', scene)
        scene['image'] = scene['image_result']['path']
        persist(job)
    if need_base and not scene['base']:
        clip_boundary(job)
        job['current_step'] = f'{n}.0'
        # Claude 2026-12-19 (owner): main path = video straight from the portrait
        # reference; generated images are optional (prompt tests / first frame).
        if not generate and not face_refs(job, scene):
            raise ValueError(f'სცენა {scene["number"]}: არც პირველი კადრი აქვს და არც პორტრეტის Reference — ატვირთეთ Reference')
        stage(job, f'სცენა {n} · საყრდენი ვიდეო')
        scene['base_result'] = execute(job, runtime, 'base', scene)
        scene['base'] = scene['base_result']['path']
        persist(job)
    if action in ('chain', 'pilot') and not scene['final']:
        for index in range(len(scene['steps']), len(scene['dynamic'])):
            clip_boundary(job)
            job['current_step'] = f'{n}.{index + 1}'
            stage(job, f'სცენა {n} · გაგრძელება {index + 1}/{total}')
            scene['steps'].append(execute(job, runtime, 'dynamic', scene, index))
            persist(job)
        stage(job, f'სცენა {n} · დასრულება/შენახვა')
        finalize_scene(job, scene)


def stage(job, text):
    job.update(stage=text, progress={})
    persist(job)


class PauseRequested(Exception):
    pass


def clip_boundary(job):
    if (job_dir(job['id']) / 'STOP').exists():
        raise RuntimeError('შეჩერებულია მომხმარებლის მიერ')
    if read_control(job)['paused']:
        raise PauseRequested()


def run_queue(job, runtime, action):
    """Pick the next scene from control.json each time, so queue edits apply between scenes."""
    stop = job_dir(job['id']) / 'STOP'
    while True:
        if stop.exists():
            raise RuntimeError('შეჩერებულია მომხმარებლის მიერ')
        with control_edit(job) as c:
            changed = False
            for key in list(c['overrides']):
                ov = c['overrides'].pop(key)
                scene = next((s for s in job['scenes'] if s['number'] == int(key)), None)
                try:
                    if scene:
                        change_scene(job, scene, ov)
                        changed = True
                except Exception as error:
                    job['queue_note'] = f'სცენა {key}: ცვლილება ვერ შესრულდა — {error}'
            paused = c['paused']
            blocked = set(c['skip']) | set(c['hold']) | set(c['removed'])
            queue = list(c['queue'])
            held = [n for n in c['hold'] if n not in c['removed']]
        if changed:
            persist(job)
        if paused:
            raise PauseRequested()
        scenes = {s['number']: s for s in job['scenes']}
        todo = [n for n in queue if n not in blocked and not finished(scenes[n], action)]
        if not todo:
            left = [n for n in held if not finished(scenes[n], action)]
            if left:
                job['queue_note'] = 'შეჩერებული სცენები დარჩა: ' + ', '.join(map(str, left))
            return
        scene = scenes[todo[0]]
        job.update(current_scene=scene['number'], state='running')
        persist(job)
        process_scene(job, runtime, action, scene)


def launch(job, action):
    if action not in ('images', 'bases', 'chain', 'pilot', 'upscale'):
        raise ValueError('არასწორი მოქმედება')
    # Reserve lock until the child acknowledges startup, preventing double clicks.
    with idle_job(job['id']):
        job = load(job['id'])
        pending = job_dir(job['id']) / 'pending.json'
        if pending.exists() and time.time() - pending.stat().st_mtime < 30:
            raise ValueError('პროექტი უკვე რიგშია')
        save(pending, {'action': action})
        (job_dir(job['id']) / 'STOP').unlink(missing_ok=True)
        job.update(action=action, state='queued', error='')
        persist(job)
        queue_op(job, 'resume')  # pressing a start button also lifts a global pause
        with (job_dir(job['id']) / 'worker.log').open('ab') as log:
            subprocess.Popen([sys.executable, str(HERE / 'film_builder.py'), '--worker', job['id']],
                cwd=HERE, stdout=log, stderr=log, creationflags=FLAGS)
    return job


def edit(job, payload):
    n = int(payload['scene'])
    scene = next(s for s in job['scenes'] if s['number'] == n)
    if 'prompt' in payload or payload.get('regenerate'):
        change_scene(job, scene, {k: payload[k] for k in ('prompt', 'regenerate') if k in payload})
    if 'trim' in payload:
        start, end = map(float, payload['trim'])
        src = artifact(job, scene['final'])
        if not 0 <= start < end <= media_info(src)['duration']:
            raise ValueError('ჭრის დრო არასწორია')
        dst = job_dir(job['id']) / 'final' / f'trim_{n}_{uuid.uuid4().hex[:8]}.mp4'
        subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-n', '-ss', str(start), '-i', str(src),
                        '-t', str(end-start), '-c:v', 'libx264', '-c:a', 'aac', str(dst)], check=True, creationflags=FLAGS)
        scene['final'] = dst.relative_to(job_dir(job['id'])).as_posix()
    job.pop('merged', None)
    job.pop('upscaled', None)
    (job_dir(job['id']) / 'receipts' / 'upscale_0_0.json').unlink(missing_ok=True)
    persist(job)
    return job


def import_folder(job, folder, kind='image'):
    """Claude 2026-12-19 (owner request): take ready files from a folder IN ORDER
    (natural file-name sort: 2 before 10) — 1st file -> 1st scene, 2nd -> 2nd, ...
    kind='image': the scene's first frame (start image of its base video).
    kind='base':  a ready base video (the scene skips base generation)."""
    if kind not in ('image', 'base'):
        raise ValueError('არასწორი ტიპი')
    src = Path(str(folder).strip().strip('"'))
    if not src.is_dir():
        raise ValueError('საქაღალდე ვერ მოიძებნა: ' + str(src))
    exts = ('.png', '.jpg', '.jpeg', '.webp') if kind == 'image' else ('.mp4', '.mov', '.mkv')
    scenes = {s['number']: s for s in job['scenes']}
    natural = lambda p: [int(t) if t.isdigit() else t.lower() for t in re.split(r'(\d+)', p.name)]
    files = sorted((p for p in src.iterdir() if p.is_file() and p.suffix.lower() in exts), key=natural)
    used, skipped = [], []
    found = dict(zip(sorted(scenes), files))
    skipped += [f'{p.name}: სცენა აღარ დარჩა' for p in files[len(found):]]
    for n, path in sorted(found.items()):
        scene = scenes[n]
        if scene['steps'] or scene['final'] or (kind == 'image' and scene['base']):
            skipped.append(f'{path.name}: სცენა {n}-ს უკვე აქვს ვიდეო (ჯერ თავიდან გენერაცია)')
            continue
        try:
            if kind == 'image':
                from PIL import Image
                with Image.open(path) as image:
                    image.verify()
            elif media_info(path)['duration'] <= 0:
                raise ValueError
        except Exception:
            skipped.append(f'{path.name}: ფაილი დაზიანებულია')
            continue
        dst = job_dir(job['id']) / 'uploads' / (uuid.uuid4().hex + path.suffix.lower())
        dst.parent.mkdir(exist_ok=True)
        shutil.copy2(path, dst)
        scene[kind] = dst.relative_to(job_dir(job['id'])).as_posix()
        if kind == 'image':
            scene['image_origin'] = 'manual'
        else:
            scene['base_origin'] = 'folder'
        used.append(n)
    if not used:
        raise ValueError('ვერცერთი ფაილი ვერ დაემთხვა სცენას. ' + '; '.join(skipped[:5]))
    missing = [n for n in scenes if not scenes[n][kind]]
    if job['state'] not in ACTIVE:
        job.update(state='review_images' if kind == 'image' else 'review_bases', error='')
    job.setdefault('folder_imports', {})[kind] = dict(folder=str(src), used=len(used), missing=len(missing), skipped=skipped[:50], at=time.time())
    job['folder_import'] = job['folder_imports'][kind]
    persist(job)
    return job


def browse_folder(start=''):
    """Native Windows folder dialog on this PC (server and browser are the same machine)."""
    code = ('import sys,tkinter as t;from tkinter import filedialog as f;r=t.Tk();r.withdraw();'
            'r.attributes("-topmost",True);print(f.askdirectory(initialdir=sys.argv[1] or None,title="აირჩიეთ საქაღალდე") or "")')
    out = subprocess.run([sys.executable, '-c', code, start or ''], capture_output=True, text=True, encoding='utf-8', timeout=600)
    return str(Path(out.stdout.strip())) if out.stdout.strip() else ''


def merge(job, order):
    removed = set(read_control(job)['removed'])
    if sorted(order) != sorted(s['number'] for s in job['scenes'] if s['number'] not in removed):
        raise ValueError('რიგი უნდა შეიცავდეს ყველა (არაამოღებულ) სცენას ერთხელ')
    paths = [artifact(job, next(s for s in job['scenes'] if s['number'] == n)['final']) for n in order]
    sizes = [media_info(p) for p in paths]
    width, height = sizes[0]['width'], sizes[0]['height']
    # Filter concat normalizes generated/replaced/trimmed clips without shell quoting.
    args = ['ffmpeg', '-v', 'error', '-nostdin', '-n']
    for path in paths:
        args += ['-i', str(path)]
    filters = ';'.join(f'[{i}:v]scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=16,setpts=PTS-STARTPTS[v{i}]' for i in range(len(paths)))
    filters += ';' + ''.join(f'[v{i}]' for i in range(len(paths))) + f'concat=n={len(paths)}:v=1:a=0[out]'
    dst = job_dir(job['id']) / 'final' / ('film_' + uuid.uuid4().hex[:8] + '.mp4')
    subprocess.run(args + ['-filter_complex', filters, '-map', '[out]', '-c:v', 'libx264', '-crf', '18', str(dst)], check=True, creationflags=FLAGS)
    job.update(order=order, merged=dst.relative_to(job_dir(job['id'])).as_posix())
    job.pop('upscaled', None)
    (job_dir(job['id']) / 'receipts' / 'upscale_0_0.json').unlink(missing_ok=True)
    persist(job)
    export = FILMS / job['name'] / job['id'] / dst.name
    export.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(dst, export)
    return job


def router():
    from fastapi import APIRouter, HTTPException, Request
    from fastapi.responses import FileResponse
    # Request is resolved from module globals by FastAPI with future annotations.
    globals()['Request'] = Request
    api = APIRouter(prefix='/film-builder')

    @api.get('/panel')
    def panel():
        return FileResponse(HERE / 'film_builder.html', media_type='text/html', headers={'Cache-Control': 'no-store'})

    @api.get('/jobs')
    def jobs():
        return sorted([status(p.parent.name) for p in ROOT.glob('*/job.json')], key=lambda j: j['created_at'], reverse=True)

    @api.post('/jobs')
    async def new(request: Request):
        try:
            return create(await request.json())
        except (ValueError, KeyError) as error:
            raise HTTPException(400, str(error))

    @api.get('/browse')
    def browse(start: str = ''):
        # Sync def -> FastAPI runs it in a thread, so the dialog does not block other requests.
        return {'folder': browse_folder(start)}

    @api.get('/jobs/{job_id}')
    def get(job_id: str):
        return view(status(job_id))

    @api.get('/jobs/{job_id}/file')
    def file(job_id: str, path: str):
        return FileResponse(artifact(load(job_id), path))

    @api.get('/jobs/{job_id}/gallery')
    def previews(job_id: str, scene: int = 0, offset: int = 0, limit: int = 12):
        try:
            return gallery(load(job_id), scene, offset, limit)
        except ValueError as error:
            raise HTTPException(400, str(error))

    @api.post('/jobs/{job_id}/{action}')
    async def mutate(job_id: str, action: str, request: Request):
        result = await do(job_id, action, request)
        return view(result)

    async def do(job_id, action, request):
        try:
            if action == 'stop':
                (job_dir(job_id) / 'STOP').touch()
                return load(job_id)
            if action in ('images', 'bases', 'chain', 'pilot', 'upscale'):
                return launch(load(job_id), action)
            if action == 'queue':
                body = await request.json()
                job = load(job_id)
                queue_op(job, str(body['op']), body.get('scene'))
                if body['op'] == 'resume' and job['state'] == 'paused':
                    with try_idle(job_id) as idle:
                        restart = idle
                    if restart:
                        return launch(job, job['action'])
                return load(job_id)
            if action == 'edit':
                body = await request.json()
                if 'trim' not in body:
                    ov = {k: body[k] for k in ('prompt', 'regenerate', 'dynamic', 'regenerate_step') if k in body}
                    return change(job_id, int(body['scene']), ov, bool(body.get('top', True)))
            if action == 'upload':
                form = await request.form()
                kind, n = str(form['kind']), int(form['scene'])
                if kind not in ('reference', 'image', 'base', 'final'):
                    raise ValueError('არასწორი ფაილის ტიპი')
                upload = form['file']
                ext = Path(upload.filename).suffix.lower()
                if ext not in ({'.png', '.jpg', '.jpeg', '.webp'} if kind in ('reference', 'image') else {'.mp4', '.mov', '.mkv'}):
                    raise ValueError('ფაილის ტიპი არასწორია')
                dst = job_dir(job_id) / 'uploads' / (uuid.uuid4().hex + ext)
                dst.parent.mkdir(exist_ok=True)
                with dst.open('xb') as out:
                    shutil.copyfileobj(upload.file, out)
                await upload.close()
                if kind in ('base', 'final'):
                    if media_info(dst)['duration'] <= 0:
                        raise ValueError('ვიდეო დაზიანებულია')
                else:
                    from PIL import Image
                    with Image.open(dst) as image:
                        image.verify()
                if kind != 'reference':
                    if n == 0:
                        raise ValueError('ფაილი ატვირთეთ ცალკეული სცენისთვის')
                    rel = dst.relative_to(job_dir(job_id)).as_posix()
                    return change(job_id, n, {kind: rel}, str(form.get('top', '1')) == '1')
            with idle_job(job_id):
                pending = job_dir(job_id) / 'pending.json'
                if pending.exists() and time.time() - pending.stat().st_mtime < 30:
                    raise ValueError('პროექტი რიგშია — დაელოდეთ მუშის გაშვებას')
                job = load(job_id)
                if action == 'mode':
                    return set_mode(job, (await request.json())['start_mode'])
                if action == 'edit':
                    return edit(job, await request.json())
                if action == 'folder':
                    body = await request.json()
                    return import_folder(job, body['folder'], body.get('kind', 'image'))
                if action == 'merge':
                    return merge(job, [int(n) for n in (await request.json())['order']])
                if action == 'upload':  # reference only (image/base/final handled above)
                    targets = job['scenes'] if n == 0 else [next(s for s in job['scenes'] if s['number'] == n)]
                    if any(s['steps'] or s['final'] or (kind in ('reference', 'image') and s['base']) for s in targets):
                        raise ValueError('ჯერ თავიდან გენერაცია აირჩიეთ')
                    for scene in targets:
                        if kind == 'reference':
                            if scene.get('image_origin') != 'manual':
                                scene['image'] = ''
                            receipt = job_dir(job_id) / 'receipts' / f'image_{scene["number"]}_0.json'
                            if receipt.exists():
                                receipt.rename(receipt.with_name('old_' + uuid.uuid4().hex + '_' + receipt.name))
                        scene[kind] = dst.relative_to(job_dir(job_id)).as_posix()
                        if kind == 'image':
                            scene['image_origin'] = 'manual'
                    persist(job)
                    return job
                raise ValueError('არასწორი მოქმედება')
        except (ValueError, KeyError, StopIteration, OSError) as error:
            raise HTTPException(409, str(error))
    return api


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--worker', required=True)
    args = parser.parse_args()
    # Parent holds the job lock briefly while spawning.
    time.sleep(1)
    worker(args.worker)
