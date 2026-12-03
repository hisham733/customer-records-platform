[CmdletBinding()]
param(
    [string]$Destination = '',
    [string]$Set = '',
    [string]$BackupRoot = '',
    [switch]$Replace
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')

function Get-TreeStats {
    param([string]$Path)
    if (-not (Test-Path -LiteralPath $Path)) {
        return @{ file_count = 0; size_bytes = [int64]0 }
    }
    $files = Get-ChildItem -LiteralPath $Path -Recurse -File -ErrorAction SilentlyContinue
    $sum = ($files | Measure-Object -Property Length -Sum).Sum
    if ($null -eq $sum) { $sum = 0 }
    return @{ file_count = @($files).Count; size_bytes = [int64]$sum }
}

if ([string]::IsNullOrWhiteSpace($BackupRoot)) {
    $envValues = Read-DotEnv
    $BackupRoot = Resolve-HostPath $envValues['BACKUP_DIR']
}
if ([string]::IsNullOrWhiteSpace($Destination)) {
    Write-Error 'Destination is required (a removable drive or folder).'
    exit 2
}
if (-not (Test-Path -LiteralPath $Destination)) {
    Write-Error "Destination does not exist: $Destination"
    exit 2
}

if ([string]::IsNullOrWhiteSpace($Set)) {
    $sets = Get-ChildItem -LiteralPath $BackupRoot -Directory |
        Where-Object { $_.Name -match '^\d{4}-\d{2}-\d{2}_\d{6}$' } |
        Sort-Object Name -Descending
    foreach ($candidate in $sets) {
        $manifestPath = Join-Path $candidate.FullName 'manifest.json'
        if (Test-Path -LiteralPath $manifestPath) {
            $status = (Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json).status
            if ($status -eq 'success') { $Set = $candidate.Name; break }
        }
    }
}
if ([string]::IsNullOrWhiteSpace($Set)) {
    Write-Error 'No successful backup set found to copy.'
    exit 1
}

$setPath = Join-Path $BackupRoot $Set
$manifest = Get-Content -LiteralPath (Join-Path $setPath 'manifest.json') -Raw | ConvertFrom-Json
$stats = Get-TreeStats -Path $setPath
$target = Join-Path $Destination $Set

if (Test-Path -LiteralPath $target) {
    if (-not $Replace) {
        Write-Error "Destination already has set $Set; use -Replace to overwrite."
        exit 2
    }
    Remove-Item -LiteralPath $target -Recurse -Force
}

$destinationDrive = (Get-Item -LiteralPath $Destination).PSDrive
if ($destinationDrive -and $destinationDrive.Free -lt ($stats.size_bytes * 1.1)) {
    Write-Error "Not enough free space on $($destinationDrive.Name)."
    exit 2
}

if (Get-Command robocopy -ErrorAction SilentlyContinue) {
    & robocopy $setPath $target /E /R:1 /W:1 /NP | Out-Null
    if ($LASTEXITCODE -ge 8) {
        Write-Error "robocopy failed with exit code $LASTEXITCODE"
        exit 1
    }
} else {
    Copy-Item -LiteralPath $setPath -Destination $target -Recurse -Force
}

$copied = Get-TreeStats -Path $target
$ok = ($copied.file_count -eq $stats.file_count -and $copied.size_bytes -eq $stats.size_bytes)
$dumpHash = (Get-FileHash -LiteralPath (Join-Path $target 'database.dump') -Algorithm SHA256).Hash
$manifestHash = (Get-FileHash -LiteralPath (Join-Path $target 'manifest.json') -Algorithm SHA256).Hash
$record = [ordered]@{
    schema_version   = 1
    copied_at        = (Get-Date).ToUniversalTime().ToString('o')
    set_name         = $Set
    destination      = $Destination
    files_copied     = $copied.file_count
    bytes_copied     = $copied.size_bytes
    dump_sha256      = $dumpHash
    manifest_sha256  = $manifestHash
    status           = if ($ok) { 'ok' } else { 'failed' }
    error            = if ($ok) { $null } else { 'copy count or size does not match the source set' }
}
$record | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $Destination 'offsite-copy.json') -Encoding UTF8
$record | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $Destination "offsite-copy-$Set.json") -Encoding UTF8

if ($ok) {
    Write-Host "Off-site copy ok: $target"
    exit 0
}
Write-Error 'Off-site copy verification failed.'
exit 1
