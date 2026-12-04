"""Install only this extension into the local MusicToVideo Program. Back up first."""
import hashlib
import shutil
import sys
from datetime import datetime
from pathlib import Path

SOURCE = Path(__file__).resolve().parent
TARGET = Path(r'D:\Prog\MusicToVideo\Program')
ROOT = SOURCE.parent.parent


def install():
    stamp = datetime.now().strftime('%Y-%m-%d_%H%M%S_%f')
    py = TARGET / 'audio_editor.py'
    html = TARGET / 'audio_editor.html'
    for path in (py, html):
        shutil.copy2(path, path.with_name(path.name + '.bak_' + stamp))
    text = py.read_text(encoding='utf-8')
    old = 'def _demucs_vocals(src: Path, want: str) -> Path:'
    new = 'def _demucs_vocals(src: Path, want: str, cache_dir: Path = None) -> Path:'
    if old in text:
        text = text.replace(old, new, 1)
        start = text.index(new)
        end = text.index('\nAUDIO_OUT =', start)
        block = text[start:end]
        block = block.replace('    cached = STEMS /', '    stem_dir = Path(cache_dir) if cache_dir is not None else STEMS\n    cached = stem_dir /', 1)
        block = block.replace('STEMS.mkdir(', 'stem_dir.mkdir(').replace('raw = STEMS /', 'raw = stem_dir /').replace('str(STEMS / wav.name)', 'str(stem_dir / wav.name)')
        text = text[:start] + block + text[end:]
    elif new not in text:
        raise RuntimeError('Unexpected demucs helper signature; refusing integration')
    if '# Sheet correction extension' not in text:
        text += '\n\n# Sheet correction extension — local-only work copies, explicit human review.\nfrom sheet_editor_routes import mount as _mount_sheet_editor\n_mount_sheet_editor(router, config.LIB_ROOT, _demucs_vocals)\n'
    compile(text, str(py), 'exec')
    ui = html.read_text(encoding='utf-8')
    if 'id="sheetCorrectionCard"' not in ui:
        marker = '<div class="wrap">'
        if marker not in ui:
            raise RuntimeError('Unexpected audio editor layout; refusing integration')
        card = '''
  <div class="card" id="sheetCorrectionCard">
    <details><summary style="cursor:pointer;font-size:18px;color:#9deaff">🎼 ნოტების კორექცია</summary>
    <p class="muted" style="margin:10px 0">ხელით შეასწორეთ lead-sheet: ნოტები, მარცვლები და აკორდები. ორიგინალები დაცულია. <a href="/audio-editor/sheets" target="_blank" style="color:#9deaff">გახსნა ცალკე ფანჯარაში ↗</a></p>
    <iframe data-sheet-src="/audio-editor/sheets" title="ნოტების კორექცია" style="width:100%;height:1160px;border:0;border-radius:10px"></iframe>
    </details>
  </div>
  <script>document.querySelector('#sheetCorrectionCard details').addEventListener('toggle',function(){const f=this.querySelector('iframe');if(this.open&&!f.src)f.src=f.dataset.sheetSrc;});</script>
'''
        ui = ui.replace(marker, marker + card, 1)
    for name in ('sheet_editor.py', 'sheet_editor_routes.py', 'sheet_render.py', 'sheet_editor.html', 'sheet_editor.js'):
        shutil.copy2(SOURCE / name, TARGET / name)
    vendor = TARGET / 'vendor'; vendor.mkdir(exist_ok=True)
    package = ROOT / 'node_modules' / 'opensheetmusicdisplay'
    shutil.copy2(package / 'build' / 'opensheetmusicdisplay.min.js', vendor / 'opensheetmusicdisplay.min.js')
    for name in ('LICENSE', 'LICENSE.md', 'LICENSE.txt'):
        if (package / name).exists():
            shutil.copy2(package / name, vendor / 'opensheetmusicdisplay.LICENSE'); break
    py.write_text(text, encoding='utf-8'); html.write_text(ui, encoding='utf-8')
    library = TARGET.parent / 'Library' / '_agent' / 'sheets'
    shutil.copy2(SOURCE / 'EDITOR_README.md', library / 'EDITOR_README.md')
    print('Installed; backups:', stamp)
    print('OSMD SHA256:', hashlib.sha256((vendor / 'opensheetmusicdisplay.min.js').read_bytes()).hexdigest())


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    install()
