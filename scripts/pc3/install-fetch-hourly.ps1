# Preview by default. No credentials, elevation, app edits or remote job submission.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$Share,
    [Parameter(Mandatory=$true)][string]$State,
    [string]$Python = 'python',
    [string]$Ffprobe = 'ffprobe',
    [switch]$Install
)
$ErrorActionPreference = 'Stop'
$taskName = 'ZuraPC3FetchHourly'
$pythonPath = (Get-Command $Python -CommandType Application | Select-Object -First 1).Source
$probePath = (Get-Command $Ffprobe -CommandType Application | Select-Object -First 1).Source
$hiddenPython = Join-Path (Split-Path $pythonPath) 'pythonw.exe'
if (-not (Test-Path -LiteralPath $hiddenPython -PathType Leaf)) {
    throw 'pythonw.exe beside the selected Python is required for a hidden scheduled run.'
}
$pythonPath = $hiddenPython
$runnerPath = Join-Path $PSScriptRoot 'fetch_hourly.py'
$statePath = [IO.Path]::GetFullPath($State)
# Windows command-line arguments cannot contain literal double quotes here.
foreach ($value in @($runnerPath, $Share, $statePath, $probePath)) {
    if ($value.Contains('"') -or $value.EndsWith('\')) {
        throw 'Use paths without quotes or trailing backslashes.'
    }
}
$arguments = '"{0}" --share "{1}" --state "{2}" --ffprobe "{3}"' -f $runnerPath, $Share, $statePath, $probePath
$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
if (-not $Install) {
    [pscustomobject]@{Task=$taskName; User=$user; Execute=$pythonPath; Arguments=$arguments; Mode='Preview only; pass -Install to register'}
    return
}
$action = New-ScheduledTaskAction -Execute $pythonPath -Argument $arguments -WorkingDirectory $PSScriptRoot
$hourly = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Hours 1)
$logon = New-ScheduledTaskTrigger -AtLogOn -User $user
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 50) -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
if (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue) {
    throw "$taskName already exists; preserved. Review it before making changes."
}
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger @($hourly, $logon) -Principal $principal -Settings $settings -Description 'Fetch only locally tracked PC3 results; no sends, render jobs, credentials or deletion.' | Select-Object TaskName, State
