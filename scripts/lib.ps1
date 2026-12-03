Set-StrictMode -Version Latest

function Get-RepoRoot {
    return (Split-Path -Parent $PSScriptRoot)
}

function Read-DotEnv {
    param([string]$Path = (Join-Path (Get-RepoRoot) '.env'))
    if (-not (Test-Path -LiteralPath $Path)) {
        throw "Missing .env file at $Path. Copy .env.example to .env and edit it."
    }
    $values = @{}
    foreach ($line in Get-Content -LiteralPath $Path) {
        if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
            $values[$matches[1]] = $matches[2].Trim().Trim('"')
        }
    }
    return $values
}

function Resolve-HostPath {
    param([string]$Path)
    if ([System.IO.Path]::IsPathRooted($Path)) { return $Path }
    return (Join-Path (Get-RepoRoot) $Path)
}

function Write-ScriptLog {
    param([string]$Name, [string]$Message)
    $dir = Join-Path (Get-RepoRoot) 'scripts/logs'
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    Add-Content -LiteralPath (Join-Path $dir "$Name-$stamp.log") -Value $Message
}

function Get-ServiceHealth {
    param([string]$Service)
    $id = (& docker compose ps -q $Service 2>$null)
    if ([string]::IsNullOrWhiteSpace($id)) { return 'missing' }
    $state = (& docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' $id 2>$null)
    if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($state)) { return 'missing' }
    return $state.Trim()
}

function Wait-ForHealthy {
    param([string[]]$Services = @('db', 'backend', 'frontend', 'caddy'), [int]$TimeoutSeconds = 180)
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        $all = $true
        foreach ($service in $Services) {
            $health = Get-ServiceHealth -Service $service
            if ($health -ne 'healthy') { $all = $false; break }
        }
        if ($all) { return $true }
        Start-Sleep -Seconds 5
    }
    return $false
}
