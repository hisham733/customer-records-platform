[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'fixtures.ps1')

$verify = Join-Path (Split-Path -Parent $PSScriptRoot) 'verify-backup.ps1'
$root = Join-Path ([System.IO.Path]::GetTempPath()) ("records-verify-" + [guid]::NewGuid().ToString('N'))
try {
    $setPath = New-TestBackupSet -Root $root -Name '2026-11-24_010000'
    & pwsh -NoProfile -File $verify -BackupRoot $root -Set '2026-11-24_010000' -SkipDumpCheck | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'verify should pass for a healthy set' }
    $status = Get-Content -LiteralPath (Join-Path $root 'backup-status.json') -Raw | ConvertFrom-Json
    if ($status.status -ne 'ok') { throw "expected ok, got $($status.status)" }

    Remove-Item -LiteralPath (Join-Path $setPath 'attachments/a1.txt') -Force
    & pwsh -NoProfile -File $verify -BackupRoot $root -Set '2026-11-24_010000' -SkipDumpCheck | Out-Null
    if ($LASTEXITCODE -eq 0) { throw 'verify should fail when a file is missing' }
    $status = Get-Content -LiteralPath (Join-Path $root 'backup-status.json') -Raw | ConvertFrom-Json
    if ($status.status -ne 'failed') { throw 'expected failed status after missing file' }

    $badRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("records-missing-" + [guid]::NewGuid().ToString('N'))
    & pwsh -NoProfile -File $verify -BackupRoot $badRoot -SkipDumpCheck | Out-Null
    if ($LASTEXITCODE -eq 0) { throw 'verify should fail when the backup root is missing' }
    Remove-Item -LiteralPath $badRoot -Recurse -Force -ErrorAction SilentlyContinue

    Write-Host 'verify backup test passed'
    exit 0
}
finally {
    Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue
}
