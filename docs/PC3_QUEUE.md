# PC3 render queue

PC3-ზე ლეპტოპიდან გამოგზავნილი 81-კადრიანი ტესტი დარენდერდა. ვიდეო და DONE.json მზადაა outbox-ში. რენდერის დროა 31 წუთი და 4 წამი. ვიდეომ გაიარა დეკოდირების შემოწმება. VRAM-ის პიკური მოხმარება ამ გაშვებაზე ვერ დაფიქსირდა.

| Item | Location or status |
| --- | --- |
| Local queue | `D:\ZuraQueue` |
| Laptop share | `\\VASO-IT\ZuraQueue` or `\\172.16.0.162\ZuraQueue` over the VPN |
| WanGP and checkpoints | `D:\ZuraWork\wan2gp`, with checkpoints under `ckpts` |
| Worker | `D:\ZuraQueue\worker.ps1`; existing `ZuraStockWorkerPC3` logon and 30-minute triggers |
| LoRA collection | `D:\ZuraQueue\loras`, mapped to WanGP's `wan` collection via `--lora-config` |
| Model download | All six expected checkpoint files for 14B I2V, T2V and Enhanced Lightning SVI I2V were present on 2026-12-03. Logs are under `D:\ZuraQueue\model-logs`. Model loading awaits the live test. |
| 81-frame I2V render | WanGP completed the laptop test in 31m 04s. The verified video and DONE.json are in outbox. Peak VRAM and laptop fetch acknowledgement are pending. |

## Submit a job by hand

1. Finish copying the job's LoRA files into `loras`.
2. Create a new `inbox/<job_id>/` folder. Use a unique ID of up to 80 ASCII letters, digits, underscores or hyphens, starting with a letter or digit.
3. Add the original WanGP `queue.zip` with bundled reference images. Add `job.json` with the same `job_id`, a `source` of `pipeline_studio` or `musictovideo`, an ISO-8601 `created` timestamp with timezone, and an integer `priority`. Optional project and shot IDs stay in the job.
4. Write an empty `READY` file last. Larger priority numbers run first, with oldest first at equal priority.
5. Fetch the clips when `outbox/<job_id>/DONE.json` appears. WanGP's output filenames are preserved. Logs are in `done/<job_id>/attempt-*/` or `failed/<job_id>/attempt-*/`.

The worker uses WanGP's headless `--process` command, profile 4.5 and SDPA on the 12 GiB RTX 4070. It waits for 60 seconds of low GPU activity before starting a render. An interrupted render gets a fresh attempt folder, retaining previous logs and partial output. A completed outbox receipt allows the worker to close out a job after a reboot. Reported VRAM is the sampled whole-GPU maximum. Per-clip timings estimate intervals between output writes.

## Enable the share

Run `D:\ZuraQueue\SETUP_SHARE.ps1 -InterfaceAlias '<PC3 LAN or VPN interface>'` from an elevated PowerShell session under the PC3 owner account. Use `Get-NetConnectionProfile` to identify the interface. The script grants share access to that account and creates a dedicated inbound TCP 445 rule for the chosen interface and profile, scoped to LocalSubnet. If the VPN client is reached through a routed subnet, verify the laptop can connect and use the owner's actual VPN source range when configuring firewall scope. Use the printed IPv4 address if the VPN cannot resolve `VASO-IT`.

## Verification on 2026-12-02

PowerShell parsing and the isolated queue smoke test passed. The test exercised the READY gate, missing-archive failure receipt, recovery after an outbox receipt, and dispatch to a mock stock launcher. The scheduled action, both triggers and its single-instance setting were verified. The live render and SMB access still need verification.

## Verification on 2026-12-03

The owner reports running share setup on Ethernet. Windows lists ZuraQueue at D:/ZuraQueue. This session lacks elevated permission to inspect the share ACL or firewall scope. From the laptop over the VPN, check TCP 445 at 172.16.0.162 and open the share. PC3 found no jobs in inbox, running or outbox and no LoRA files. Render timing and peak VRAM await the laptop test job.

## Verification on 2026-12-05

The laptop submitted `laptop_i2v_test_20261204_1720` over SMB. PC3 verified the
queue ZIP against the laptop's SHA-256. Both inherited SVI Pro LoRAs are present
in the queue's configured LoRA collection and WanGP's default LoRA folder. The
existing partial upload was left in place.

WanGP logged 1/1 tasks in 31m 04s. The interval from stdout log creation to the
video write was 1,927.6 seconds including startup. FFmpeg decoded the complete
H.264 clip. It contains 81 frames at 832×480 and 16 fps (5.0625 seconds), using
the submitted WanStudio defaults with no FPS override.

The worker had classified the successful render as failed because PowerShell
returned a blank process exit code. The worker now retains the process handle
before waiting. A redirected subprocess returned its expected nonzero exit code
with the same wait pattern. The recovered MP4 matches the original SHA-256, and
the outbox now contains DONE.json. The original clip, logs and FAILED.json are
retained under done. Peak VRAM is null in the receipt because the first attempt
did not persist its samples. The laptop can fetch the existing ID using its
original client state. A measured run is still needed for peak VRAM.

## Measurement queued on 2026-12-06

PC3 staged `pc3_i2v_vram_20261206` with a byte-identical copy of the original
81-frame queue ZIP (SHA-256
`4528945f5755f8995073b7ebf6269484d93040885ef3ba4e90b20e365ef9e414`).
Its DONE.json will report the sampled whole-GPU peak. The laptop can still
fetch `laptop_i2v_test_20261204_1720` from the original outbox.


## Test rejected on 2026-12-06

The owner rejected the original clip. The outbox contains REJECTED, which the updated fetch helper honors. PC3 moved the repeat job intact to failed with CANCELLED on 2026-12-07 before WanGP started. Measure peak VRAM on the first real job. Both rejected MP4 copies remain pending direct owner authorization.
