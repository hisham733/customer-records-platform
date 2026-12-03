[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')

Push-Location (Get-RepoRoot)
try {
    & docker compose down
    if ($LASTEXITCODE -ne 0) {
        Write-Error 'docker compose down failed.'
        exit 1
    }
    Write-Host 'Stopped. All data volumes and bind mounts were kept.'
    exit 0
}
finally {
    Pop-Location
}
