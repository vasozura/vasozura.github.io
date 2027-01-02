"""Standalone PC3 queue transport. No credentials, app mutations, or remote deletions.

Python standard library; run with --help. Local state retains every submitted zip.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import uuid
import zipfile
from datetime import datetime, timezone


def digest(path):
    h = hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda: f.read(4 * 1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def write_json(path, value):
    path = Path(path)
    tmp = path.with_name(path.name + '.' + uuid.uuid4().hex + '.tmp')
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')
    os.replace(tmp, path)


def safe_name(name):
    if (not isinstance(name, str) or not name or name in ('.', '..')
            or any(c in name for c in '/\\:') or name.endswith(('.', ' '))
            or re.search(r'[\x00-\x1f<>"|?*]', name)
            or name.split('.')[0].upper() in {'CON', 'PRN', 'AUX', 'NUL'}
            or re.match(r'^(COM|LPT)[1-9](\.|$)', name, re.I)):
        raise ValueError('Unsafe filename: ' + repr(name))
    return name


def queue_loras(path):
    """Validate self-contained WanStudio/WanGP archive without changing its bytes."""
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
        if len(names) != len(set(names)):
            raise ValueError('Duplicate ZIP members')
        for n in names:
            safe_name(n)
        tasks = json.loads(z.read('queue.json'))
        if not isinstance(tasks, list) or not tasks:
            raise ValueError('queue.json must contain tasks')
        loras = set()
        assets = ('image_start', 'image_end', 'image_refs', 'video_source',
                  'video_guide', 'image_guide', 'video_mask', 'image_mask',
                  'audio_guide', 'audio_guide2', 'audio_source', 'custom_guide')
        for task in tasks:
            p = task['params']
            if not p.get('model_type'):
                raise ValueError('Task has no model_type')
            if p.get('output_filename'):
                safe_name(p['output_filename'])
            for key in assets:
                values = p.get(key) or []
                if isinstance(values, str):
                    values = [values]
                for name in values:
                    safe_name(name)
                    if name not in names:
                        raise ValueError('Unbundled queue asset: ' + name)
            for name in p.get('activated_loras', []):
                loras.add(safe_name(name))
        return sorted(loras)


def copy_verified(source, target):
    """Never overwrite a conflicting file. Interrupted partial copies stay hidden."""
    source, target = Path(source), Path(target)
    expected = digest(source)
    if target.exists():
        if digest(target) != expected:
            raise ValueError('Existing file has different SHA-256: ' + str(target))
        return False
    tmp = target.with_name('.' + target.name + '.' + uuid.uuid4().hex + '.partial')
    shutil.copyfile(source, tmp)
    if tmp.stat().st_size != source.stat().st_size or digest(tmp) != expected:
        raise ValueError('Copy verification failed: ' + str(tmp))
    # Windows rename refuses an existing target, including a concurrent sender.
    if target.exists():
        if digest(target) != expected:
            raise ValueError('Concurrent conflicting file: ' + str(target))
        return False
    tmp.rename(target)
    return True


class Client:
    def __init__(self, share, state, ffprobe='ffprobe'):
        self.share, self.state = Path(share), Path(state)
        self.ffprobe = ffprobe
        self.state.mkdir(parents=True, exist_ok=True)

    def online(self):
        try:
            return all((self.share / n).is_dir() for n in
                       ('inbox', 'running', 'done', 'failed', 'outbox', 'loras'))
        except OSError:
            return False

    def prepare(self, queue, job_id, source, destination, lora_dir=None,
                project=None, shots=None, priority=0, required_loras=None):
        if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,79}', job_id):
            raise ValueError('Invalid job ID')
        if source not in ('pipeline_studio', 'musictovideo'):
            raise ValueError('Invalid job source')
        loras = sorted(set(queue_loras(queue)) | {safe_name(n) for n in (required_loras or [])})
        root = self.state / job_id
        root.mkdir(exist_ok=False)
        copy_verified(queue, root / 'queue.zip')
        local_loras = root / 'loras'
        local_loras.mkdir()
        for name in loras:
            if not lora_dir:
                raise ValueError('Queue uses LoRAs; supply --lora-dir')
            copy_verified(Path(lora_dir) / name, local_loras / name)
        meta = dict(job_id=job_id, source=source, priority=priority,
                    created=datetime.now(timezone.utc).isoformat())
        if project:
            meta['project'] = project
        if shots:
            meta['shots'] = shots
        write_json(root / 'job.json', meta)
        write_json(root / 'local.json', dict(destination=str(Path(destination).resolve()),
                   status='pending', queue_sha256=digest(root / 'queue.zip')))
        return root

    def send(self, root):
        root = Path(root)
        local = json.loads((root / 'local.json').read_text(encoding='utf-8'))
        if not self.online():
            return 'pending (share offline)'
        job = root.name
        for phase in ('running', 'done', 'failed'):
            existing = self.share / phase / job
            if existing.exists():
                if digest(existing / 'queue.zip') != local['queue_sha256']:
                    raise ValueError('Job ID collision: ' + job)
                return phase
        target = self.share / 'inbox' / job
        target.mkdir(exist_ok=True)
        if (target / 'READY').exists():
            if digest(target / 'queue.zip') != local['queue_sha256']:
                raise ValueError('READY job ID collision: ' + job)
            return 'waiting'
        for lora in (root / 'loras').iterdir():
            copy_verified(lora, self.share / 'loras' / lora.name)
        copy_verified(root / 'queue.zip', target / 'queue.zip')
        copy_verified(root / 'job.json', target / 'job.json')
        # Marker is the last write, after queue/metadata/LoRA hash checks.
        (target / 'READY').touch(exist_ok=False)
        local['status'] = 'waiting'
        write_json(root / 'local.json', local)
        return 'waiting'

    def status(self, root):
        local = json.loads((root / 'local.json').read_text(encoding='utf-8'))
        if local.get('status') == 'fetched':
            return 'fetched'
        if not self.online():
            return 'pending (share offline)'
        if (self.share / 'outbox' / root.name / 'REJECTED').is_file():
            return 'rejected'
        for phase in ('failed', 'outbox', 'done', 'running', 'inbox'):
            if (self.share / phase / root.name).exists():
                return dict(outbox='done', inbox='waiting').get(phase, phase)
        return 'pending'

    def fetch(self, root):
        root = Path(root)
        if not self.online():
            return 'pending (share offline)'
        outbox = self.share / 'outbox' / root.name
        if (outbox / 'REJECTED').is_file():
            return 'rejected'
        receipt = outbox / 'DONE.json'
        if not receipt.is_file():
            return self.status(root)
        info = json.loads(receipt.read_text(encoding='utf-8-sig'))
        names = info.get('files')
        if (info.get('job_id') != root.name or info.get('errors')
                or not isinstance(names, list) or not names or len(names) != len(set(names))):
            raise ValueError('Invalid DONE receipt')
        for name in names:
            safe_name(name)
            if Path(name).suffix.lower() not in ('.mp4', '.webm', '.mov', '.mkv'):
                raise ValueError('Unexpected result type')
        local = json.loads((root / 'local.json').read_text(encoding='utf-8'))
        dest = Path(local['destination'])
        dest.mkdir(parents=True, exist_ok=True)
        files = []
        for name in names:
            source, target = outbox / name, dest / name
            if source.stat().st_size == 0:
                raise ValueError('Empty result: ' + name)
            copy_verified(source, target)
            probe = subprocess.run([self.ffprobe, '-v', 'error', '-show_streams',
                    '-show_format', '-of', 'json', str(target)], check=True,
                    capture_output=True, text=True, timeout=60,
                    creationflags=subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0)
            media = json.loads(probe.stdout)
            videos = [s for s in media.get('streams', []) if s.get('codec_type') == 'video']
            if (not videos or int(videos[0].get('width', 0)) <= 0
                    or int(videos[0].get('height', 0)) <= 0
                    or float(media.get('format', {}).get('duration', 0)) <= 0):
                raise ValueError('Invalid video: ' + name)
            files.append(dict(name=name, bytes=target.stat().st_size,
                              sha256=digest(target), probe=media))
        audit = dict(job_id=root.name, fetched=datetime.now(timezone.utc).isoformat(),
                     files=files, worker=info)
        write_json(dest / 'PC3_FETCH.json', audit)
        # A failed/interrupted fetch never acknowledges completion remotely.
        if not (outbox / 'FETCHED').exists():
            write_json(outbox / 'FETCHED', dict(job_id=root.name,
                       fetched=audit['fetched'], files=[f['sha256'] for f in files]))
        local['status'] = 'fetched'
        write_json(root / 'local.json', local)
        return 'fetched'


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--share', required=True)
    p.add_argument('--state', required=True)
    p.add_argument('--ffprobe', default='ffprobe')
    sub = p.add_subparsers(dest='command', required=True)
    send = sub.add_parser('send')
    send.add_argument('--queue', required=True)
    send.add_argument('--job-id', required=True)
    send.add_argument('--source', choices=['pipeline_studio', 'musictovideo'], required=True)
    send.add_argument('--destination', required=True)
    send.add_argument('--lora-dir')
    send.add_argument('--required-lora', action='append', default=[],
                      help='Also sync a model-inherited LoRA without activating it twice')
    send.add_argument('--project')
    send.add_argument('--shots', nargs='*')
    send.add_argument('--priority', type=int, default=0)
    sync = sub.add_parser('sync-loras')
    sync.add_argument('--lora-dir', required=True)
    sync.add_argument('--name', action='append', required=True)
    for command in ('retry', 'fetch', 'status'):
        sub.add_parser(command)
    args = p.parse_args()
    client = Client(args.share, args.state, args.ffprobe)
    if args.command == 'sync-loras':
        if not client.online():
            print('pending (share offline); rerun sync-loras when connected')
            return
        for name in args.name:
            safe_name(name)
            copied = copy_verified(Path(args.lora_dir) / name, client.share / 'loras' / name)
            print(name + ': ' + ('copied and hash verified' if copied else 'same hash; skipped'))
        return
    if args.command == 'send':
        root = client.prepare(args.queue, args.job_id, args.source, args.destination,
                              args.lora_dir, args.project, args.shots, args.priority, args.required_lora)
        try:
            print(root.name + ': ' + client.send(root))
        except OSError:
            print(root.name + ': pending (I/O unavailable; retry retained locally)')
        return
    for root in sorted(client.state.iterdir()):
        if root.is_dir() and (root / 'local.json').is_file():
            try:
                action = {'retry': client.send, 'fetch': client.fetch, 'status': client.status}[args.command]
                print(root.name + ': ' + action(root))
            except OSError:
                print(root.name + ': pending (I/O unavailable; retry retained locally)')


if __name__ == '__main__':
    main()
