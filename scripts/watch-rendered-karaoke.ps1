param(
  [Parameter(Mandatory=$true)][int]$RenderProcessId,
  [Parameter(Mandatory=$true)][string]$Catalog,
  [Parameter(Mandatory=$true)][string]$Packages
)
# A temporary companion to this render run. No scheduled task, credentials or uploads.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
do {
  & pnpm.cmd exec tsx scripts/import-rendered-karaoke.ts "--catalog=$Catalog" "--output=$Packages"
  if ($LASTEXITCODE -ne 0) { throw 'Karaoke package refresh failed; inspect the watcher log.' }
  if (!(Get-Process -Id $RenderProcessId -ErrorAction SilentlyContinue)) { break }
  Start-Sleep -Seconds 60
} while ($true)
