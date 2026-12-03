[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'fixtures.ps1')

$offsite = Join-Path (Split-Path -Parent $PSScriptRoot) 'offsite-copy.ps1'
$root = Join-Path ([System.IO.Path]::GetTempPath()) ("records-offsite-" + [guid]::NewGuid().ToString('N'))
$destination = Join-Path ([System.IO.Path]::GetTempPath()) ("records-drive-" + [guid]::NewGuid().ToString('N'))
try {
    New-TestBackupSet -Root $root -Name '2026-11-24_020000' | Out-Null
    New-Item -ItemType Directory -Force -Path $destination | Out-Null

    & pwsh -NoProfile -File $offsite -BackupRoot $root -Destination $destination | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'offsite copy should succeed' }
    $record = Get-Content -LiteralPath (Join-Path $destination 'offsite-copy.json') -Raw | ConvertFrom-Json
    if ($record.status -ne 'ok') { throw "expected ok, got $($record.status)" }
    if (-not (Test-Path -LiteralPath (Join-Path $destination '2026-11-24_020000/database.dump'))) {
        throw 'copied dump is missing'
    }

    $missing = Join-Path ([System.IO.Path]::GetTempPath()) ("records-nodrive-" + [guid]::NewGuid().ToString('N'))
    & pwsh -NoProfile -File $offsite -BackupRoot $root -Destination $missing | Out-Null
    if ($LASTEXITCODE -eq 0) { throw 'offsite copy should fail for a missing destination' }

    Write-Host 'offsite copy test passed'
    exit 0
}
finally {
    Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $destination -Recurse -Force -ErrorAction SilentlyContinue
}
