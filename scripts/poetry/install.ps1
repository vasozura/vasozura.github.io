param([switch]$PublishApproved)
$ErrorActionPreference = 'Stop'
if (-not $PublishApproved) { throw 'Explicit owner publication approval required.' }
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$parent = Split-Path $repo
if ($repo -ne 'D:\Prog\_codex\site') { throw 'Install only from the authorized clean clone.' }
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'POETRY_SYNC.bat') -Destination (Join-Path $parent 'POETRY_SYNC.bat')
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'INSTALL_POETRY_SYNC.bat') -Destination (Join-Path $parent 'INSTALL_POETRY_SYNC.bat')
# The root installer delegates to the checked-in implementation.
Set-Content -LiteralPath (Join-Path $parent 'INSTALL_POETRY_SYNC.bat') -Encoding ascii -Value '@call "%~dp0site\scripts\poetry\INSTALL_POETRY_SYNC.bat"'
$action = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument ('/d /c ""' + (Join-Path $parent 'POETRY_SYNC.bat') + '""') -WorkingDirectory $repo
$trigger = New-ScheduledTaskTrigger -Daily -At '08:30'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 2)
$principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName 'ZuraPoetrySync0830' -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
Write-Output 'Installed ZuraPoetrySync0830 for the current user. Nothing has been published by this installer.'
