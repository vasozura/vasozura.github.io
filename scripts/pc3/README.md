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

## Hourly fetch (2027-01-02)

`fetch_hourly.py` only fetches jobs already recorded in the supplied local state.
It never sends a queue or retries pending sends. Rejected results are skipped by
the transport before reading their receipt or media. Completed local jobs avoid
network access. Failed or malformed jobs do not stop later jobs; offline shares
stay pending. Each attempt has a 300-second limit, the cycle has a 45-minute
budget, and the next cycle starts after the last attempted job. A process lock
prevents overlapping hourly runners; the OS releases it after a crash. Do not
run the original CLI's manual fetch concurrently against the same state.

```powershell
python scripts/pc3/fetch_hourly.py --share $pc3Share --state $pc3State
# Preview the exact current-user scheduled action (no registration):
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/pc3/install-fetch-hourly.ps1 -Share $pc3Share -State $pc3State
# Register after reviewing those paths:
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/pc3/install-fetch-hourly.ps1 -Share $pc3Share -State $pc3State -Install
```

The installer registers `ZuraPC3FetchHourly`, hourly and at logon, with limited
rights and the current user's interactive Windows session. It uses pythonw and
hidden subprocesses, stores no credentials, and refuses to replace an existing
task. It runs only while that user is logged in, using their saved SMB access.
The Python and ffprobe executables must resolve at installation; pythonw.exe
must be beside Python. Keep the clone, script paths and state directory in place.
The schedule tracks exactly that state; future submissions must use the same
state to be fetched automatically. The existing rejected test stays rejected.

Inspect `fetch-hourly-latest.json` in the local state for job outcomes; it may
contain private paths/errors and must stay local. Windows Task Scheduler's
LastTaskResult is zero for a completed cycle, including offline/time-limited
pending jobs, and nonzero for job validation failures. An already-running cycle
is skipped. A hard scheduler termination may leave the preceding report in
place: check its timestamps. Verified partial copies remain resumable; unique
interrupted `.partial` files are retained. No remote deletion or cleanup occurs.

To pause future runs: `Disable-ScheduledTask -TaskName ZuraPC3FetchHourly`.
To remove just the schedule after review:
`Unregister-ScheduledTask -TaskName ZuraPC3FetchHourly` (Windows confirmation).
Keep transport state and fetched outputs. No application button, automatic queue
export or project attachment is implemented. WanStudio/MediaStudio code stays
untouched under Claude's later instruction. A real owner-generated queue and
MusicToVideo runtime access are still needed for end-to-end app acceptance;
never fetch the owner's rejected test or submit another self-chosen test.

Validation:

```powershell
python -m unittest discover -s scripts/pc3 -p 'test*.py' -v
```

The real-media test uses a local simulated worker and an 81-frame ffmpeg fixture;
it does not exercise WanGP, GPU rendering, SMB credentials or application attachment.
