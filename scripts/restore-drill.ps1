[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Set,
    [switch]$Force,
    [int]$SampleCount = 10
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')

$envValues = Read-DotEnv
$repo = Get-RepoRoot
$dataRoot = Resolve-HostPath $envValues['DATA_ROOT']
$backupRoot = Resolve-HostPath $envValues['BACKUP_DIR']
$dbUser = $envValues['POSTGRES_USER']
$dbName = $envValues['POSTGRES_DB']
$setPath = Join-Path $backupRoot $Set
$manifest = Get-Content -LiteralPath (Join-Path $setPath 'manifest.json') -Raw | ConvertFrom-Json

$started = Get-Date
& (Join-Path $PSScriptRoot 'restore.ps1') -Set $Set -Force:$Force
if ($LASTEXITCODE -ne 0) {
    Write-Error 'Restore failed; drill not completed.'
    exit 1
}
$finished = Get-Date
$duration = $finished - $started

Push-Location $repo
try {
    $customersAfter = [int]((& docker compose exec -T db psql -U $dbUser -d $dbName -tAc 'SELECT count(*) FROM customers;' | Out-String).Trim())
    $attachmentsAfter = [int]((& docker compose exec -T db psql -U $dbUser -d $dbName -tAc 'SELECT count(*) FROM attachments;' | Out-String).Trim())
    $paths = @(& docker compose exec -T db psql -U $dbUser -d $dbName -tAc "SELECT stored_path FROM attachments ORDER BY created_at DESC LIMIT $SampleCount;" | ForEach-Object { $_.Trim() } | Where-Object { $_ })
} finally {
    Pop-Location
}

$customersBefore = [int]$manifest.database.table_rows
$attachmentsBefore = [int]$manifest.attachments.file_count
$setAge = (Get-Date).ToUniversalTime() - ([datetime]$manifest.finished_at).ToUniversalTime()
$rpoOk = $setAge.TotalHours -le 24
$durationOk = $duration.TotalHours -le 2
$countsOk = ($customersAfter -eq $customersBefore -and $attachmentsAfter -eq $attachmentsBefore)

$samples = @()
$sampleOk = $true
foreach ($relative in $paths) {
    $backupFile = Join-Path (Join-Path $setPath 'attachments') $relative
    $restoredFile = Join-Path (Join-Path $dataRoot 'attachments') $relative
    $backupHash = if (Test-Path -LiteralPath $backupFile) { (Get-FileHash -LiteralPath $backupFile -Algorithm SHA256).Hash } else { 'missing' }
    $restoredHash = if (Test-Path -LiteralPath $restoredFile) { (Get-FileHash -LiteralPath $restoredFile -Algorithm SHA256).Hash } else { 'missing' }
    $match = ($backupHash -eq $restoredHash -and $backupHash -ne 'missing')
    if (-not $match) { $sampleOk = $false }
    $samples += [ordered]@{ path = $relative; backup = $backupHash; restored = $restoredHash; match = $match }
}

$ok = ($durationOk -and $countsOk -and $sampleOk -and $rpoOk)
$result = if ($ok) { 'PASS' } else { 'FAIL' }

$record = @"
### Drill $($started.ToString('yyyy-MM-dd HH:mm:ss'))

| Field | Value |
|---|---|
| Operator | $env:USERNAME |
| Backup set | $Set |
| Set finished at | $($manifest.finished_at) |
| Set age at drill start | $([Math]::Round($setAge.TotalHours, 2)) hours |
| Restore start | $($started.ToString('o')) |
| All parts healthy at | $($finished.ToString('o')) |
| Duration | $([Math]::Round($duration.TotalMinutes, 1)) minutes |
| Target (<= 2 hours) | $(if ($durationOk) { 'met' } else { 'FAILED' }) |
| Customers before (manifest) | $customersBefore |
| Customers after | $customersAfter |
| Attachments before (manifest) | $attachmentsBefore |
| Attachments after | $attachmentsAfter |
| Sampled documents compared | $($samples.Count) |
| Sample result | $(if ($sampleOk) { 'all match' } else { 'MISMATCH' }) |
| RPO check (<= 24 hours) | $(if ($rpoOk) { 'met' } else { 'FAILED' }) |
| Result | $result |

**Sample detail**

| Stored path | Backup SHA-256 | Restored SHA-256 | Match |
|---|---|---|---|
"@

foreach ($sample in $samples) {
    $record += "`n| $($sample.path) | $($sample.backup) | $($sample.restored) | $($sample.match) |"
}
$record += "`n`n"
Add-Content -LiteralPath (Join-Path (Join-Path $repo 'docs') 'RESTORE-DRILL-RECORD.md') -Value $record -Encoding UTF8

if ($ok) {
    Write-Host "Restore drill PASSED in $([Math]::Round($duration.TotalMinutes, 1)) minutes."
    exit 0
}
Write-Host "Restore drill FAILED (duration ok=$durationOk, counts ok=$countsOk, samples ok=$sampleOk, rpo ok=$rpoOk)."
exit 1
