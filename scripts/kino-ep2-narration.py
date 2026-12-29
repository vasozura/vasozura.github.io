"""Render the owner's SRT with local CPU Piper; refuse existing output folders."""
import argparse
import hashlib
import importlib.util
import json
import re
import shutil
import subprocess
import sys
import wave
from pathlib import Path


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def seconds(value):
    h, m, s, ms = map(int, re.split('[:,]', value))
    return h * 3600 + m * 60 + s + ms / 1000


def stamp(value):
    ms = round(value * 1000)
    return f'{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}'


def cues_from_srt(text):
    cues = []
    for block in re.split(r'\n\s*\n', text.strip()):
        lines = block.splitlines()
        match = re.fullmatch(r'(\d{2}:\d{2}:\d{2},\d{3}) --> (\d{2}:\d{2}:\d{2},\d{3})', lines[1])
        if not match:
            raise ValueError(f'Invalid SRT timing: {lines[1]}')
        start, end = map(seconds, match.groups())
        if end <= start or (cues and start < cues[-1]['original_end']):
            raise ValueError('Invalid/overlapping source cue')
        cues.append(dict(cue=int(lines[0]), original_start=start, original_end=end,
                         text='\n'.join(lines[2:])))
    if [c['cue'] for c in cues] != list(range(1, len(cues) + 1)):
        raise ValueError('Cue numbers must be consecutive from 1')
    return cues


def main():
    import numpy as np
    from scipy.signal import resample_poly

    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--srt', type=Path, required=True)
    p.add_argument('--model', type=Path, required=True)
    p.add_argument('--output', type=Path, required=True)
    args = p.parse_args()
    source_hash = sha(args.srt)
    cues = cues_from_srt(args.srt.read_text(encoding='utf-8-sig'))
    module = next((m for m in ('piper', 'piper_tts') if importlib.util.find_spec(m)), None)
    if module is None:
        raise RuntimeError('Install piper-tts in a dedicated environment')
    args.output.mkdir(parents=True, exist_ok=False)
    shutil.copy2(args.srt, args.output / 'episode2_narration_original.srt')
    shutil.copy2(args.model.parent / 'MODEL_CARD', args.output / 'MODEL_CARD')
    previous_end = 0.0
    previous_original_end = 0.0
    samples = []
    for cue in cues:
        stem = f"cue_{cue['cue']:02}"
        text_file = args.output / f'{stem}.txt'
        text_file.write_text(cue['text'], encoding='utf-8')
        wav_file = args.output / f'{stem}.wav'
        subprocess.run([sys.executable, '-m', module, '-m', str(args.model.resolve()),
                        '--input-file', str(text_file.resolve()), '-f', str(wav_file.resolve()),
                        '--length-scale', '1.1', '--sentence-silence', '0.4'], check=True)
        with wave.open(str(wav_file), 'rb') as w:
            assert (w.getframerate(), w.getnchannels(), w.getsampwidth()) == (22050, 1, 2)
            raw = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2')
        if not len(raw) or not np.any(raw):
            raise ValueError(f'Empty/silent {stem}')
        duration = len(raw) / 22050
        slot = cue['original_end'] - cue['original_start']
        gap = cue['original_start'] - previous_original_end
        fitted_start = previous_end + gap
        fitted_end = fitted_start + max(slot, duration)
        cue.update(duration=duration, overflow_seconds=max(0, duration - slot),
                   fitted_start=fitted_start, fitted_end=fitted_end,
                   audio_end_at_original_start=cue['original_start'] + duration,
                   file=wav_file.name, sha256=sha(wav_file))
        samples.append(resample_poly(raw.astype(np.float64) / 32768, 320, 147))
        previous_end, previous_original_end = fitted_end, cue['original_end']
        print(f'{stem}: {duration:.3f}s; overflow {max(0, duration-slot):.3f}s', flush=True)

    def mix(name, key):
        length = max(round(c[key] * 48000) + len(s) for c, s in zip(cues, samples))
        result = np.zeros(max(length, round(cues[-1]['original_end'] * 48000)))
        for cue, sample in zip(cues, samples):
            offset = round(cue[key] * 48000)
            result[offset:offset + len(sample)] += sample
        peak = float(np.max(np.abs(result)))
        gain = min(1.0, .98 / peak) if peak else 1
        with wave.open(str(args.output / name), 'wb') as w:
            w.setparams((1, 2, 48000, 0, 'NONE', 'not compressed'))
            w.writeframes(np.rint(result * gain * 32767).astype('<i2').tobytes())
        return dict(file=name, duration=len(result) / 48000, gain=gain,
                    sha256=sha(args.output / name))

    original_mix = mix('narration_full.wav', 'original_start')
    fitted_mix = mix('narration_full_fitted.wav', 'fitted_start')
    fitted_srt = '\n\n'.join(f"{c['cue']}\n{stamp(c['fitted_start'])} --> {stamp(c['fitted_end'])}\n{c['text']}" for c in cues) + '\n'
    (args.output / 'episode2_narration_fitted.srt').write_text(fitted_srt, encoding='utf-8')
    assert [c['text'] for c in cues_from_srt(fitted_srt)] == [c['text'] for c in cues]
    assert sha(args.srt) == source_hash
    overlaps = [c['cue'] for c, nxt in zip(cues, cues[1:])
                if c['audio_end_at_original_start'] > nxt['original_start']]
    manifest = dict(source_srt=str(args.srt.resolve()), source_sha256=source_hash,
                    model_sha256=sha(args.model), config_sha256=sha(str(args.model) + '.json'),
                    length_scale=1.1, sentence_silence=.4, device='CPU',
                    text_changes=[], original_start_mix=original_mix, fitted_mix=fitted_mix,
                    original_start_overlap_cues=overlaps, cues=cues)
    (args.output / 'narration_timing.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    overflows = ', '.join(str(c['cue']) for c in cues if c['overflow_seconds'] > 0) or 'none'
    (args.output / 'README.md').write_text(
        '# ეპიზოდი 2 — მთხრობელი\n\n'
        '14 ფრაგმენტი, Piper natia, CPU. ტექსტი უცვლელია; აჩქარება არ გამოყენებულა.\n\n'
        f'Original-start mix: {original_mix["duration"]:.3f} s, 48 kHz mono. '
        f'Overflow cues: {overflows}. Overlaps in this requested mix: {overlaps}.\n\n'
        f'Use narration_full_fitted.wav with episode2_narration_fitted.srt for assembly '
        f'without overlapping speech ({fitted_mix["duration"]:.3f} s). '
        'Fitted slots preserve original gaps and never shorten original slots; stretch shots accordingly. '
        'See narration_timing.json for measured durations, timestamps, mix gains and hashes.\n\n'
        'Cue WAVs: 22,050 Hz, mono, PCM16. Model defaults noise_scale=0.5, noise_w=0.333; '
        'length_scale=1.1, sentence_silence=0.4. OCR changes: none. '
        'Text and durations checked automatically; owner should listen before assembly.\n\n'
        'MODEL_CARD dataset licence line: "License: See LICENSE file". '
        'Source: https://huggingface.co/rhasspy/piper-voices/blob/main/ka/ka_GE/natia/medium/MODEL_CARD. '
        'No specific voice licence identifier is asserted here. Model card preserved alongside audio.\n', encoding='utf-8')
    print(json.dumps(dict(original_mix=original_mix, fitted_mix=fitted_mix, overflow_cues=overflows)))


if __name__ == '__main__':
    main()
