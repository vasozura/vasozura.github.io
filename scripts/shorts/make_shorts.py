"""Offline MusicToVideo Shorts batch. No network or GPU; originals are read-only.

Requires Python 3.11+, Pillow, ffmpeg and ffprobe on PATH. See README.md.
"""
import argparse
import array
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re
import subprocess
import time

from PIL import Image, ImageDraw, ImageFont

PRIORITY = ['rotsa_dzalian_mogenatrebi', 'kheivantan_chaviare']


def read(path, default=None):
    return json.loads(path.read_text(encoding='utf-8-sig')) if path.exists() else default


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix('.tmp')
    temp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
    temp.replace(path)


def run(args):
    result = subprocess.run([str(x) for x in args], capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr.decode('utf-8', errors='replace')[-3000:])
    return result.stdout


def probe(path):
    return json.loads(run(['ffprobe', '-v', 'error', '-show_streams',
                           '-show_format', '-of', 'json', path]))


def clip_id(path):
    return re.sub(r'(?i)(?:_mix|_fhd)+$', '', path.stem)


def rank(path):
    return (2 if path.stem.lower().endswith('_fhd') else
            1 if path.stem.lower().endswith('_mix') else 0, path.stat().st_size)


def discover(library):
    best = {}
    for path in sorted((library / 'outputs/final').glob('*.mp4')):
        if any(word in path.stem.lower() for word in ['_hd_test', '_slides', '_short']):
            continue
        key = clip_id(path)
        if key not in best or rank(path) > rank(best[key]):
            best[key] = path
    return sorted(best.values(), key=lambda p: (
        PRIORITY.index(clip_id(p)) if clip_id(p) in PRIORITY else 2, p.name))


def normal(text):
    return re.sub(r'[\W_]', '', text.casefold())


def metadata(library, source):
    key = clip_id(source)
    job = read(library / 'outputs/jobs' / (key + '.json'), {})
    project = {}
    # Ballad projects have descriptive IDs and explicit final export paths.
    for folder in (library / 'outputs/clips').glob(key + '__*'):
        project = read(folder / 'project.json', {})
        if project:
            break
    title = project.get('name') or job.get('title') or ''
    audio = project.get('audio_path') or job.get('audio_path') or ''
    poet = job.get('poet', '')
    catalog = read(library / '_agent/catalog/songs.json', {}).get('songs', [])
    for song in catalog:
        paths = [v.get('path', '') for v in song.get('versions', [])]
        if any(key in p or (audio and Path(p).name == Path(audio).name) for p in paths):
            title, poet = song['title'], song.get('poet', '')
            break
    if not title:
        folders = [p for p in (library / 'outputs/clips').glob('*' + key + '*') if p.is_dir()]
        names = [normal(p.name.replace(key, '')) for p in folders]
        matches = [s for s in catalog if len(normal(s['title'])) > 3 and
                   any(normal(s['title']) in n for n in names)]
        if matches:
            match = max(matches, key=lambda s: len(normal(s['title'])))
            title, poet = match['title'], match.get('poet', '')
    if not poet and audio and ' - ' in Path(audio).stem:
        audio_title, audio_poet = Path(audio).stem.rsplit(' - ', 1)
        if normal(audio_title) == normal(title):
            poet = audio_poet
    state = read(library / '_agent/yt_alexandria_state.json', {}).get('uploaded', {})
    uploaded = next((v for k, v in state.items() if clip_id(Path(k)) == key), {})
    if uploaded.get('title'):
        parts = uploaded['title'].split('|')[0].split(' — ', 1)
        title = parts[0].strip()
        if len(parts) > 1:
            poet = parts[1].strip()
    # Older job titles embed the author or an import counter in the title field.
    # Canonicalize before deduplication and kids exclusions.
    matches = [s for s in catalog if len(normal(s['title'])) > 3 and
               normal(s['title']) in normal(title) and
               (not poet or not s.get('poet') or normal(poet) == normal(s['poet']))]
    if matches:
        explicit = [s for s in matches if s.get('poet') and normal(s['poet']) in normal(title)]
        match = max(explicit or matches, key=lambda s: len(normal(s['title'])))
        title, poet = match['title'], match.get('poet', '') or poet
    if not title:
        recovered = read(library / '_agent/shorts/song_metadata.json', {}).get(key)
        if recovered:
            with source.open('rb') as stream:
                digest = hashlib.file_digest(stream, 'sha256').hexdigest()
            if digest != recovered.get('source_sha256'):
                raise ValueError('Recovered song metadata hash differs from source')
            title, poet = recovered['title'], recovered.get('poet', '')
    if not poet:
        raw = ' '.join([job.get('title', ''), project.get('name', ''), Path(audio).stem])
        authors = {s['poet'] for s in catalog if s.get('poet') and
                   s['poet'].casefold() in raw.casefold()}
        if len(authors) == 1:
            poet = authors.pop()
    if poet and title.endswith(poet) and title != poet:
        title = title[:-len(poet)].rstrip(' -—_')
    # Missing identity is reported rather than burned into a video as a hash ID.
    if not title or re.fullmatch(r'[a-f0-9]{8}', title):
        raise ValueError('Missing song title in project/catalog/upload metadata')
    kids = (library / '_agent/kids/kids_plan.md').read_text(encoding='utf-8-sig')
    rows = [r for r in kids.splitlines() if re.match(r'\|\s*\d+\s*\|', r)]
    if any(key in r or normal(title) == normal(r.split('|')[2]) for r in rows):
        return {'skip': 'Listed in kids_plan.md', 'title': title}
    return {'title': title, 'poet': poet, 'url': uploaded.get('url', ''),
            'project': str(library / 'outputs/jobs' / (key + '.json')),
            'job': job, 'local_project': project}


