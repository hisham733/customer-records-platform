[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'fixtures.ps1')

$root = Join-Path ([System.IO.Path]::GetTempPath()) ("records-prune-" + [guid]::NewGuid().ToString('N'))
try {
    New-TestBackupRoot -Root $root | Out-Null
    $prune = Join-Path (Split-Path -Parent $PSScriptRoot) 'prune-backups.ps1'
    & pwsh -NoProfile -File $prune -Root $root -RetentionSets 30 | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "prune-backups.ps1 failed with $LASTEXITCODE" }

    $sets = Get-ChildItem -LiteralPath $root -Directory | Where-Object { $_.Name -match '^\d{4}-\d{2}-\d{2}_\d{6}$' }
    $success = @()
    $failed = @()
    foreach ($set in $sets) {
        $manifestPath = Join-Path $set.FullName 'manifest.json'
        if (-not (Test-Path -LiteralPath $manifestPath)) { continue }
        if ((Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json).status -eq 'success') {
            $success += $set
        } else {
            $failed += $set
        }
    }
    if (@($success).Count -ne 30) { throw "expected 30 success sets, found $(@($success).Count)" }
    if (@($failed).Count -ne 1) { throw "expected the failed set to remain, found $(@($failed).Count)" }
    if (-not (Test-Path -LiteralPath (Join-Path $root '2026-11-21_030000.partial'))) {
        throw 'partial set was removed'
    }
    $aliasRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("records-prune-alias-" + [guid]::NewGuid().ToString('N'))
    try {
        New-TestBackupRoot -Root $aliasRoot | Out-Null
        & pwsh -NoProfile -File $prune -Root $aliasRoot -RetentionDays 30 | Out-Null
        if ($LASTEXITCODE -ne 0) { throw 'RetentionDays alias failed' }
        $aliasSuccess = @(Get-ChildItem -LiteralPath $aliasRoot -Directory |
            Where-Object { $_.Name -match '^\d{4}-\d{2}-\d{2}_\d{6}$' } |
            Where-Object { (Get-Content -LiteralPath (Join-Path $_.FullName 'manifest.json') -Raw | ConvertFrom-Json).status -eq 'success' })
        if ($aliasSuccess.Count -ne 30) { throw "alias expected 30 success sets, found $($aliasSuccess.Count)" }
    } finally {
        Remove-Item -LiteralPath $aliasRoot -Recurse -Force -ErrorAction SilentlyContinue
    }

    Write-Host 'prune retention test passed'
    exit 0
}
finally {
    Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue
}
