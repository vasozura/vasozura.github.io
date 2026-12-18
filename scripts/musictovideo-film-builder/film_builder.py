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


def save(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + '.' + uuid.uuid4().hex + '.tmp')
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')
    os.replace(tmp, path)


def job_dir(job_id):
    if not re.fullmatch(r'[a-f0-9]{32}', job_id):
        raise ValueError('პროექტის ნომერი არასწორია')
    return ROOT / job_id


def load(job_id):
    return json.loads((job_dir(job_id) / 'job.json').read_text(encoding='utf-8'))


def persist(job):
    job['updated_at'] = time.time()
    save(job_dir(job['id']) / 'job.json', job)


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
    if quality not in RESOLUTIONS or not math.isfinite(seconds) or not 5 <= seconds <= 10:
        raise ValueError('აირჩიეთ 480/720/1080 და 5–10 წამი')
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
    persist(job)
    return job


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
        while not run['done']:
            time.sleep(2)
            if (job_dir(job['id']) / 'STOP').exists():
                self.cli.cancel(run['run_id'])
            run = self.cli.snapshot(run['run_id'], log_lines=8)
        if run['state'] != 'ok' or run.get('errors') or run.get('skipped'):
            raise RuntimeError('Wan2GP: ' + json.dumps(run, ensure_ascii=False))
        return max(0, (run.get('finished_at') or time.time()) - (run.get('started_at') or time.time()))

    def images(self, job, scene, queue):
        reference = scene.get('reference', '')
        if reference:
            settings = json.loads((self.app / 'defaults' / (REFERENCE_MODEL + '.json')).read_text(encoding='utf-8'))
            settings.pop('model', None)  # model metadata/embedded LoRA resolved by Wan2GP
            settings.update(model_type=REFERENCE_MODEL, image_mode=1,
                prompt=scene['prompt'] + '\nUse the reference for character identity and visual style; '
                    'compose the new scene described above, including its setting, pose and framing.',
                resolution=RESOLUTIONS[job['quality']], video_prompt_type='I',
                image_prompt_type='', image_start=None, image_end=None,
                image_refs=[str(artifact(job, reference))], seed=42, repeat_generation=1)
            save(queue, settings)
            return queue
        from generator.wan_queue import build_image_queue
        return build_image_queue([{'clip_index': scene['number'], 'wan_prompt': scene['prompt']}],
            job['id'][:8], queue.with_suffix('.zip'), resolution=RESOLUTIONS[job['quality']],
            model_type=getattr(self.cfg, 'Z_IMAGE_MODEL', 'z_image'), steps=getattr(self.cfg, 'Z_IMAGE_STEPS', 8))

    def base(self, job, scene, queue):
        from generator.wan_queue import build_wan_queue
        return build_wan_queue([{'clip_index': scene['number'], 'wan_prompt': scene['prompt'],
            'start_image_file': str(artifact(job, scene['image'])), 'start': 0, 'end': job['seconds']}],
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
    suffixes = {'.png', '.jpg', '.jpeg', '.webp'} if kind == 'image' else {'.mp4', '.mov', '.mkv'}
    files = [p for p in output.rglob('*') if p.suffix.lower() in suffixes and p.is_file()]
    if len(files) != 1:
        raise RuntimeError(f'{key}: expected one final media output, found {len(files)}; retained for review')
    elapsed = time.monotonic() - start
    result = dict(path=files[0].relative_to(root).as_posix(),
                  seconds=render_seconds if render_seconds is not None else elapsed,
                  elapsed_including_gpu_wait=elapsed)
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
    for entry in candidates:
        src = (root / entry['path']).resolve()
        if src.is_relative_to((root / 'work').resolve()) and src.is_file():
            src.unlink()
    for path in archive.iterdir():
        if re.fullmatch(r'\d{3}\.mp4', path.name) and path.is_file():
            path.unlink()
    if not any(archive.iterdir()):
        archive.rmdir()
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
            if action in ('images', 'bases', 'chain', 'pilot'):
                for scene in job['scenes']:
                    if action in ('images', 'pilot') and not scene['image']:
                        scene['image'] = execute(job, runtime, 'image', scene)['path']
                        persist(job)
                    if action in ('bases', 'pilot') and not scene['base']:
                        if not scene['image']:
                            raise ValueError('ჯერ სურათები მოამზადეთ და გადახედეთ')
                        scene['base'] = execute(job, runtime, 'base', scene)['path']
                        persist(job)
                    if action in ('chain', 'pilot') and not scene['final']:
                        if not scene['base']:
                            raise ValueError('ჯერ საყრდენი ვიდეოები მოამზადეთ და გადახედეთ')
                        for index in range(len(scene['steps']), len(scene['dynamic'])):
                            scene['steps'].append(execute(job, runtime, 'dynamic', scene, index))
                            persist(job)
                        finalize_scene(job, scene)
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
        except Exception as error:
            job.update(state='error', error=str(error))
        persist(job)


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
        with (job_dir(job['id']) / 'worker.log').open('ab') as log:
            subprocess.Popen([sys.executable, str(HERE / 'film_builder.py'), '--worker', job['id']],
                cwd=HERE, stdout=log, stderr=log, creationflags=FLAGS)
    return job


def edit(job, payload):
    n = int(payload['scene'])
    scene = next(s for s in job['scenes'] if s['number'] == n)
    if 'prompt' in payload:
        if scene['base']:
            raise ValueError('საყრდენი ვიდეოს შეცვლამდე გამოიყენეთ თავიდან გენერაცია')
        scene['prompt'] = str(payload['prompt']).strip()
    if 'trim' in payload:
        start, end = map(float, payload['trim'])
        src = artifact(job, scene['final'])
        if not 0 <= start < end <= media_info(src)['duration']:
            raise ValueError('ჭრის დრო არასწორია')
        dst = job_dir(job['id']) / 'final' / f'trim_{n}_{uuid.uuid4().hex[:8]}.mp4'
        subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-n', '-ss', str(start), '-i', str(src),
                        '-t', str(end-start), '-c:v', 'libx264', '-c:a', 'aac', str(dst)], check=True, creationflags=FLAGS)
        scene['final'] = dst.relative_to(job_dir(job['id'])).as_posix()
    if payload.get('regenerate'):
        # Revision receipts and finals retained; fresh namespace for new attempts.
        receipts = job_dir(job['id']) / 'receipts'
        for p in receipts.glob('*') if receipts.exists() else []:
            if p.name.startswith((f'base_{n}_', f'dynamic_{n}_')):
                p.rename(p.with_name('old_' + uuid.uuid4().hex[:8] + '_' + p.name))
        scene.update(base='', steps=[], final='')
        # finalize_scene uses a new numbered file for each revision.
        old = job_dir(job['id']) / 'final' / f'scene{n:03d}.mp4'
        if old.exists():
            old.rename(old.with_name(f'old_{uuid.uuid4().hex[:8]}_{old.name}'))
    job.pop('merged', None)
    job.pop('upscaled', None)
    (job_dir(job['id']) / 'receipts' / 'upscale_0_0.json').unlink(missing_ok=True)
    persist(job)
    return job