def night():
    return datetime.now().hour >= 22 or datetime.now().hour < 7


def choose_cuts(source, duration, meta):
    # RMS hook search excludes the opening/ending. 1 second bins, 20 s windows.
    pcm = array.array('h', run(['ffmpeg', '-v', 'error', '-i', source, '-vn',
                              '-ac', '1', '-ar', '8000', '-f', 's16le', '-']))
    energy = [sum(x*x for x in pcm[i:i+8000]) / max(1, len(pcm[i:i+8000]))
              for i in range(0, len(pcm), 8000)]
    hook = max(range(25, max(26, int(duration)-45)),
               key=lambda s: sum(energy[s:s+20]))
    boundaries = []
    for item in meta['local_project'].get('shots', []) + meta['job'].get('timeline', []):
        if isinstance(item, dict):
            boundaries.extend(float(item[k]) for k in ('start', 'end') if k in item)
    # Use actual scene transitions when no saved timeline is available.
    if not boundaries:
        result = subprocess.run(['ffmpeg', '-hide_banner', '-i', str(source), '-an',
                                 '-vf', "scale=160:-2,select='gt(scene,0.3)',showinfo",
                                 '-f', 'null', '-'], capture_output=True)
        boundaries = [float(x) for x in re.findall(r'pts_time:([\d.]+)',
                      result.stderr.decode(errors='replace'))]
    def snap(value, radius=4):
        options = [v for v in boundaries if abs(v-value) <= radius]
        return min(options, key=lambda v: abs(v-value)) if options else value
    cuts = []
    for start in (0, snap(hook), snap(duration-22)):
        start = max(0, min(start, duration-15))
        end = min(duration, snap(start+22))
        end = max(start+15, min(start+25, end, duration))
        cuts.append({'start': round(start, 3), 'duration': round(end-start, 3), 'speed': 1})
    cuts.append({**cuts[0], 'duration': round(min(cuts[0]['duration'], 22)*.88, 3),
                 'speed': .88})
    return cuts


def overlay(path, title, poet, font):
    im = Image.new('RGBA', (1080, 1920))
    draw = ImageDraw.Draw(im)
    def lines(text, y, size, width):
        face = ImageFont.truetype(str(font), size)
        words, current, wrapped = text.split(), '', []
        for word in words:
            candidate = (current + ' ' + word).strip()
            if draw.textbbox((0, 0), candidate, font=face)[2] > width and current:
                wrapped.append(current)
                current = word
            else:
                current = candidate
        wrapped.append(current)
        for line in wrapped:
            draw.text((540, y), line, font=face, anchor='mt', fill='white',
                      stroke_width=2, stroke_fill=(0, 0, 0, 220))
            y += size * 1.45
    lines(title, 175, 66, 970)
    lines(poet, 1540, 36, 970)
    lines('Zura Alexandria', 1680, 40, 970)
    im.save(path)


def verify(path, expected):
    info = probe(path)
    video = next(s for s in info['streams'] if s['codec_type'] == 'video')
    audio = next(s for s in info['streams'] if s['codec_type'] == 'audio')
    assert (video['width'], video['height'], video['r_frame_rate']) == (1080, 1920, '30/1')
    assert video['codec_name'] == 'h264' and audio['codec_name'] == 'aac'
    assert abs(float(info['format']['duration']) - expected) < .2
    run(['ffmpeg', '-v', 'error', '-xerror', '-i', path, '-f', 'null', '-'])
    with path.open('rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    return {'duration': float(info['format']['duration']),
            'sha256': digest,
            'bytes': path.stat().st_size, 'decode': 'pass'}


