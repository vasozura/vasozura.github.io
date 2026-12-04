"""Render an editable, visibly draft-only MuseScore delivery. Python standard library only."""
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path


def render(folder: Path, executable: str, reviewed=False):
    targets = [folder / 'leadsheet.mscz', folder / 'leadsheet_DRAFT.pdf']
    if any(p.exists() for p in targets):
        raise FileExistsError('Refusing to replace an existing score or PDF')
    with tempfile.TemporaryDirectory(prefix='zura-sheet-') as temporary:
        raw = Path(temporary) / 'draft.mscx'
        def run(source, target, style_file=None):
            options = ['-S', str(style_file)] if style_file else []
            subprocess.run([executable, *options, '-o', str(target), str(source)], check=True,
                           timeout=180, creationflags=0x08000000 if sys.platform == 'win32' else 0)
            if not target.is_file() or target.stat().st_size == 0:
                raise RuntimeError(f'MuseScore did not produce {target}')
        run(folder / 'leadsheet.musicxml', raw)
        tree = ET.parse(raw)
        score = tree.find('.//Score')
        if score is None:
            raise ValueError('Missing MuseScore Score element')
        style_root = ET.Element('museScore', version='4.0')
        style = ET.SubElement(style_root, 'Style')
        settings = {
            'showFooter': '1', 'footerFirstPage': '1', 'footerOddEven': '0',
            'evenFooterC': '' if reviewed else 'DRAFT — to be corrected by the composer',
            'oddFooterC': '' if reviewed else 'DRAFT — to be corrected by the composer',
            'evenFooterL': '© 2026 Zura Alexandria',
            'oddFooterL': '© 2026 Zura Alexandria',
            'footerFontFace': 'Sylfaen', 'footerFontSize': '9',
            'lyricsOddFontFace': 'Sylfaen', 'lyricsEvenFontFace': 'Sylfaen',
            'titleFontFace': 'Sylfaen', 'titleFontSize': '18',
            'subtitleFontFace': 'Sylfaen', 'subtitleFontSize': '10',
            'composerFontFace': 'Sylfaen', 'lyricistFontFace': 'Sylfaen',
            'copyrightFontFace': 'Sylfaen', 'copyrightFontSize': '9',
        }
        for name, value in settings.items():
            el = style.find(name)
            if el is None:
                el = ET.SubElement(style, name)
            el.text = value
        source = ET.parse(folder / 'leadsheet.musicxml')
        poet = source.findtext(".//creator[@type='lyricist']", '')
        composer = source.findtext(".//creator[@type='composer']", '')
        title_lines = source.findtext('.//movement-title', '').splitlines()
        # One compact subtitle carries both credits, instead of long separate labels.
        for box in score.findall('.//VBox'):
            height = box.find('height')
            if height is not None:
                height.text = '18'
            for text in list(box.findall('Text')):
                if text.findtext('style') in ('composer', 'poet'):
                    box.remove(text)
                elif text.findtext('style') == 'title':
                    title = text.find('text')
                    title.clear()
                    title.text = title_lines[0]
            if any(t.findtext('style') == 'title' for t in box.findall('Text')):
                text = ET.SubElement(box, 'Text')
                ET.SubElement(text, 'style').text = 'subtitle'
                english = title_lines[1] if len(title_lines) > 1 else ''
                subtitle = ET.SubElement(text, 'text')
                subtitle.text = english
                ET.SubElement(subtitle, 'br').tail = f'{poet} · {composer}'
        tree.write(raw, encoding='utf-8', xml_declaration=True)
        style_file = Path(temporary) / 'draft.mss'
        ET.ElementTree(style_root).write(style_file, encoding='utf-8', xml_declaration=True)
        run(raw, targets[0], style_file)
        run(targets[0], targets[1])


if __name__ == '__main__':
    render(Path(sys.argv[1]).resolve(), sys.argv[2])