def merge(job, order):
    if sorted(order) != sorted(s['number'] for s in job['scenes']):
        raise ValueError('რიგი უნდა შეიცავდეს ყველა სცენას ერთხელ')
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
        return FileResponse(HERE / 'film_builder.html', media_type='text/html')

    @api.get('/jobs')
    def jobs():
        return sorted([json.loads(p.read_text(encoding='utf-8')) for p in ROOT.glob('*/job.json')], key=lambda j: j['created_at'], reverse=True)

    @api.post('/jobs')
    async def new(request: Request):
        try:
            return create(await request.json())
        except (ValueError, KeyError) as error:
            raise HTTPException(400, str(error))

    @api.get('/jobs/{job_id}')
    def get(job_id: str):
        return load(job_id)

    @api.get('/jobs/{job_id}/file')
    def file(job_id: str, path: str):
        return FileResponse(artifact(load(job_id), path))

    @api.post('/jobs/{job_id}/{action}')
    async def mutate(job_id: str, action: str, request: Request):
        try:
            if action == 'stop':
                (job_dir(job_id) / 'STOP').touch()
                return load(job_id)
            if action in ('images', 'bases', 'chain', 'pilot', 'upscale'):
                return launch(load(job_id), action)
            with idle_job(job_id):
                pending = job_dir(job_id) / 'pending.json'
                if pending.exists() and time.time() - pending.stat().st_mtime < 30:
                    raise ValueError('პროექტი რიგშია — დაელოდეთ მუშის გაშვებას')
                job = load(job_id)
                if action == 'edit':
                    return edit(job, await request.json())
                if action == 'merge':
                    return merge(job, [int(n) for n in (await request.json())['order']])
                if action == 'upload':
                    form = await request.form()
                    kind, n = str(form['kind']), int(form['scene'])
                    if kind not in ('reference', 'image', 'base'):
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
                    if kind == 'base':
                        media_info(dst)
                    else:
                        from PIL import Image
                        with Image.open(dst) as image:
                            image.verify()
                    if kind == 'image' and n == 0:
                        raise ValueError('საწყისი სურათი ატვირთეთ ცალკეული სცენისთვის; საერთო სურათი Reference-ია')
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
