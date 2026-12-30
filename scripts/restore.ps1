[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Set,
    [switch]$Force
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
$manifestPath = Join-Path $setPath 'manifest.json'

if (-not (Test-Path -LiteralPath $manifestPath)) {
    Write-Error "No backup set named '$Set' with a manifest at $manifestPath"
    exit 2
}

$manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
if ($manifest.status -ne 'success') {
    Write-Error "Backup set '$Set' has status '$($manifest.status)' and cannot be restored."
    exit 2
}

$backupRevision = $manifest.db_revision
if ([string]::IsNullOrWhiteSpace($backupRevision)) {
    Write-Error "Backup '$Set' has no recorded database revision and cannot be confirmed compatible. Take a new backup with this version before restoring."
    exit 2
}

Push-Location $repo
try {
    $historyRaw = (& docker compose run --rm --no-deps --entrypoint alembic backend history 2>$null | Out-String)
} catch {
    Pop-Location
    Write-Error 'Could not read the current database revision history.'
    exit 2
}
Pop-Location

$historyRevisions = @()
foreach ($line in ($historyRaw -split "`r?`n")) {
    $trimmed = $line.Trim()
    if ($trimmed -match '^(?:<base>|[0-9a-zA-Z_]+)\s*->\s*([0-9a-zA-Z_]+)') {
        $historyRevisions += $Matches[1]
    } elseif ($trimmed -match '^([0-9a-zA-Z_]+)') {
        $historyRevisions += $Matches[1]
    }
}
if ($historyRevisions -notcontains $backupRevision) {
    Write-Error "Backup '$Set' was created by a newer or unknown database version ($backupRevision). Restore refused."
    exit 2
}

if (-not $Force) {
    $answer = Read-Host "Restore '$Set' over the current data? This replaces the database and attachment files. Type 'yes' to continue"
    if ($answer -ne 'yes') {
        Write-Host 'Restore cancelled.'
        exit 1
    }
}

Push-Location $repo
try {
    Write-Host 'Pausing application services...'
    & docker compose stop caddy frontend backend
    if ($LASTEXITCODE -ne 0) { throw 'could not stop application services' }

    Write-Host 'Restoring database...'
    & docker compose cp (Join-Path $setPath 'database.dump') 'db:/tmp/restore.dump'
    if ($LASTEXITCODE -ne 0) { throw 'could not copy the dump into the database container' }
    & docker compose exec -T db pg_restore --clean --if-exists -U $dbUser -d $dbName /tmp/restore.dump
    if ($LASTEXITCODE -ne 0) { throw 'pg_restore failed' }
    & docker compose exec -T db rm -f /tmp/restore.dump | Out-Null

    foreach ($area in @('attachments', 'legacy-import')) {
        $target = Join-Path $dataRoot $area
        $source = Join-Path $setPath $area
        if (Test-Path -LiteralPath $target) {
            Get-ChildItem -LiteralPath $target -Force | Remove-Item -Recurse -Force
        } else {
            New-Item -ItemType Directory -Force -Path $target | Out-Null
        }
        if (Test-Path -LiteralPath $source) {
            foreach ($child in (Get-ChildItem -LiteralPath $source -Force)) {
                Copy-Item -LiteralPath $child.FullName -Destination $target -Recurse -Force
            }
        }
    }

    Write-Host 'Restarting the platform...'
    & (Join-Path $PSScriptRoot 'start.ps1')
    if ($LASTEXITCODE -ne 0) { throw 'the platform did not become healthy after restore' }

    Write-Host "Restore of '$Set' completed."
    exit 0
}
catch {
    Write-ScriptLog -Name 'restore' -Message $_.Exception.Message
    Write-Error "Restore failed: $($_.Exception.Message)"
    exit 1
}
finally {
    Pop-Location
}
