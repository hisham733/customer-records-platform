[CmdletBinding()]
param(
    [string]$Root = '',
    [int]$Retention = 30,
    [string]$Output = '',
    [switch]$Keep
)

$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'tests/fixtures.ps1')

$prune = Join-Path $PSScriptRoot 'prune-backups.ps1'
if (-not (Test-Path -LiteralPath $prune)) {
    Write-Error "prune-backups.ps1 not found at $prune"
    exit 1
}

if ([string]::IsNullOrWhiteSpace($Output)) {
    $Output = Join-Path (Join-Path $repo 'docs') 'evidence/retention-proof.txt'
}

$createdRoot = $false
if ([string]::IsNullOrWhiteSpace($Root)) {
    $Root = Join-Path ([System.IO.Path]::GetTempPath()) ("records-retention-" + [guid]::NewGuid().ToString('N'))
    $createdRoot = $true
}

function Get-RetentionSnapshot {
    param([Parameter(Mandatory = $true)][string]$Path)
    $success = @()
    $failed = @()
    $partial = @()
    foreach ($dir in Get-ChildItem -LiteralPath $Path -Directory -ErrorAction Stop) {
        if ($dir.Name -match '\.partial$') {
            $partial += $dir.Name
            continue
        }
        if ($dir.Name -notmatch '^\d{4}-\d{2}-\d{2}_\d{6}$') { continue }
        $manifestPath = Join-Path $dir.FullName 'manifest.json'
        if (-not (Test-Path -LiteralPath $manifestPath)) {
            $failed += $dir.Name
            continue
        }
        $status = (Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json).status
        if ($status -eq 'success') {
            $success += $dir.Name
        } else {
            $failed += $dir.Name
        }
    }
    [pscustomobject]@{
        Success = @($success | Sort-Object)
        Failed  = @($failed | Sort-Object)
        Partial = @($partial | Sort-Object)
    }
}

try {
    if ($createdRoot) {
        New-Item -ItemType Directory -Force -Path $Root | Out-Null
    } elseif (Test-Path -LiteralPath $Root) {
        if (@(Get-ChildItem -LiteralPath $Root -Force).Count -gt 0) {
            Write-Error "Root '$Root' is not empty. Use a new or empty folder, or omit -Root for a temporary one."
            exit 1
        }
    } else {
        New-Item -ItemType Directory -Force -Path $Root | Out-Null
    }

    New-TestBackupRoot -Root $Root | Out-Null
    $before = Get-RetentionSnapshot -Path $Root

    if ($before.Success.Count -ne 35) { throw "fixture created $($before.Success.Count) successful sets, expected 35" }
    if ($before.Failed.Count -ne 1) { throw "fixture created $($before.Failed.Count) failed sets, expected 1" }
    if ($before.Partial.Count -ne 1) { throw "fixture created $($before.Partial.Count) partial sets, expected 1" }

    $dryRunOutput = (& pwsh -NoProfile -File $prune -Root $Root -RetentionDays $Retention -DryRun 2>&1 | Out-String).Trim()
    if ($LASTEXITCODE -ne 0) { throw "prune dry run failed with exit code $LASTEXITCODE" }

    $pruneOutput = (& pwsh -NoProfile -File $prune -Root $Root -RetentionDays $Retention 2>&1 | Out-String).Trim()
    if ($LASTEXITCODE -ne 0) { throw "prune run failed with exit code $LASTEXITCODE" }

    $after = Get-RetentionSnapshot -Path $Root

    $deleted = @($before.Success | Where-Object { $_ -notin $after.Success })
    $expectedDeleted = @($before.Success | Select-Object -First ($before.Success.Count - $Retention))
    $expectedKept = @($before.Success | Select-Object -Last $Retention)

    if ($after.Success.Count -ne $Retention) { throw "expected $Retention successful sets after prune, found $($after.Success.Count)" }
    if ($deleted.Count -ne ($before.Success.Count - $Retention)) { throw "expected 5 deleted sets, found $($deleted.Count)" }
    if ((@($deleted | Sort-Object) -join ',') -ne (@($expectedDeleted | Sort-Object) -join ',')) {
        throw 'the deleted sets are not the oldest successful sets'
    }
    if ((@($after.Success) -join ',') -ne (@($expectedKept) -join ',')) {
        throw 'the kept sets are not the newest successful sets'
    }
    if ($after.Failed.Count -ne 1 -or $after.Failed[0] -ne $before.Failed[0]) {
        throw 'the failed set was not preserved'
    }
    if ($after.Partial.Count -ne 1 -or $after.Partial[0] -ne $before.Partial[0]) {
        throw 'the partial set was not preserved'
    }

    $generatedAt = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss zzz')
    $hostName = [System.Net.Dns]::GetHostName()
    $pwshVersion = $PSVersionTable.PSVersion.ToString()

    $lines = @()
    $lines += 'Retention proof: Customer Records Platform'
    $lines += ''
    $lines += "Generated: $generatedAt"
    $lines += "Host: $hostName ($([System.Runtime.InteropServices.RuntimeInformation]::OSDescription))"
    $lines += "PowerShell: $pwshVersion"
    $lines += "Fixture: scripts/tests/fixtures.ps1 (synthetic sets only, no customer data)"
    $lines += 'Rule: keep the newest N successful sets; never delete failed sets or .partial sets.'
    $lines += "N: $Retention"
    $lines += ''
    $lines += 'Before prune'
    $lines += "  successful sets: $($before.Success.Count)"
    $lines += "  failed sets:     $($before.Failed.Count) ($($before.Failed -join ', '))"
    $lines += "  partial sets:    $($before.Partial.Count) ($($before.Partial -join ', '))"
    $lines += ''
    $lines += 'Dry run'
    $lines += (($dryRunOutput -split "`r?`n") | ForEach-Object { "  $_" })
    $lines += ''
    $lines += 'Prune run'
    $lines += (($pruneOutput -split "`r?`n") | ForEach-Object { "  $_" })
    $lines += ''
    $lines += 'After prune'
    $lines += "  successful sets kept:    $($after.Success.Count)"
    $lines += "  successful sets removed: $($deleted.Count)"
    $lines += "  failed sets preserved:   $($after.Failed.Count) ($($after.Failed -join ', '))"
    $lines += "  partial sets preserved:  $($after.Partial.Count) ($($after.Partial -join ', '))"
    $lines += ''
    $lines += "Removed (oldest first): $($deleted -join ', ')"
    $lines += 'Kept (newest first):'
    foreach ($name in @($after.Success | Sort-Object -Descending)) { $lines += "  $name" }
    $lines += ''
    $lines += 'Result: PASS — exactly 30 successful sets kept, 5 removed, failed and partial sets untouched.'
    $lines += 'Covers: SC-009'

    $outputDir = Split-Path -Parent $Output
    if (-not (Test-Path -LiteralPath $outputDir)) {
        New-Item -ItemType Directory -Force -Path $outputDir | Out-Null
    }
    Set-Content -LiteralPath $Output -Value $lines -Encoding UTF8

    Write-Host ("Retention proof PASS: {0} kept, {1} removed, failed and partial preserved." -f $after.Success.Count, $deleted.Count)
    Write-Host "Evidence written to $Output"
    exit 0
}
catch {
    Write-Error "Retention proof FAILED: $($_.Exception.Message)"
    exit 1
}
finally {
    if ($createdRoot -and -not $Keep -and (Test-Path -LiteralPath $Root)) {
        Remove-Item -LiteralPath $Root -Recurse -Force -ErrorAction SilentlyContinue
    }
}
