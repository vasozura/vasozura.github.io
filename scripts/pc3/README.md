# PC3 transport helper

Standalone Python 3 helper outside WanStudio, MediaStudio and MusicToVideo. It does
not alter application code or project metadata. Queue ZIP bytes and all generation
settings remain unchanged. Use an existing self-contained WanStudio/WanGP export;
queue.json must be a list of tasks with `params.model_type` and bundled assets.

PowerShell examples (replace the example paths and job ID):

```powershell
$pc3Share = '\\172.16.0.162\ZuraQueue'
$pc3State = 'D:\Prog\_codex\site\tmp\pc3-client'
python scripts/pc3/client.py --share $pc3Share --state $pc3State send `
  --queue 'D:\path\to\queue.zip' --job-id unique_job_id `
  --source pipeline_studio --destination 'D:\Clip\Wan2Gp\PC3\unique_job_id' `
  --lora-dir 'D:\pinokio\api\wan.git\app\loras\wan'
python scripts/pc3/client.py --share $pc3Share --state $pc3State status
python scripts/pc3/client.py --share $pc3Share --state $pc3State retry
python scripts/pc3/client.py --share $pc3Share --state $pc3State fetch
```

WanStudio retains `pipeline_studio` as the worker's source identifier. For an
already-exported MusicToVideo queue, use `--source musictovideo`, `--project ID`,
`--shots ID1 ID2` and an explicit local destination. These identifiers are retained
in job.json; automatic project-shot attachment is **not implemented**.

`--required-lora NAME` also stages a model-inherited LoRA without activating it a
second time in the queue. Alternatively transfer inherited LoRAs separately:

```powershell
python scripts/pc3/client.py --share $pc3Share --state $pc3State sync-loras `
  --lora-dir 'D:\pinokio\api\wan.git\app\loras\wan' `
  --name 'SVI_Wan2.2-I2V-A14B_high_noise_lora_v2.0_pro.safetensors' `
  --name 'SVI_Wan2.2-I2V-A14B_low_noise_lora_v2.0_pro.safetensors'
```

Only missing files are copied; matching SHA-256 files are skipped and conflicting
files cause an error without overwriting. READY is written last. Fetch handles only
jobs in this helper's local state; it checks DONE.json, size, SHA-256 and ffprobe
video dimensions/duration before writing FETCHED. Result names remain unchanged.
PC3 files are never deleted; interrupted copies keep unique `.partial` names.
Credentials come from the owner's Windows session; none are accepted or saved.

Local state keeps a copy of the queue and required LoRAs. Offline sends remain
pending for `retry`; `fetch` can be rerun after interruption. A `sync-loras` command
that cannot connect needs to be rerun with the same arguments. Do not remove local
state until all results have been checked. Existing mismatching local outputs are
preserved and must be resolved by the owner before retrying fetch.

Current scope: CLI transport only. Application buttons, automatic queue export,
project attachment and hourly scheduling remain outstanding. No schedule is
installed by this helper. The live test awaits an exact saved 81-frame I2V queue
and clarification of the requested reference-image weight 0.05; no parameter is
silently substituted for it.

Validation:

```powershell
python -m unittest discover -s scripts/pc3 -p test_client.py -v
```

The real-media test uses a local simulated worker and an 81-frame ffmpeg fixture;
it does not exercise WanGP, GPU rendering, SMB credentials or application attachment.
