[CmdletBinding()]
param(
    [switch]$Install
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')

$envValues = Read-DotEnv
$dataRoot = Resolve-HostPath $envValues['DATA_ROOT']
$destination = Join-Path $dataRoot 'caddy-root.crt'

Push-Location (Get-RepoRoot)
try {
    & docker compose cp 'caddy:/data/caddy/pki/authorities/local/root.crt' $destination
    if ($LASTEXITCODE -ne 0) {
        Write-Error 'Could not copy the root certificate. Is the caddy service running?'
        exit 1
    }

    Write-Host "Root certificate written to $destination"
    Write-Host ''
    & certutil -hashfile $destination SHA256
    Write-Host ''
    Write-Host 'Install it on each device as described in docs/DEVICE-TRUST.md.'
    Write-Host 'Record the fingerprint above in docs/RUNBOOK.md section 12.'

    if ($Install) {
        & certutil -addstore -f 'ROOT' $destination
        if ($LASTEXITCODE -ne 0) {
            Write-Error 'certutil failed. Run this script from an elevated PowerShell prompt.'
            exit 1
        }
        Write-Host 'Installed into the local machine Trusted Root store.'
    }

    exit 0
}
finally {
    Pop-Location
}
