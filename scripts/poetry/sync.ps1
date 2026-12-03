param([switch]$PublishApproved)
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$log = Join-Path (Split-Path $repo) 'poetry_sync.log'
$lockFile = Join-Path $repo 'tmp\poetry-sync.lock'
New-Item -ItemType Directory -Force (Split-Path $lockFile) | Out-Null
try { $lock = [IO.File]::Open($lockFile, 'OpenOrCreate', 'ReadWrite', 'None') }
catch { throw 'Another poetry sync is running.' }
function Invoke-Checked([string]$Program, [string[]]$Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed with exit code $LASTEXITCODE" }
}
try {
    Start-Transcript -Path $log -Append | Out-Null
    Set-Location $repo
    if (-not $PublishApproved) { throw 'Publication is disabled. Owner approval is required before installing the scheduled publishing job.' }
    if ((git status --porcelain).Length -gt 0) { throw 'Repository is dirty; no import or commit attempted.' }
    Invoke-Checked 'git' @('pull', '--ff-only')
    $stage = Join-Path $repo ('tmp\poetry-sync-' + [Guid]::NewGuid().ToString('N'))
    $generated = Join-Path $stage 'data'
    New-Item -ItemType Directory -Force $stage | Out-Null
    Invoke-Checked 'python' @('scripts/poetry/import-poezia.py', '--output', $generated, '--review', (Join-Path $stage 'REVIEW.md'))
    # Retain a complete backup. A failure leaves the outputs/logs available for inspection.
    $target = Join-Path $repo 'public\data\poetry'
    New-Item -ItemType Directory -Force $target | Out-Null
    Copy-Item -LiteralPath $target -Destination (Join-Path $stage 'before') -Recurse
    $oldNames = @(Get-ChildItem -LiteralPath $target -Filter '*.json' | Select-Object -ExpandProperty Name)
    $newNames = @(Get-ChildItem -LiteralPath $generated -Filter '*.json' | Select-Object -ExpandProperty Name)
    if (@($oldNames | Where-Object { $_ -notin $newNames }).Length -gt 0) { throw 'A poet would disappear: manual review required. Public data is unchanged.' }
    try {
        Get-ChildItem -LiteralPath $generated -Filter '*.json' | Copy-Item -Destination $target
        Invoke-Checked 'python' @('-m', 'unittest', 'discover', '-s', 'scripts/poetry', '-p', 'test_import.py')
        Invoke-Checked 'pnpm.cmd' @('typecheck')
        Invoke-Checked 'pnpm.cmd' @('test')
        Invoke-Checked 'pnpm.cmd' @('build')
    } catch {
        Get-ChildItem -LiteralPath $target -Filter '*.json' | ForEach-Object {
            if ($_.Name -notin $oldNames) { Remove-Item -LiteralPath $_.FullName }
        }
        Get-ChildItem -LiteralPath (Join-Path $stage 'before') -Filter '*.json' | Copy-Item -Destination $target
        throw
    }
    Invoke-Checked 'git' @('add', '--force', '--', 'public/data/poetry')
    & git diff --cached --quiet
    if ($LASTEXITCODE -eq 0) { Write-Output 'No public-domain data changes.'; return }
    Invoke-Checked 'git' @('commit', '-m', ('Update approved public-domain poetry ' + (Get-Date -Format 'yyyy-MM-dd')))
    & git push
    if ($LASTEXITCODE -ne 0) {
        Invoke-Checked 'git' @('pull', '--rebase')
        Invoke-Checked 'git' @('push')
    }
} finally {
    try { Stop-Transcript | Out-Null } catch { }
    $lock.Dispose()
}
