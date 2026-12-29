import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Exercise the actual PowerShell loop with a fake pnpm command. No network or DPAPI access.
describe.skipIf(process.platform !== "win32")("owner-run karaoke batch", () => {
  function run(publish: boolean, answer = "yes") {
    const root = mkdtempSync(path.join(os.tmpdir(), "karaoke-batch-"));
    writeFileSync(path.join(root, "index.json"), JSON.stringify({ report: ["dry-bad", "upload-bad", "good", "held"].map(slug => ({ slug, package: slug, status: slug === "held" ? "held" : "ready", warnings: [] })) }));
    const quote = (text: string) => "'" + text.replace(/'/g, "''") + "'";
    const script = `
$env:SUPABASE_URL = 'https://fixture.invalid'
$env:SUPABASE_SERVICE_ROLE_KEY = 'fixture-only'
$env:LOCALAPPDATA = ${quote(root)}
function Read-Host { '${answer}' }
function pnpm.cmd {
  $dry = $args -contains '--dry-run'
  $item = @($args | Where-Object { $_ -like '--input=*' })[0].Substring(8)
  Write-Host "MOCK $item dry=$dry"
  $global:LASTEXITCODE = 0
  if ($item -eq 'dry-bad' -and $dry) { $global:LASTEXITCODE = 7 }
  if ($item -eq 'upload-bad' -and !$dry) { throw 'Mock upload failure' }
}
try { & ${quote(path.resolve("scripts/upload-rendered-karaoke.ps1"))} -Packages ${quote(root)} ${publish ? "-Publish" : ""} } catch { Write-Host "CAUGHT: $($_.Exception.Message)" }
Write-Host "RESTORED=$($env:SUPABASE_URL -eq 'https://fixture.invalid' -and $env:SUPABASE_SERVICE_ROLE_KEY -eq 'fixture-only')"
`;
    try {
      const result = spawnSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script], { encoding: "utf8", timeout: 30000 });
      if (result.error) throw result.error;
      expect(result.status).toBe(0);
      return result.stdout + result.stderr;
    } finally { rmSync(root, { recursive: true, force: true }); }
  }
  it("continues dry-run past failure, excludes held entries and reports failures", () => {
    const output = run(false);
    expect(output).toContain("MOCK good dry=True");
    expect(output).not.toContain("MOCK held");
    expect(output).not.toContain("dry=False");
    expect(output).toContain("2/3 passed dry-run; 0 uploaded; 1 failed");
    expect(output).toContain("CAUGHT: Failed packages");
  });
  it("publishes only validated packages, continues after exceptions and restores credentials", () => {
    const output = run(true);
    expect(output).not.toContain("MOCK dry-bad dry=False");
    expect(output).toContain("MOCK good dry=False");
    expect(output).toContain("2/3 passed dry-run; 1 uploaded; 2 failed");
    expect(output).toContain("Upload failed: upload-bad");
    expect(output).toContain("RESTORED=True");
  });
  it("does not publish on owner cancellation", () => {
    expect(run(true, "no")).not.toContain("dry=False");
  });
});
