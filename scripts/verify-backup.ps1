[CmdletBinding()]
param(
    [string]$Set = '',
    [string]$BackupRoot = '',
    [switch]$SkipDumpCheck
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')

function Get-TreeStats {
    param([string]$Path)
    if (-not (Test-Path -LiteralPath $Path)) {
        return @{ file_count = 0; size_bytes = [int64]0 }
    }
    $files = @(Get-ChildItem -LiteralPath $Path -Recurse -File -ErrorAction SilentlyContinue)
    $sum = if ($files.Count -eq 0) { [int64]0 } else {
        $measured = $files | Measure-Object -Property Length -Sum
        if ($null -eq $measured.Sum) { [int64]0 } else { [int64]$measured.Sum }
    }
    return @{ file_count = $files.Count; size_bytes = [int64]$sum }
}

if ([string]::IsNullOrWhiteSpace($BackupRoot)) {
    $envValues = Read-DotEnv
    $BackupRoot = Resolve-HostPath $envValues['BACKUP_DIR']
}

$statusPath = Join-Path $BackupRoot 'backup-status.json'
$manifestOk = $false
$dumpOk = $false
$attachmentsOk = $false
$legacyOk = $false
$selectedName = $Set
$errors = @()

if (-not (Test-Path -LiteralPath $BackupRoot)) {
    Write-Host "Backup status: missing (root not found: $BackupRoot)"
    exit 1
}

if ([string]::IsNullOrWhiteSpace($selectedName)) {
    $candidates = Get-ChildItem -LiteralPath $BackupRoot -Directory |
        Where-Object { $_.Name -match '^\d{4}-\d{2}-\d{2}_\d{6}$' } |
        Sort-Object Name -Descending
    foreach ($candidate in $candidates) {
        $manifestPath = Join-Path $candidate.FullName 'manifest.json'
        if (Test-Path -LiteralPath $manifestPath) {
            $status = (Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json).status
            if ($status -eq 'success') { $selectedName = $candidate.Name; break }
        }
    }
}

if ([string]::IsNullOrWhiteSpace($selectedName)) {
    $result = [ordered]@{
        schema_version = 1; checked_at = (Get-Date).ToUniversalTime().ToString('o')
        set_name = ''; status = 'missing'; database_dump_ok = $false
        attachments_ok = $false; legacy_import_ok = $false; manifest_ok = $false
        error = 'No successful backup set found'; next_backup_at = $null
    }
    $result | ConvertTo-Json | Set-Content -LiteralPath $statusPath -Encoding UTF8
    Write-Host 'Backup status: missing (no successful set)'
    exit 1
}

$setPath = Join-Path $BackupRoot $selectedName
$manifestPath = Join-Path $setPath 'manifest.json'
$manifest = $null
if (Test-Path -LiteralPath $manifestPath) {
    $manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
    $required = @('schema_version', 'set_name', 'status', 'database', 'attachments', 'legacy_import')
    $missing = @($required | Where-Object { $null -eq $manifest.$_ })
    $manifestOk = ($missing.Count -eq 0 -and $manifest.schema_version -eq 1 -and $manifest.status -eq 'success')
    if (-not $manifestOk) { $errors += 'manifest is missing required fields or is not a successful backup' }
} else {
    $errors += 'manifest.json is missing'
}

$dumpPath = Join-Path $setPath 'database.dump'
if ($manifest -ne $null -and (Test-Path -LiteralPath $dumpPath)) {
    $dump = Get-Item -LiteralPath $dumpPath
    $dumpOk = ($dump.Length -eq [int64]$manifest.database.size_bytes)
    if (-not $dumpOk) { $errors += 'database dump size does not match the manifest' }
    if ($dumpOk -and -not $SkipDumpCheck) {
        try {
            & docker compose cp $dumpPath 'db:/tmp/verify-backup.dump' | Out-Null
            & docker compose exec -T db pg_restore --list /tmp/verify-backup.dump | Out-Null
            if ($LASTEXITCODE -ne 0) { $dumpOk = $false; $errors += 'pg_restore could not read the dump' }
            & docker compose exec -T db rm -f /tmp/verify-backup.dump | Out-Null
        } catch {
            $dumpOk = $false
            $errors += "could not verify the dump with the database container: $($_.Exception.Message)"
        }
    }
} else {
    $errors += 'database.dump is missing'
}

if ($manifest -ne $null) {
    $attachmentStats = Get-TreeStats -Path (Join-Path $setPath 'attachments')
    $attachmentsOk = ($attachmentStats.file_count -eq [int]$manifest.attachments.file_count -and
        $attachmentStats.size_bytes -eq [int64]$manifest.attachments.size_bytes)
    if (-not $attachmentsOk) { $errors += 'attachment count or size does not match the manifest' }

    $legacyStats = Get-TreeStats -Path (Join-Path $setPath 'legacy-import')
    $legacyOk = ($legacyStats.file_count -eq [int]$manifest.legacy_import.file_count -and
        $legacyStats.size_bytes -eq [int64]$manifest.legacy_import.size_bytes)
    if (-not $legacyOk) { $errors += 'legacy-import count or size does not match the manifest' }
}

$ok = ($manifestOk -and $dumpOk -and $attachmentsOk -and $legacyOk)
$result = [ordered]@{
    schema_version  = 1
    checked_at      = (Get-Date).ToUniversalTime().ToString('o')
    set_name        = $selectedName
    status          = if ($ok) { 'ok' } else { 'failed' }
    database_dump_ok = $dumpOk
    attachments_ok  = $attachmentsOk
    legacy_import_ok = $legacyOk
    manifest_ok     = $manifestOk
    error           = if ($ok) { $null } else { ($errors -join '; ') }
    next_backup_at  = $null
}
$result | ConvertTo-Json | Set-Content -LiteralPath $statusPath -Encoding UTF8

if ($ok) {
    Write-Host "Backup status: ok ($selectedName)"
    exit 0
}
Write-Host ("Backup status: failed ({0}) - {1}" -f $selectedName, ($errors -join '; '))
exit 1