def render(source, folder, cuts, threads):
    receipts = []
    for i, cut in enumerate(cuts, 1):
        output = folder / f'short{i}.mp4'
        expected = cut['duration'] / cut['speed']
        if output.exists():
            receipts.append(verify(output, expected))
            continue
        if not night():
            raise RuntimeError('Night window ended; resume at 22:00')
        temp = folder / f'short{i}.partial.mp4'
        # Work at low resolution for blur; foreground preserves its original ratio.
        graph = (
            f"[0:v]setpts=(PTS-STARTPTS)/{cut['speed']},fps=30,split[bg][fg];"
            '[bg]scale=270:480:force_original_aspect_ratio=increase,crop=270:480,'
            'boxblur=12:2,eq=brightness=-0.20,scale=1080:1920[back];'
            '[fg]scale=1080:1080:force_original_aspect_ratio=decrease[front];'
            '[back][front]overlay=(W-w)/2:(H-h)/2[base];'
            '[base][1:v]overlay=0:0,'
            f'fade=t=in:d=0.5,fade=t=out:st={expected-.5}:d=0.5,format=yuv420p[v];'
            f"[0:a]asetpts=PTS-STARTPTS,atempo={cut['speed']},afade=t=in:d=0.5,"
            f'afade=t=out:st={expected-.5}:d=0.5[a]')
        run(['ffmpeg', '-y', '-v', 'error', '-threads', threads,
             '-ss', cut['start'], '-t', cut['duration'], '-i', source,
             '-loop', '1', '-i', folder / 'overlay.png', '-filter_complex_threads', threads,
             '-filter_complex', graph, '-map', '[v]', '-map', '[a]', '-t', expected,
             '-c:v', 'libx264', '-preset', 'veryfast', '-threads', threads,
             '-b:v', '3M', '-maxrate', '4M', '-bufsize', '6M', '-c:a', 'aac',
             '-b:a', '192k', '-movflags', '+faststart', temp])
        receipts.append(verify(temp, expected))
        temp.replace(output)
    return receipts


