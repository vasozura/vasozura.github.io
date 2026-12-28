param([switch]$Apply)
$ErrorActionPreference = 'Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
  & pnpm.cmd exec tsx scripts/remove-winter-karaoke.ts --dry-run
  if ($LASTEXITCODE -ne 0) { throw 'Dry-run failed.' }
  if (!$Apply) { return }
  $answer = Read-Host 'Remove ONLY the winter karaoke manifest reference? Type yes'
  if ($answer -cne 'yes') { Write-Host 'Cancelled.'; return }
  $savedUrl = $env:SUPABASE_URL
  $savedKey = $env:SUPABASE_SERVICE_ROLE_KEY
  $pointer = [IntPtr]::Zero
  try {
    if (!$env:SUPABASE_URL) { $env:SUPABASE_URL = 'https://kkigxmippwtyufgtroyl.supabase.co' }
    if (!$env:SUPABASE_SERVICE_ROLE_KEY) {
      $keyFile = Join-Path $env:LOCALAPPDATA 'ZuraSite\service_role.key'
      if (!(Test-Path -LiteralPath $keyFile)) { throw 'Run the existing owner upload setup first.' }
      $secure = Get-Content -LiteralPath $keyFile | ConvertTo-SecureString
      $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
      $env:SUPABASE_SERVICE_ROLE_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer).Trim()
    }
    & pnpm.cmd exec tsx scripts/remove-winter-karaoke.ts --apply
    if ($LASTEXITCODE -ne 0) { throw 'Removal failed; review the message above before retrying.' }
  } finally {
    if ($pointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
    $env:SUPABASE_URL = $savedUrl
    $env:SUPABASE_SERVICE_ROLE_KEY = $savedKey
    Remove-Variable secure,savedKey -ErrorAction SilentlyContinue
  }
} finally { Pop-Location }
