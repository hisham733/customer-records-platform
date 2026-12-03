[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('critical', 'high', 'medium', 'low')][string]$Severity,
    [Parameter(Mandatory = $true)][string]$Flow,
    [Parameter(Mandatory = $true)][string]$Impact,
    [Parameter(Mandatory = $true)][string]$Owner,
    [string]$Workaround = 'none',
    [ValidateSet('open', 'resolved', 'accepted')][string]$Status = 'open',
    [string]$Evidence = ''
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')

if ($Status -eq 'accepted' -and ([string]::IsNullOrWhiteSpace($Workaround) -or $Workaround -eq 'none')) {
    Write-Error 'An accepted defect requires a workaround.'
    exit 2
}

$path = Join-Path (Get-RepoRoot) 'docs/KNOWN-ISSUES.md'
if (-not (Test-Path -LiteralPath $path)) {
    Write-Error "Defect register not found: $path"
    exit 2
}

$content = Get-Content -LiteralPath $path -Raw
$ids = @([regex]::Matches($content, 'D-(\d{3})') | ForEach-Object { [int]$_.Groups[1].Value })
$next = if ($ids.Count -gt 0) { ($ids | Measure-Object -Maximum).Maximum + 1 } else { 1 }
$id = 'D-{0:000}' -f $next

function Escape-Md([string]$value) {
    if ([string]::IsNullOrWhiteSpace($value)) { return '' }
    return $value.Replace('|', '\|').Replace("`r", ' ').Replace("`n", ' ')
}

$row = "| $id | $Severity | $(Escape-Md $Flow) | $(Escape-Md $Impact) | $(Escape-Md $Owner) | $(Escape-Md $Workaround) | $Status | $(Escape-Md $Evidence) |"
$content = $content.Replace('<!-- DEFECTS:END -->', "$row`n<!-- DEFECTS:END -->")
Set-Content -LiteralPath $path -Value $content -Encoding UTF8

Write-Host "Recorded $id ($Severity, $Status)."
exit 0
