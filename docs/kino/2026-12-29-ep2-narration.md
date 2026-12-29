# Episode 2 narration — 2026-12-29

Completed the local Piper narration task. Installed 37 new files in
`D:/Prog/MusicToVideo/Library/_agent/kino/ep2/narration/`, refusing to replace an
existing output folder. Every installed file matches its staging SHA-256.
Audio and voice weights are not committed to this repository.

- `cue_01.wav` through `cue_14.wav`: 22,050 Hz mono PCM16, all source cue text
  unchanged. No OCR corrections were made.
- `narration_full.wav`: 48 kHz mono PCM16, **83.8344375 seconds**, each cue starts
  at its original SRT time. This requested version has overlapping speech after
  cues 1, 5, 6, 8, 9, 10 and 13. Global gain avoids clipping; no speech is trimmed.
- `narration_full_fitted.wav`: 48 kHz mono PCM16, **98.569125 seconds**, no speech
  overlap. Use this with `episode2_narration_fitted.srt` for assembly.
- `narration_timing.json`: measured durations, original and fitted positions,
  overflow amounts, mix gains and hashes. Overflow cues: **1, 2, 5, 6, 8, 9,
  10, 13, 14**. Fitted slots retain each original slot's minimum duration and
  original inter-cue gap, shifting subsequent shots instead of accelerating speech.
- Original SRT copy, exact per-cue UTF-8 inputs, renderer, pinned environment
  versions, MODEL_CARD and Georgian README accompany the audio.

Piper 1.9.3, CPU ONNX Runtime, Python 3.11, `length_scale=1.1`,
`sentence_silence=0.4`; model defaults `noise_scale=0.5`, `noise_w=0.333`.
Separate environment: `D:/Prog/_codex/site/tmp/kino-ep2-piper/`.
Model/config/card: `D:/Prog/_codex/site/tmp/kino-ep2-model/`.

The voice [MODEL_CARD](https://huggingface.co/rhasspy/piper-voices/blob/main/ka/ka_GE/natia/medium/MODEL_CARD)
says **“License: See LICENSE file”** under Dataset; it does not give a specific
voice licence identifier. The exact card is saved with the output. This report
does not assert commercial clearance.

Reproduction, from the repository root with the dedicated environment installed:

```powershell
./tmp/kino-ep2-piper/Scripts/python.exe scripts/kino-ep2-narration.py --srt D:/Prog/MusicToVideo/Library/_agent/kino/episode2_narration.srt --model tmp/kino-ep2-model/ka_GE-natia-medium.onnx --output tmp/kino-ep2-new-output
```

Use a new output directory; the renderer deliberately refuses an existing one.
The source SRT hash remains
`88006c5c32ad0d79570e51bb697be5e30647ea9e793130fba92a1c64d0297e52`.
Adjacent JSON records all output WAV hashes and measured cue timings without
duplicating the novel text in the repository.

Validation: all 14 cue hashes, PCM formats, nonempty audio and measured durations;
verbatim original/fitted cue text; fitted slots cover full speech; both complete
mixes match independent sample-by-sample placement/resampling/gain calculations
with no clipping. This is technical validation, not a Georgian pronunciation or
listening certification; owner/Claude should listen and stretch shots before assembly.
`pnpm typecheck`, all **501 tests**, and `pnpm build`/performance budgets pass.
The unconfigured local build used demo song data (0 song pages, 2,298 poetry pages).
Tests/build needed normal subprocess permissions after sandbox `spawn EPERM`.

No GPU, music/background generation, upload, deployment or production database
operation. No protected catalog/covers or OneDrive access. Only this task was taken.
