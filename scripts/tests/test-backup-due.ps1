[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'fixtures.ps1')

$script = Join-Path (Split-Path -Parent $PSScriptRoot) 'backup-due.ps1'
$now = '2026-11-26T10:00:00'
$config = '{"enabled":true,"schedule_time":"02:00","retention_sets":30,"version":1}'

function Run-Tick {
    param([string]$Root, [string]$Config = $config)
    & pwsh -NoProfile -File $script -BackupRoot $Root -ConfigJson $Config -Now $now -NoRun | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "backup-due exited $LASTEXITCODE" }
    return Get-Content -LiteralPath (Join-Path $Root 'backup-scheduler.json') -Raw | ConvertFrom-Json
}

$root = Join-Path ([System.IO.Path]::GetTempPath()) ("records-due-" + [guid]::NewGuid().ToString('N'))
try {
    New-Item -ItemType Directory -Force -Path $root | Out-Null
    $heartbeat = Run-Tick -Root $root
    if ($heartbeat.state -ne 'due') { throw "no success must be due, got $($heartbeat.state)" }

    New-TestBackupSet -Root $root -Name '2026-11-24_020000' -FinishedAt '2026-11-24T02:00:00Z' | Out-Null
    $heartbeat = Run-Tick -Root $root
    if ($heartbeat.state -ne 'due') { throw "older than 26h must be due, got $($heartbeat.state)" }

    Remove-Item -LiteralPath (Join-Path $root '2026-11-24_020000') -Recurse -Force
    New-TestBackupSet -Root $root -Name '2026-11-26_020000' -FinishedAt '2026-11-26T02:00:00Z' | Out-Null
    $heartbeat = Run-Tick -Root $root
    if ($heartbeat.state -ne 'idle') { throw "recent success after schedule must be idle, got $($heartbeat.state)" }

    $heartbeat = Run-Tick -Root $root -Config '{"enabled":false,"schedule_time":"02:00","retention_sets":30,"version":1}'
    if ($heartbeat.state -ne 'disabled') { throw "disabled must win, got $($heartbeat.state)" }

    $lock = Join-Path $root '.backup.lock'
    New-Item -ItemType File -Path $lock -Value 'lock' | Out-Null
    $heartbeat = Run-Tick -Root $root
    if ($heartbeat.state -ne 'running') { throw "fresh lock must be running, got $($heartbeat.state)" }

    $old = [datetime]'2026-11-26T06:00:00'
    (Get-Item -LiteralPath $lock -Force).LastWriteTime = $old
    $heartbeat = Run-Tick -Root $root
    if ($heartbeat.state -ne 'error') { throw "stale lock must be error, got $($heartbeat.state)" }
    Remove-Item -LiteralPath $lock -Force

    New-Item -ItemType Directory -Force -Path (Join-Path $root '2026-11-26_100000.partial') | Out-Null
    $heartbeat = Run-Tick -Root $root
    if ($heartbeat.state -ne 'running') { throw "partial must be running, got $($heartbeat.state)" }

    Write-Host 'backup due/heartbeat test passed'
    exit 0
}
finally {
    Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue
}
