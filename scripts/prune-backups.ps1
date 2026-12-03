[CmdletBinding()]
param(
    [string]$Root = '',
    [Alias("RetentionDays")][int]$RetentionSets = 0,
    [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')

if ([string]::IsNullOrWhiteSpace($Root)) {
    $envValues = Read-DotEnv
    $Root = Resolve-HostPath $envValues['BACKUP_DIR']
    if ($RetentionSets -le 0) {
        if ($envValues['BACKUP_RETENTION_SETS']) {
            $RetentionSets = [int]$envValues['BACKUP_RETENTION_SETS']
        } else {
            $RetentionSets = [int]$envValues['BACKUP_RETENTION_DAYS']
        }
    }
}
if ($RetentionSets -le 0) { $RetentionSets = 30 }

if (-not (Test-Path -LiteralPath $Root)) {
    Write-Host "Backup root does not exist: $Root"
    exit 0
}

$sets = Get-ChildItem -LiteralPath $Root -Directory |
    Where-Object { $_.Name -match '^\d{4}-\d{2}-\d{2}_\d{6}$' } |
    Sort-Object Name -Descending

$successful = @()
$failed = 0
foreach ($set in $sets) {
    $manifestPath = Join-Path $set.FullName 'manifest.json'
    if (-not (Test-Path -LiteralPath $manifestPath)) {
        $failed += 1
        continue
    }
    $status = (Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json).status
    if ($status -eq 'success') {
        $successful += $set
    } else {
        $failed += 1
    }
}

$keep = $successful | Select-Object -First $RetentionSets
$remove = $successful | Select-Object -Skip $RetentionSets

foreach ($set in $remove) {
    if ($DryRun) {
        Write-Host "DRY RUN would delete $($set.Name)"
    } else {
        Remove-Item -LiteralPath $set.FullName -Recurse -Force
        Write-Host "Deleted $($set.Name)"
    }
}

Write-Host ("Kept {0} successful sets, deleted {1}, left {2} failed/partial sets untouched." -f @($keep).Count, @($remove).Count, $failed)
exit 0
