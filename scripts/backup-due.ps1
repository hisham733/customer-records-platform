[CmdletBinding()]
param(
    [string]$BackupRoot = '',
    [datetime]$Now = (Get-Date),
    [string]$ConfigJson = '',
    [switch]$NoRun
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')

$envValues = Read-DotEnv
if ([string]::IsNullOrWhiteSpace($BackupRoot)) {
    $BackupRoot = Resolve-HostPath $envValues['BACKUP_DIR']
}
New-Item -ItemType Directory -Force -Path $BackupRoot | Out-Null
$heartbeatPath = Join-Path $BackupRoot 'backup-scheduler.json'
$lockPath = Join-Path $BackupRoot '.backup.lock'

function Write-Heartbeat {
    param(
        [string]$State,
        $NextDue = $null,
        $Reason = $null,
        $ErrorText = $null,
        [int]$PolicyVersion = 0
    )
    $heartbeat = [ordered]@{
        schema_version = 1
        checked_at     = ([datetimeoffset]$Now).ToUniversalTime().ToString('o')
        state          = $State
        next_due_at    = if ($null -ne $NextDue) { ([datetimeoffset]$NextDue).ToString('o') } else { $null }
        reason         = $Reason
        error          = $ErrorText
        policy_version = if ($PolicyVersion -gt 0) { $PolicyVersion } else { $null }
    }
    $heartbeat | ConvertTo-Json | Set-Content -LiteralPath $heartbeatPath -Encoding UTF8
}

function Get-Config {
    if (-not [string]::IsNullOrWhiteSpace($ConfigJson)) {
        return $ConfigJson | ConvertFrom-Json
    }
    $raw = (& docker compose exec -T backend python -m app.tools.backup_config --json 2>$null | Out-String).Trim()
    if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($raw)) {
        throw 'backend policy read failed'
    }
    return $raw | ConvertFrom-Json
}

function Get-Success {
    $sets = Get-ChildItem -LiteralPath $BackupRoot -Directory -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -match '^\d{4}-\d{2}-\d{2}_\d{6}$' } |
        Sort-Object Name -Descending
    foreach ($set in $sets) {
        $manifestPath = Join-Path $set.FullName 'manifest.json'
        if (-not (Test-Path -LiteralPath $manifestPath)) { continue }
        try {
            $manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
        } catch {
            continue
        }
        if ($manifest.status -eq 'success') {
            $finished = $null
            try {
                $finished = [datetime]::Parse(
                    $manifest.finished_at,
                    [Globalization.CultureInfo]::InvariantCulture,
                    [Globalization.DateTimeStyles]::RoundtripKind
                ).ToLocalTime()
            } catch {
                $finished = $set.LastWriteTime
            }
            return [pscustomobject]@{ Name = $set.Name; FinishedAt = $finished; Manifest = $manifest }
        }
    }
    return $null
}

function Get-NextDue {
    param($Config, $LastSuccess)
    if (-not $Config.enabled) { return $null }
    $parts = $Config.schedule_time -split ':'
    $scheduledToday = $Now.Date.AddHours([int]$parts[0]).AddMinutes([int]$parts[1])
    if ($null -eq $LastSuccess) { return $Now }
    $finished = $LastSuccess.FinishedAt
    if (($Now - $finished).TotalHours -gt 26) { return $Now }
    if ($finished -ge $scheduledToday) { return $scheduledToday.AddDays(1) }
    if ($Now -lt $scheduledToday) { return $scheduledToday }
    return $Now
}

function Test-Due {
    param($Config, $LastSuccess)
    if (-not $Config.enabled) { return $false }
    if ($null -eq $LastSuccess) { return $true }
    $parts = $Config.schedule_time -split ':'
    $scheduledToday = $Now.Date.AddHours([int]$parts[0]).AddMinutes([int]$parts[1])
    if (($Now - $LastSuccess.FinishedAt).TotalHours -gt 26) { return $true }
    if ($LastSuccess.FinishedAt -ge $scheduledToday) { return $false }
    return ($Now -ge $scheduledToday)
}

try {
    $config = Get-Config
} catch {
    Write-Heartbeat -State 'error' -Reason 'backend_unavailable' -ErrorText $_.Exception.Message
    exit 0
}

$policyVersion = if ($null -ne $config.version) { [int]$config.version } else { 0 }
if (-not $config.enabled) {
    Write-Heartbeat -State 'disabled' -NextDue $null -Reason 'disabled' -PolicyVersion $policyVersion
    exit 0
}

$lastSuccess = Get-Success
$nextDue = Get-NextDue -Config $config -LastSuccess $lastSuccess

if (Test-Path -LiteralPath $lockPath) {
    $ageHours = ($Now - (Get-Item -LiteralPath $lockPath -Force).LastWriteTime).TotalHours
    if ($ageHours -gt 3) {
        Write-Heartbeat -State 'error' -NextDue $nextDue -Reason 'stale_lock' -ErrorText 'backup lock is older than 3 hours' -PolicyVersion $policyVersion
    } else {
        Write-Heartbeat -State 'running' -NextDue $nextDue -Reason 'lock' -PolicyVersion $policyVersion
    }
    exit 0
}
$partial = Get-ChildItem -LiteralPath $BackupRoot -Directory -Filter '*.partial' -ErrorAction SilentlyContinue | Select-Object -First 1
if ($null -ne $partial) {
    Write-Heartbeat -State 'running' -NextDue $nextDue -Reason 'partial' -PolicyVersion $policyVersion
    exit 0
}

if (-not (Test-Due -Config $config -LastSuccess $lastSuccess)) {
    Write-Heartbeat -State 'idle' -NextDue $nextDue -Reason 'not_due' -PolicyVersion $policyVersion
    exit 0
}
if ($NoRun) {
    Write-Heartbeat -State 'due' -NextDue $nextDue -Reason 'due' -PolicyVersion $policyVersion
    exit 0
}

Write-Heartbeat -State 'due' -NextDue $nextDue -Reason 'due' -PolicyVersion $policyVersion
try {
    & (Join-Path $PSScriptRoot 'backup.ps1') -RetentionSets ([int]$config.retention_sets) -Label 'auto'
    if ($LASTEXITCODE -ne 0) { throw "backup.ps1 exited with $LASTEXITCODE" }
    $after = Get-Success
    $afterNext = Get-NextDue -Config $config -LastSuccess $after
    Write-Heartbeat -State 'backed_up' -NextDue $afterNext -Reason 'backed_up' -PolicyVersion $policyVersion
    exit 0
} catch {
    $after = Get-Success
    $afterNext = Get-NextDue -Config $config -LastSuccess $after
    Write-Heartbeat -State 'error' -NextDue $afterNext -Reason 'backup_failed' -ErrorText $_.Exception.Message -PolicyVersion $policyVersion
    Write-ScriptLog -Name 'backup-tick' -Message $_.Exception.Message
    exit 0
}
