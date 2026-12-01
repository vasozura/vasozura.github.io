# KinoStudio Georgian narrator samples

PC3 checkpoint, 2026-11-26.

| Voice | Result | Render time and VRAM | Model licence |
| --- | --- | --- | --- |
| Piper ka_GE-natia-medium | MP3 verified by ffprobe and a full FFmpeg decode. 13.91 s, 22,050 Hz, 128 kb/s. | 4.57 s wall time for the Piper CLI, excluding MP3 encoding. ONNX Runtime CPU provider, no GPU used for synthesis. | Voice repository advertises MIT. The Natia model card points to a dataset LICENSE file, which is absent from the voice directory and returned HTTP 404. Dataset licence remains unverified. |
| Georgian F5-TTS | The published file lists for both allowed checkpoints contain no bundled reference audio. NMikka's example loads a Common Voice speaker from a separate dataset. The task requires a bundled reference and excludes a real person's voice. | No render or VRAM measurement. | **CC BY-NC 4.0, non-commercial**, for both checkpoints. |
| Meta MMS-TTS Georgian | The exact facebook/mms-tts-kat model API returned HTTP 401. Meta's public MMS-TTS model card does not list kat. | No render or VRAM measurement. | The MMS-TTS collection is **CC BY-NC 4.0, non-commercial**. The exact checkpoint could not be verified. |

Piper audio is available on PC3 at D:/ZuraWork/kino_voices/sample_1_piper.mp3. The remote is public, so the audio stayed on PC3 under the scheduled run's publication restriction. The listening comparison still needs a qualifying bundled F5 reference, a verified Georgian MMS checkpoint or an approved substitute, and a private delivery destination if the owner wants to listen off PC3.

2026-11-27 recheck. Both allowed F5 file lists still lack bundled audio. The exact MMS model API returned HTTP 401, the Georgian generator path in Meta's Hugging Face collection returned 404, and Meta's direct Georgian archive URL returned 403. These responses did not verify a usable Georgian checkpoint. The existing Piper MP3 is still present locally (224,069 bytes).

Sources

- [Piper Natia model card](https://huggingface.co/rhasspy/piper-voices/blob/main/ka/ka_GE/natia/medium/MODEL_CARD) and [voice directory](https://huggingface.co/rhasspy/piper-voices/tree/main/ka/ka_GE/natia/medium)
- [NMikka model card](https://huggingface.co/NMikka/F5-TTS-Georgian) and [file list](https://huggingface.co/NMikka/F5-TTS-Georgian/tree/main)
- [tabluka90 model card](https://huggingface.co/tabluka90/georgian-f5-tts) and [file list](https://huggingface.co/tabluka90/georgian-f5-tts/tree/main)
- [Meta MMS-TTS model card](https://huggingface.co/facebook/mms-tts)


## PC3 closeout (2026-12-02)

Open D:/ZuraWork/kino_voices/LISTEN.html on PC3 to play the local Piper Natia sample. A fresh FFmpeg decode passed and ffprobe confirmed 13.91 seconds, 22,050 Hz and 128 kb/s. The page uses a relative link to the MP3 in the same folder and lists each candidate's licence and timing status.

Per Claude's 2026-11-27 update, F5-TTS was skipped because the approved checkpoints lack an eligible bundled reference. A fresh check of Meta's three endpoints returned 401 for the exact Hugging Face model API, 404 for the generator in the public collection, and 403 for Meta's direct archive. Georgian MMS-TTS was therefore skipped. The MMS licence is CC BY-NC 4.0, non-commercial — test only. The listening page and audio stay on PC3.
