"""Bounded, fetch-only PC3 maintenance. Never submits or retries render jobs."""
import argparse
from contextlib import contextmanager
from datetime import datetime, timezone
import json
from pathlib import Path
import subprocess
import sys
import time

from client import Client, safe_name, write_json


@contextmanager
def state_lock(state):
    """OS lock is released after crashes; the retained file is not a stale lock."""
    path = Path(state) / '.fetch-hourly.lock'
    with path.open('a+b') as handle:
        handle.seek(0, 2)
        if handle.tell() == 0:
            handle.write(b'0')
            handle.flush()
        handle.seek(0)
        if sys.platform == 'win32':
            import msvcrt
            acquire = lambda: msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            release = lambda: msvcrt.locking(handle.fileno(), msvcrt.LK_UNLCK, 1)
        else:
            import fcntl
            acquire = lambda: fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
            release = lambda: fcntl.flock(handle, fcntl.LOCK_UN)
        try:
            acquire()
        except OSError:
            yield False
            return
        try:
            yield True
        finally:
            release()


def fetch_one(share, state, job_id, ffprobe):
    safe_name(job_id)
    root = Path(state) / job_id
    # No remote lookup for completed jobs; no search/import of unknown jobs.
    local = json.loads((root / 'local.json').read_text(encoding='utf-8'))
    if local.get('status') == 'fetched':
        return 'fetched (already local)'
    return Client(share, state, ffprobe).fetch(root)


def run_cycle(share, state, ffprobe='ffprobe', job_timeout=300, budget=2700):
    state = Path(state).resolve()
    state.mkdir(parents=True, exist_ok=True)
    with state_lock(state) as acquired:
        if not acquired:
            return {'status': 'skipped (another hourly fetch is running)'}
        started = time.monotonic()
        report = {'started': datetime.now(timezone.utc).isoformat(), 'jobs': []}
        roots = [root for root in sorted(state.iterdir()) if root.is_dir()
                 and not root.is_symlink() and (root / 'local.json').is_file()]
        try:
            previous = json.loads((state / 'fetch-hourly-latest.json').read_text(encoding='utf-8'))
            last_job = previous.get('cursor')
            names = [root.name for root in roots]
            if last_job in names:
                offset = names.index(last_job) + 1
                roots = roots[offset:] + roots[:offset]
        except (OSError, ValueError, AttributeError):
            pass
        for root in roots:
            remaining = budget - (time.monotonic() - started)
            if remaining <= 0:
                report['deferred'] = 'time budget exhausted; next hourly run resumes'
                break
            executable = Path(sys.executable)
            if executable.name.lower() == 'pythonw.exe':
                executable = executable.with_name('python.exe')
            command = [str(executable), str(Path(__file__).resolve()),
                       '--share', str(share), '--state', str(state),
                       '--ffprobe', ffprobe, '--job', root.name]
            try:
                result = subprocess.run(command, capture_output=True, text=True,
                                        encoding='utf-8', errors='replace',
                                        timeout=min(job_timeout, remaining),
                                        creationflags=subprocess.CREATE_NO_WINDOW if sys.platform == 'win32' else 0)
                entry = {'job': root.name, 'status': result.stdout.strip(),
                         'returncode': result.returncode}
                if result.returncode:
                    entry['error'] = result.stderr.strip()[-2000:]
            except subprocess.TimeoutExpired:
                entry = {'job': root.name, 'status': 'pending (fetch timed out)'}
            report['jobs'].append(entry)
            report['cursor'] = root.name
        report['finished'] = datetime.now(timezone.utc).isoformat()
        write_json(state / 'fetch-hourly-latest.json', report)
        return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--share', required=True)
    parser.add_argument('--state', required=True)
    parser.add_argument('--ffprobe', default='ffprobe')
    parser.add_argument('--job-timeout', type=int, default=300)
    parser.add_argument('--budget', type=int, default=2700)
    parser.add_argument('--job', help=argparse.SUPPRESS)
    args = parser.parse_args()
    if not 1 <= args.job_timeout <= 1800 or not 1 <= args.budget <= 2700:
        parser.error('job timeout must be 1..1800 and budget 1..2700 seconds')
    if args.job:
        try:
            print(fetch_one(args.share, args.state, args.job, args.ffprobe))
        except OSError:
            print('pending (I/O unavailable; next hourly run resumes)')
        return
    report = run_cycle(args.share, args.state, args.ffprobe, args.job_timeout, args.budget)
    print(json.dumps(report, ensure_ascii=True))
    if any(row.get('returncode', 0) for row in report.get('jobs', [])):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
