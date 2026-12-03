[CmdletBinding()]
param(
    [string]$Label = '',
    [int]$RetentionSets = 0
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')

$envValues = Read-DotEnv
$repo = Get-RepoRoot
$dataRoot = Resolve-HostPath $envValues['DATA_ROOT']
$backupRoot = Resolve-HostPath $envValues['BACKUP_DIR']
if ($RetentionSets -gt 0) {
    $retention = $RetentionSets
} elseif ($envValues['BACKUP_RETENTION_SETS']) {
    $retention = [int]$envValues['BACKUP_RETENTION_SETS']
} else {
    $retention = [int]$envValues['BACKUP_RETENTION_DAYS']
}
if ($retention -le 0) { $retention = 30 }
$dbUser = $envValues['POSTGRES_USER']
$dbName = $envValues['POSTGRES_DB']
$appVersion = $envValues['APP_VERSION']

$startedAt = (Get-Date).ToUniversalTime()
$setName = Get-Date -Format 'yyyy-MM-dd_HHmmss'
$lockPath = Join-Path $backupRoot '.backup.lock'
$lockHeld = $false
$partial = Join-Path $backupRoot "$setName.partial"
$final = Join-Path $backupRoot $setName

function Get-TreeStats {
    param([string]$Path)
    if (-not (Test-Path -LiteralPath $Path)) {
        return @{ file_count = 0; size_bytes = 0 }
    }
    $files = @(Get-ChildItem -LiteralPath $Path -Recurse -File -ErrorAction SilentlyContinue)
    $size = if ($files.Count -eq 0) { [int64]0 } else {
        $measured = $files | Measure-Object -Property Length -Sum
        if ($null -eq $measured.Sum) { [int64]0 } else { [int64]$measured.Sum }
    }
    return @{ file_count = $files.Count; size_bytes = [int64]$size }
}

function Write-Manifest {
    param(
        [string]$Directory,
        [string]$Status,
        [string]$ErrorText = $null,
        [int]$TableRows = 0,
        [int64]$DumpBytes = 0,
        [hashtable]$AttachmentStats = @{ file_count = 0; size_bytes = 0 },
        [hashtable]$LegacyStats = @{ file_count = 0; size_bytes = 0 },
        [string]$DbRevision = ''
    )
    $finished = (Get-Date).ToUniversalTime()
    $manifest = [ordered]@{
        schema_version   = 1
        set_name         = $setName
        status           = $Status
        started_at       = $startedAt.ToString('o')
        finished_at      = if ($Status -eq 'partial') { $null } else { $finished.ToString('o') }
        app_version      = $appVersion
        db_revision      = $DbRevision
        label            = if ([string]::IsNullOrWhiteSpace($Label)) { $null } else { $Label }
        error            = $ErrorText
        host             = [ordered]@{
            hostname     = $env:COMPUTERNAME
            site_address = $envValues['SITE_ADDRESS']
        }
        database         = [ordered]@{
            dump_file  = 'database.dump'
            size_bytes = [int64]$DumpBytes
            table_rows = [int]$TableRows
        }
        attachments      = [ordered]@{
            path       = (Join-Path $dataRoot 'attachments')
            file_count = [int]$AttachmentStats.file_count
            size_bytes = [int64]$AttachmentStats.size_bytes
        }
        legacy_import    = [ordered]@{
            path       = (Join-Path $dataRoot 'legacy-import')
            file_count = [int]$LegacyStats.file_count
            size_bytes = [int64]$LegacyStats.size_bytes
        }
        duration_seconds = [int][Math]::Max(0, ($finished - $startedAt).TotalSeconds)
    }
    $manifest | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $Directory 'manifest.json') -Encoding UTF8
}

