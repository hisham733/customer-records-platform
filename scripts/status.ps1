[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')

$envValues = Read-DotEnv
$repo = Get-RepoRoot
Push-Location $repo
try {
    $failed = $false
    foreach ($service in @('db', 'backend', 'frontend', 'caddy')) {
        $health = Get-ServiceHealth -Service $service
        if ($health -ne 'healthy') { $failed = $true }
        Write-Host ("{0,-10} {1}" -f $service, $health)
    }

    Write-Host ''
    Write-Host ("Server time: {0}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz'))

    $dataRoot = Resolve-HostPath $envValues['DATA_ROOT']
    $drive = (Get-Item -LiteralPath $dataRoot).PSDrive
    if ($drive) {
        Write-Host ("Free space on {0}: {1:N1} GB" -f $drive.Name, ($drive.Free / 1GB))
    }

    Write-Host ''
    Write-Host 'Mount paths:'
    Write-Host ("  attachments   {0} -> /data/attachments" -f (Join-Path $dataRoot 'attachments'))
    Write-Host ("  legacy-import {0} -> /data/legacy-import" -f (Join-Path $dataRoot 'legacy-import'))
    $backupRoot = Resolve-HostPath $envValues['BACKUP_DIR']
    Write-Host ("  backups       {0} (read-only)" -f $backupRoot)
    Write-Host ("  imports       {0} -> /data/imports" -f (Join-Path $dataRoot 'imports'))

    $backupStatusPath = Join-Path $backupRoot 'backup-status.json'
    Write-Host ''
    if (Test-Path -LiteralPath $backupStatusPath) {
        $backupStatus = Get-Content -LiteralPath $backupStatusPath -Raw | ConvertFrom-Json
        Write-Host ("Backup status: {0} (set {1}, checked {2})" -f $backupStatus.status, $backupStatus.set_name, $backupStatus.checked_at)
        if ($backupStatus.error) { Write-Host ("  {0}" -f $backupStatus.error) }
        if ($backupStatus.status -ne 'ok') { $failed = $true }
    } else {
        Write-Host 'Backup status: not recorded yet (run scripts/verify-backup.ps1)'
    }

    $heartbeatPath = Join-Path $backupRoot 'backup-scheduler.json'
    if (Test-Path -LiteralPath $heartbeatPath) {
        $heartbeat = Get-Content -LiteralPath $heartbeatPath -Raw | ConvertFrom-Json
        Write-Host ("Scheduler: {0} (checked {1}, next {2})" -f $heartbeat.state, $heartbeat.checked_at, $heartbeat.next_due_at)
        if ($heartbeat.error) { Write-Host ("  {0}" -f $heartbeat.error) }
    } else {
        Write-Host 'Scheduler: no heartbeat yet'
    }

    foreach ($service in @('preflight', 'backend', 'caddy')) {
        $errors = (& docker compose logs --tail=20 $service 2>$null | Select-String -Pattern 'error|fail|exception' -CaseSensitive:$false)
        if ($errors) {
            Write-Host ''
            Write-Host ("Recent {0} problems:" -f $service)
            $errors | ForEach-Object { Write-Host ("  {0}" -f $_.Line) }
        }
    }

    if ($failed) { exit 1 }
    exit 0
}
finally {
    Pop-Location
}
