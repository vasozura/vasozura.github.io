"""Install only the reviewed Film Builder pair, preserving local changes/backups.

No server restart, GPU work, job edits, or changes to main.py/ui.html.
"""
import hashlib
import json
from pathlib import Path
import shutil
import time

HERE = Path(__file__).resolve().parent
TARGET = Path(r'D:\Prog\MusicToVideo\Program')
BASELINE = {
    'film_builder.py': 'ef61e8ae3806a400ae645f8952653dc8fce6bc24ae774b50272e4e94c6e3949e',
    'film_builder.html': '062aee8d1f69063b3b377008502aca3504499d097420d84ad01843403d73d292',
}


def install(target=TARGET):
    sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
    before = {name: sha(target / name) for name in BASELINE}
    after = {name: sha(HERE / name) for name in BASELINE}
    for name in BASELINE:
        if before[name] not in (BASELINE[name], after[name]):
            raise RuntimeError(f'{name}: local file changed since review; merge it before installing')
    if before == after:
        return {'status': 'already installed', 'sha256': after}
    backup = target / ('_film_progress_backup_' + time.strftime('%Y%m%d_%H%M%S'))
    backup.mkdir()
    for name in BASELINE:
        shutil.copy2(target / name, backup / name)
    try:
        for name in BASELINE:
            shutil.copy2(HERE / name, target / name)
            if sha(target / name) != after[name]:
                raise RuntimeError(f'{name}: installed hash mismatch')
    except Exception:
        for name in BASELINE:
            shutil.copy2(backup / name, target / name)
        raise
    result = dict(backup=str(backup), before=before, sha256=after,
                  activation='Next normal MusicToVideo start; no process restarted')
    (backup / 'receipt.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
    return result


if __name__ == '__main__':
    print(json.dumps(install(), indent=2))
