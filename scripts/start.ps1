[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')

$repo = Get-RepoRoot
Push-Location $repo
try {
    $envValues = Read-DotEnv
    $dataRoot = Resolve-HostPath $envValues['DATA_ROOT']

    foreach ($area in @('attachments', 'legacy-import')) {
        $path = Join-Path $dataRoot $area
        if (-not (Test-Path -LiteralPath $path)) {
            Write-Error "Required storage area '$area' is missing at $path. Create it as described in docs/RUNBOOK.md section 3, then retry. Refusing to start with empty storage."
            exit 1
        }
    }

    $backupPath = Join-Path $dataRoot 'backups'
    if (-not (Test-Path -LiteralPath $backupPath)) {
        New-Item -ItemType Directory -Force -Path $backupPath | Out-Null
    }

    Write-Host 'Starting the platform...'
    & docker compose up -d --build
    if ($LASTEXITCODE -ne 0) {
        Write-ScriptLog -Name 'start' -Message 'docker compose up failed'
        Write-Error 'docker compose up failed. See output above.'
        exit 1
    }

    if (-not (Wait-ForHealthy)) {
        Write-Host ''
        Write-Host 'One or more parts did not become healthy.'
        & docker compose ps
        Write-Host ''
        Write-Host 'Recent preflight output:'
        & docker compose logs --tail=30 preflight
        Write-Host 'Recent backend output:'
        & docker compose logs --tail=30 backend
        Write-ScriptLog -Name 'start' -Message 'health wait timed out'
        exit 1
    }

    $site = $envValues['SITE_ADDRESS']
    Write-Host ''
    Write-Host "System is running: https://$site/"
    exit 0
}
finally {
    Pop-Location
}
