[CmdletBinding()]
param(
    [string]$SummaryPath = '',
    [string]$EvidencePath = ''
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')

$repo = Get-RepoRoot
if ([string]::IsNullOrWhiteSpace($SummaryPath)) {
    $SummaryPath = Join-Path $repo 'docs/evidence/automated-summary.txt'
}
if ([string]::IsNullOrWhiteSpace($EvidencePath)) {
    $EvidencePath = Join-Path $repo 'docs/ACCEPTANCE-EVIDENCE.md'
}
if (-not (Test-Path -LiteralPath $SummaryPath)) {
    Write-Error "Automated summary not found: $SummaryPath"
    exit 2
}

$version = $env:APP_VERSION
if ([string]::IsNullOrWhiteSpace($version)) {
    $envPath = Join-Path $repo '.env'
    if (Test-Path -LiteralPath $envPath) {
        $version = (Read-DotEnv -Path $envPath)['APP_VERSION']
    }
}
if ([string]::IsNullOrWhiteSpace($version)) { $version = 'unknown' }
$summary = Get-Content -LiteralPath $SummaryPath -Raw
$block = @"
``````text
Run: $(Get-Date -Format 'yyyy-MM-dd HH:mm')
Version: $version
$($summary.Trim())
``````
"@

$content = Get-Content -LiteralPath $EvidencePath -Raw
$pattern = '(?s)<!-- AUTOMATED-RESULTS:START -->.*?<!-- AUTOMATED-RESULTS:END -->'
$replacement = "<!-- AUTOMATED-RESULTS:START -->`n$block`n<!-- AUTOMATED-RESULTS:END -->"
$updated = [System.Text.RegularExpressions.Regex]::Replace($content, $pattern, $replacement)
Set-Content -LiteralPath $EvidencePath -Value $updated -Encoding UTF8
Write-Host "Automated results inserted into $EvidencePath"
exit 0
