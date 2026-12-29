param(
  [Parameter(Mandatory=$true)][string]$Packages,
  [switch]$Publish
)
# Owner-run only. Preparation and dry-run never read the encrypted credential.
$ErrorActionPreference = 'Stop'
# Handle each native exit code ourselves, including in PowerShell 7.
$PSNativeCommandUseErrorActionPreference = $false
$repo = Split-Path -Parent $PSScriptRoot
$index = Get-Content -LiteralPath (Join-Path $Packages 'index.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$ready = @($index.report | Where-Object { $_.status -eq 'ready' })
if (!$ready.Count) { throw 'No prepared karaoke packages.' }
$validated = @()
$failures = @()
$uploaded = 0
Push-Location $repo
try {
  foreach ($item in $ready) {
    Write-Host "$($item.slug) - $(@($item.warnings).Count) timing warnings; listen before approval"
    try {
      & pnpm.cmd publish:karaoke -- "--input=$($item.package)" --dry-run
      if ($LASTEXITCODE -ne 0) { throw 'Nonzero exit code' }
      $validated += $item
    } catch {
      $failures += "Dry-run failed: $($item.slug)"
      Write-Warning "Dry-run failed: $($item.slug); skipping this package."
    }
  }
  if (!$Publish -or !$validated.Count) { return }
  $answer = Read-Host 'Upload these reviewed karaoke packages? Type yes'
  if ($answer -cne 'yes') { Write-Host 'Cancelled.'; return }
  # Same owner-managed DPAPI location as site_import/import-to-site.ps1.
  # No credential is requested, saved, printed or passed on the command line.
  $savedUrl = $env:SUPABASE_URL
  $savedKey = $env:SUPABASE_SERVICE_ROLE_KEY
  $pointer = [IntPtr]::Zero
  try {
    if (!$env:SUPABASE_URL) { $env:SUPABASE_URL = 'https://kkigxmippwtyufgtroyl.supabase.co' }
    if (!$env:SUPABASE_SERVICE_ROLE_KEY) {
      $keyFile = Join-Path $env:LOCALAPPDATA 'ZuraSite\service_role.key'
      if (!(Test-Path -LiteralPath $keyFile)) { throw 'Run the existing owner upload setup first; no saved credential is available.' }
      $secure = Get-Content -LiteralPath $keyFile | ConvertTo-SecureString
      $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
      $env:SUPABASE_SERVICE_ROLE_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer).Trim()
    }
    foreach ($item in $validated) {
      try {
        & pnpm.cmd publish:karaoke -- "--input=$($item.package)"
        if ($LASTEXITCODE -ne 0) { throw 'Nonzero exit code' }
        $uploaded++
      } catch {
        $failures += "Upload failed: $($item.slug)"
        Write-Warning "Upload failed: $($item.slug); continuing. Prior uploads remain intact."
      }
    }
  } finally {
    if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
    $env:SUPABASE_SERVICE_ROLE_KEY = $savedKey
    $env:SUPABASE_URL = $savedUrl
    Remove-Variable secure,savedKey -ErrorAction SilentlyContinue
  }
} finally {
  Pop-Location
  Write-Host "Karaoke batch: $($validated.Count)/$($ready.Count) passed dry-run; $uploaded uploaded; $($failures.Count) failed."
  if ($failures.Count) { throw ("Failed packages (review output above): " + ($failures -join '; ')) }
}