Push-Location $repo
try {
    if (-not (Test-Path -LiteralPath $backupRoot)) {
        New-Item -ItemType Directory -Force -Path $backupRoot | Out-Null
    }
    try {
        New-Item -ItemType File -Path $lockPath -Value (Get-Date).ToUniversalTime().ToString('o') -ErrorAction Stop | Out-Null
    } catch {
        throw 'Another backup is already running (backup lock exists).'
    }
    $lockHeld = $true

    New-Item -ItemType Directory -Force -Path $partial | Out-Null

    try {
        $revisionRaw = (& docker compose run --rm --no-deps --entrypoint alembic backend current 2>$null | Out-String)
        $revisionLine = ($revisionRaw -split "`r?`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ -match '^[0-9a-zA-Z_]+' } | Select-Object -First 1)
        $dbRevision = if ($revisionLine) { ($revisionLine -split ' ')[0] } else { '' }
        if ([string]::IsNullOrWhiteSpace($dbRevision)) { throw 'could not read the database revision' }

        $remoteDump = "/tmp/records-$setName.dump"
        & docker compose exec -T db pg_dump -U $dbUser -d $dbName -Fc -f $remoteDump
        if ($LASTEXITCODE -ne 0) { throw 'pg_dump failed' }

        & docker compose cp "db:$remoteDump" (Join-Path $partial 'database.dump')
        if ($LASTEXITCODE -ne 0) { throw 'copying the database dump failed' }

        & docker compose exec -T db rm -f $remoteDump | Out-Null

        $dump = Get-Item -LiteralPath (Join-Path $partial 'database.dump')

        $attachmentSource = Join-Path $dataRoot 'attachments'
        $legacySource = Join-Path $dataRoot 'legacy-import'
        Copy-Item -LiteralPath $attachmentSource -Destination (Join-Path $partial 'attachments') -Recurse -Force
        Copy-Item -LiteralPath $legacySource -Destination (Join-Path $partial 'legacy-import') -Recurse -Force

        $rowsText = (& docker compose exec -T db psql -U $dbUser -d $dbName -tAc 'SELECT count(*) FROM customers;' | Out-String).Trim()
        $rows = 0
        [void][int]::TryParse($rowsText, [ref]$rows)

        $attachmentStats = Get-TreeStats -Path $attachmentSource
        $legacyStats = Get-TreeStats -Path $legacySource

        Write-Manifest -Directory $partial -Status 'success' -TableRows $rows -DumpBytes $dump.Length `
            -AttachmentStats $attachmentStats -LegacyStats $legacyStats -DbRevision $dbRevision
        Set-Content -LiteralPath (Join-Path $partial 'README.txt') -Encoding UTF8 `
            -Value 'Restore with scripts/restore.ps1. See docs/RUNBOOK.md section 10.'

        Rename-Item -LiteralPath $partial -NewName $setName

        & (Join-Path $PSScriptRoot 'prune-backups.ps1') -Root $backupRoot -RetentionSets $retention
        if ($LASTEXITCODE -ne 0) { throw 'retention pruning failed' }

        Write-Host "Backup complete: $final"
        Write-Host "Customers: $rows, attachments: $($attachmentStats.file_count) files"

        & (Join-Path $PSScriptRoot 'verify-backup.ps1') -Set $setName -BackupRoot $backupRoot
        if ($LASTEXITCODE -ne 0) {
            Write-ScriptLog -Name 'backup' -Message 'backup verification failed'
            Write-Error 'Backup was created but verification failed. See backup-status.json.'
            exit 1
        }
        exit 0
    }
    catch {
        Write-Manifest -Directory $partial -Status 'failed' -ErrorText $_.Exception.Message -DbRevision $dbRevision
        $failureStatus = [ordered]@{
            schema_version = 1; checked_at = (Get-Date).ToUniversalTime().ToString('o')
            set_name = $setName; status = 'failed'; database_dump_ok = $false
            attachments_ok = $false; legacy_import_ok = $false; manifest_ok = $false
            error = $_.Exception.Message; next_backup_at = $null
        }
        $failureStatus | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $backupRoot 'backup-status.json') -Encoding UTF8
        Write-ScriptLog -Name 'backup' -Message $_.Exception.Message
        Write-Error "Backup failed: $($_.Exception.Message). See $partial"
        exit 1
    }
}
finally {
    if ($lockHeld -and (Test-Path -LiteralPath $lockPath)) {
        Remove-Item -LiteralPath $lockPath -Force -ErrorAction SilentlyContinue
    }
    Pop-Location
}