def contact(folder):
    sheet = Image.new('RGB', (1080, 960))
    for i in range(1, 5):
        frame = folder / f'preview{i}.jpg'
        run(['ffmpeg', '-y', '-v', 'error', '-ss', '5', '-i', folder / f'short{i}.mp4',
             '-frames:v', '1', '-vf', 'scale=270:480', frame])
        with Image.open(frame) as image:
            sheet.paste(image, ((i-1)*270, 0))
        frame2 = folder / f'preview{i}_late.jpg'
        run(['ffmpeg', '-y', '-v', 'error', '-ss', '15', '-i', folder / f'short{i}.mp4',
             '-frames:v', '1', '-vf', 'scale=270:480', frame2])
        with Image.open(frame2) as image:
            sheet.paste(image, ((i-1)*270, 480))
    sheet.save(folder / '_check.jpg', quality=90)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--library', type=Path, default=Path(r'D:\Prog\MusicToVideo\Library'))
    parser.add_argument('--output', type=Path)
    parser.add_argument('--font', type=Path, default=Path(__file__).parent / 'NotoSerifGeorgian.ttf')
    parser.add_argument('--only', nargs='*', help='Normalized clip IDs; default all')
    parser.add_argument('--plan', action='store_true', help='Inventory only; never renders')
    parser.add_argument('--threads', type=int, default=4)
    args = parser.parse_args()
    output = args.output or args.library / '_agent/shorts'
    output.mkdir(parents=True, exist_ok=True)
    # Exclusive lock prevents concurrent double-clicks from writing the same files.
    lock = output / 'batch.lock'
    try:
        handle = lock.open('x')
    except FileExistsError:
        raise SystemExit('Batch lock exists; check the running worker before removing it: ' + str(lock))
    try:
        index = read(output / 'index.json', {})
        candidates = discover(args.library)
        identities, chosen = {}, {}
        # Deduplicate different clip IDs of the same catalog song as well as suffix variants.
        for source in candidates:
            try:
                meta = metadata(args.library, source)
                identities[source] = meta
                if not meta.get('skip'):
                    identity = normal(meta['title']) + ':' + normal(meta['poet'])
                    if identity not in chosen or rank(source) > rank(chosen[identity]):
                        chosen[identity] = source
            except Exception as error:
                identities[source] = error
        # Recover orphan exports only on byte-identical compressed audio, never by
        # duration or a guessed filename. This also catches duplicate render IDs.
        audio_hashes = {}
        for source, meta in identities.items():
            if isinstance(meta, Exception):
                continue
            try:
                digest = run(['ffmpeg', '-v', 'error', '-i', source, '-map', '0:a:0',
                              '-c', 'copy', '-f', 'hash', '-hash', 'sha256', '-']).strip()
                audio_hashes.setdefault(digest, meta)
            except Exception as error:
                identities[source] = error
        for source, meta in list(identities.items()):
            if not isinstance(meta, Exception):
                continue
            try:
                digest = run(['ffmpeg', '-v', 'error', '-i', source, '-map', '0:a:0',
                              '-c', 'copy', '-f', 'hash', '-hash', 'sha256', '-']).strip()
                if digest in audio_hashes:
                    recovered = dict(audio_hashes[digest])
                    recovered['identity_source'] = 'identical-audio-packets'
                    identities[source] = recovered
                    if not recovered.get('skip'):
                        identity = normal(recovered['title']) + ':' + normal(recovered['poet'])
                        if identity not in chosen or rank(source) > rank(chosen[identity]):
                            chosen[identity] = source
            except Exception:
                pass  # Preserve the original actionable identity error.
        for source in candidates:
            key = clip_id(source)
            if args.only and key not in args.only:
                continue
            folder = output / key
            if folder.exists() and not (folder / 'work.json').exists():
                index.setdefault(key, {'status': 'skipped-existing', 'path': str(folder)})
                continue
            if (folder / 'complete.json').exists():
                index[key] = read(folder / 'complete.json')
                continue
            try:
                meta = identities[source]
                if isinstance(meta, Exception):
                    raise meta
                if meta.get('skip'):
                    index[key] = {'status': 'skipped-kids', **meta}
                    continue
                identity = normal(meta['title']) + ':' + normal(meta['poet'])
                if chosen[identity] != source:
                    index[key] = {'status': 'skipped-duplicate-song',
                                  'preferred': str(chosen[identity]), 'title': meta['title']}
                    continue
                if args.plan:
                    index[key] = {'status': 'planned', 'source': str(source),
                                  'title': meta['title'], 'poet': meta['poet']}
                    continue
                if not night():
                    index[key] = {'status': 'waiting-night', 'source': str(source)}
                    break
                started = time.monotonic()
                state = read(folder / 'work.json')
                if not state:
                    duration = float(probe(source)['format']['duration'])
                    if duration < 65:
                        raise ValueError('Source shorter than 65 s; needs manual cut review')
                    state = {'source': str(source), 'size': source.stat().st_size,
                             'mtime': source.stat().st_mtime_ns,
                             'cuts': choose_cuts(source, duration, meta)}
                    save(folder / 'work.json', state)
                if (state['source'], state['size'], state['mtime']) != (
                        str(source), source.stat().st_size, source.stat().st_mtime_ns):
                    raise ValueError('Source changed since partial render; manual review required')
                index[key] = {'status': 'rendering', 'source': str(source)}
                save(output / 'index.json', index)
                overlay(folder / 'overlay.png', meta['title'], meta['poet'], args.font)
                receipts = render(source, folder, state['cuts'], args.threads)
                contact(folder)
                note = f"# {meta['title']} — Shorts\n\nOwner review required. Nothing uploaded.\n\n"
                for i, cut in enumerate(state['cuts'], 1):
                    note += (f"- short{i}.mp4: {meta['title']} "
                             f"{'(slowed)' if i == 4 else f'({i})'} #shorts — "
                             f"source {cut['start']:.2f}–{cut['start']+cut['duration']:.2f}s, "
                             f"speed {cut['speed']}\n")
                note += f"\n{meta['poet']} · Zura Alexandria\n\n"
                note += ('Full song: ' + meta['url'] if meta['url'] else
                         'Full song URL not in yt_alexandria_state.json; Claude adds after approval.')
                note += '\n\nCuts use RMS + nearest scene/timeline boundary. Listen for lyric cutoffs before upload.\n'
                (folder / 'README.md').write_text(note, encoding='utf-8')
                index[key] = {'status': 'review', 'title': meta['title'], 'poet': meta['poet'],
                              'source': str(source), 'path': str(folder), 'cuts': state['cuts'],
                              'files': receipts, 'seconds': round(time.monotonic()-started, 2),
                              'completed': datetime.now().isoformat()}
                save(folder / 'complete.json', index[key])
                print(f'{key}: 4 verified Shorts ready for review', flush=True)
            except Exception as error:
                index[key] = {'status': 'error', 'error': str(error), 'source': str(source)}
                print(f'{key}: {error}', flush=True)
            finally:
                save(output / 'index.json', index)
        save(output / 'index.json', index)
    finally:
        handle.close()
        lock.unlink()


if __name__ == '__main__':
    main()
