[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'fixtures.ps1')

$verify = Join-Path (Split-Path -Parent $PSScriptRoot) 'verify-backup.ps1'
$root = Join-Path ([System.IO.Path]::GetTempPath()) ("records-status-" + [guid]::NewGuid().ToString('N'))
try {
    New-TestBackupSet -Root $root -Name '2026-11-24_030000' | Out-Null
    & pwsh -NoProfile -File $verify -BackupRoot $root -SkipDumpCheck | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'verify failed while creating a status file' }

    $status = Get-Content -LiteralPath (Join-Path $root 'backup-status.json') -Raw | ConvertFrom-Json
    $required = @('schema_version', 'checked_at', 'set_name', 'status', 'database_dump_ok',
        'attachments_ok', 'legacy_import_ok', 'manifest_ok')
    foreach ($key in $required) {
        if ($null -eq $status.$key) { throw "status is missing required key $key" }
    }
    if ($status.schema_version -ne 1) { throw 'schema_version must be 1' }
    if ($status.status -notin @('ok', 'failed', 'missing')) { throw 'invalid status value' }

    Write-Host 'backup status schema test passed'
    exit 0
}
finally {
    Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue
}
