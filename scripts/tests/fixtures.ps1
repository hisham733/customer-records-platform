# Test fixtures for backup scripts. Dot-source this file.

function New-TestBackupSet {
    param(
        [Parameter(Mandatory = $true)][string]$Root,
        [Parameter(Mandatory = $true)][string]$Name,
        [string]$Status = 'success',
        [int]$AttachmentCount = 2,
        [int]$LegacyCount = 1,
        [int64]$DumpBytes = 128,
        [string]$FinishedAt = '2026-11-24T01:05:00Z'
    )
    $setPath = Join-Path $Root $Name
    New-Item -ItemType Directory -Force -Path $setPath | Out-Null
    New-Item -ItemType Directory -Force -Path (Join-Path $setPath 'attachments') | Out-Null
    New-Item -ItemType Directory -Force -Path (Join-Path $setPath 'legacy-import') | Out-Null
    [System.IO.File]::WriteAllBytes((Join-Path $setPath 'database.dump'), [byte[]]::new($DumpBytes))
    $fileSize = 10
    for ($i = 1; $i -le $AttachmentCount; $i++) {
        [System.IO.File]::WriteAllBytes((Join-Path $setPath "attachments/a$i.txt"), [byte[]]::new($fileSize))
    }
    for ($i = 1; $i -le $LegacyCount; $i++) {
        [System.IO.File]::WriteAllBytes((Join-Path $setPath "legacy-import/l$i.txt"), [byte[]]::new($fileSize))
    }
    $manifest = [ordered]@{
        schema_version   = 1
        set_name         = $Name
        status           = $Status
        started_at       = '2026-11-24T01:00:00Z'
        finished_at      = $FinishedAt
        app_version      = '0.4.0'
        db_revision      = '0005'
        label            = $null
        error            = if ($Status -eq 'success') { $null } else { 'test failure' }
        host             = [ordered]@{ hostname = 'test'; site_address = 'testserver' }
        database         = [ordered]@{ dump_file = 'database.dump'; size_bytes = $DumpBytes; table_rows = 10 }
        attachments      = [ordered]@{ path = (Join-Path $setPath 'attachments'); file_count = $AttachmentCount; size_bytes = ($AttachmentCount * $fileSize) }
        legacy_import    = [ordered]@{ path = (Join-Path $setPath 'legacy-import'); file_count = $LegacyCount; size_bytes = ($LegacyCount * $fileSize) }
        duration_seconds = 300
    }
    $manifest | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $setPath 'manifest.json') -Encoding UTF8
    return $setPath
}

function New-TestBackupRoot {
    param([Parameter(Mandatory = $true)][string]$Root)
    New-Item -ItemType Directory -Force -Path $Root | Out-Null
    $base = [datetime]'2026-11-01T02:00:00'
    for ($i = 0; $i -lt 35; $i++) {
        $name = $base.AddDays($i).ToString('yyyy-MM-dd_HHmmss')
        New-TestBackupSet -Root $Root -Name $name | Out-Null
    }
    New-TestBackupSet -Root $Root -Name '2026-11-20_030000' -Status 'failed' | Out-Null
    New-Item -ItemType Directory -Force -Path (Join-Path $Root '2026-11-21_030000.partial') | Out-Null
    return $Root
}
