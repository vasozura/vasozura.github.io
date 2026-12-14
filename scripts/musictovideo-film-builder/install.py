"""Small idempotent MusicToVideo extension installer with backups and receipts."""
from pathlib import Path
import argparse
import hashlib
import json
import re
import shutil
import time

HERE = Path(__file__).resolve().parent
IMPORT = '\n# Film Builder extension\nfrom film_builder import router as _film_router\napp.include_router(_film_router())\n'
PANEL = '''
  <!-- Film Builder extension -->
  <iframe id="filmBuilderPanel" src="/film-builder/panel" title="ფილმის აწყობა"
    style="display:block;width:100%;height:1050px;border:0;margin-top:18px;border-radius:12px"></iframe>
  <script>window.addEventListener('message', function(e) {
    var f=document.getElementById('filmBuilderPanel');
    if(e.origin===location.origin && e.source===f.contentWindow && e.data && Number.isFinite(e.data.filmBuilderHeight))
      f.style.height=Math.max(400,e.data.filmBuilderHeight+20)+'px';
  });</script>
'''


def install(target):
    main, ui = target / 'main.py', target / 'ui.html'
    raw_main, raw_ui = main.read_bytes(), ui.read_bytes()
    main_newline = '\r\n' if b'\r\n' in raw_main else '\n'
    ui_newline = '\r\n' if b'\r\n' in raw_ui else '\n'
    source, html = raw_main.decode('utf-8').replace('\r\n', '\n'), raw_ui.decode('utf-8').replace('\r\n', '\n')
    # Must register before uvicorn.run, never append after the blocking entry point.
    if '# Film Builder extension' not in source:
        marker = 'if __name__ == "__main__":'
        if marker not in source:
            marker = "if __name__ == '__main__':"
        if source.count(marker) != 1:
            raise RuntimeError('Cannot uniquely locate main entry point')
        source = source.replace(marker, IMPORT + '\n' + marker)
    if '<!-- Film Builder extension -->' in html:
        html, count = re.subn(r'\n  <!-- Film Builder extension -->.*?</script>\n', lambda _: PANEL, html, flags=re.S)
        if count != 1:
            raise RuntimeError('Cannot uniquely update existing Film Builder panel')
    else:
        # Slide-video block is the last child of the full-width studio card.
        start = html.index('id="slideVideoBlock"')
        marker = '\n</div>\n\n<script>'
        location = html.find(marker, start)
        if location < 0:
            raise RuntimeError('Cannot locate studio card below slide-video block')
        html = html[:location] + '\n' + PANEL + html[location:]
    compile(source, str(main), 'exec')
    stamp = time.strftime('%Y%m%d_%H%M%S')
    backup = target / ('_film_builder_backup_' + stamp)
    backup.mkdir(exist_ok=False)
    receipt = {}
    for name, content in [('main.py', source.replace('\n', main_newline).encode('utf-8')), ('ui.html', html.replace('\n', ui_newline).encode('utf-8')),
                          ('film_builder.py', (HERE / 'film_builder.py').read_bytes()),
                          ('film_builder.html', (HERE / 'film_builder.html').read_bytes())]:
        dst = target / name
        if dst.exists():
            shutil.copy2(dst, backup / name)
        dst.write_bytes(content)
        receipt[name] = hashlib.sha256(content).hexdigest()
    (backup / 'receipt.json').write_text(json.dumps(receipt, indent=2), encoding='utf-8')
    print(json.dumps({'backup': str(backup), 'sha256': receipt}, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--target', type=Path, default=Path(r'D:\Prog\MusicToVideo\Program'))
    install(parser.parse_args().target)
