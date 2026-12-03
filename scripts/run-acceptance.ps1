[CmdletBinding()]
param(
    [string]$BaseUrl = '',
    [string]$CaFile = '',
    [string]$AdminUsername = '',
    [string]$AdminPassword = '',
    [string]$AdminNewPassword = '',
    [int]$Cycles = 1,
    [switch]$ManualOnly,
    [switch]$AutomatedOnly
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')

$repo = Get-RepoRoot
$envValues = Read-DotEnv
$dataRoot = Resolve-HostPath $envValues['DATA_ROOT']
$evidence = Join-Path $repo 'docs/evidence'
New-Item -ItemType Directory -Force -Path $evidence | Out-Null

if ([string]::IsNullOrWhiteSpace($BaseUrl)) {
    $siteName = if ($envValues['SITE_ADDRESS']) { $envValues['SITE_ADDRESS'] } else { $envValues['SITE_IP'] }
    if ([string]::IsNullOrWhiteSpace($siteName)) {
        Write-Error 'SITE_ADDRESS is not set in .env and -BaseUrl was not supplied.' -ErrorAction Continue
        exit 2
    }
    $BaseUrl = "https://$siteName"
}

if ([string]::IsNullOrWhiteSpace($CaFile)) {
    $caCandidate = Join-Path $dataRoot 'caddy-root.crt'
    if (Test-Path -LiteralPath $caCandidate) {
        $CaFile = $caCandidate
    } else {
        Write-Warning "Root CA not found at $caCandidate. Run scripts/export-ca.ps1; without it every HTTPS request fails."
    }
} elseif (-not (Test-Path -LiteralPath $CaFile)) {
    Write-Error "CA file not found: $CaFile" -ErrorAction Continue
    exit 2
}

foreach ($key in @('POSTGRES_USER', 'POSTGRES_PASSWORD', 'BACKUP_DIR', 'BACKUP_RETENTION_DAYS', 'APP_VERSION', 'SITE_IP')) {
    if ($envValues.ContainsKey($key) -and -not [string]::IsNullOrWhiteSpace($envValues[$key])) {
        Set-Item -Path "Env:$key" -Value $envValues[$key]
    }
}

if ([string]::IsNullOrWhiteSpace($AdminUsername)) {
    $AdminUsername = if ($env:ACCEPTANCE_ADMIN_USERNAME) {
        $env:ACCEPTANCE_ADMIN_USERNAME
    } elseif ($envValues['INITIAL_ADMIN_USERNAME']) {
        $envValues['INITIAL_ADMIN_USERNAME']
    } else {
        'admin'
    }
}

if ([string]::IsNullOrWhiteSpace($AdminPassword)) {
    $AdminPassword = if ($env:ACCEPTANCE_ADMIN_PASSWORD) {
        $env:ACCEPTANCE_ADMIN_PASSWORD
    } elseif ($envValues['INITIAL_ADMIN_PASSWORD']) {
        $envValues['INITIAL_ADMIN_PASSWORD']
    } else {
        ''
    }
}

if ([string]::IsNullOrWhiteSpace($AdminNewPassword)) {
    $AdminNewPassword = if ($env:ACCEPTANCE_ADMIN_NEW_PASSWORD) {
        $env:ACCEPTANCE_ADMIN_NEW_PASSWORD
    } elseif ($AdminPassword) {
        "$AdminPassword-changed"
    } else {
        ''
    }
}

Write-Host 'Manual checklist:'
Write-Host '  - device trust on Android and iPhone'
Write-Host '  - three-page scan on Android and iPhone'
Write-Host '  - 30 MB exact accepted and +1 refused'
Write-Host '  - spreadsheet link opens without sign-in'
Write-Host '  - permission matrix per role'
Write-Host '  - offline session on the reference network'
Write-Host '  - backup status, off-site copy, restore drill'
Write-Host ''
Write-Host ("Acceptance URL: {0}" -f $BaseUrl.TrimEnd('/'))
Write-Host ("Root CA:        {0}" -f $(if ($CaFile) { $CaFile } else { 'system trust (TLS tests may fail)' }))
Write-Host ("Admin user:     {0}" -f $AdminUsername)
if ($PSBoundParameters.ContainsKey('AdminPassword')) {
    Write-Warning 'A password passed on the command line may remain in shell history; prefer ACCEPTANCE_ADMIN_PASSWORD.'
}

if ($ManualOnly) { exit 0 }

if ([string]::IsNullOrWhiteSpace($AdminPassword)) {
    Write-Error 'No acceptance administrator password. Pass -AdminPassword or set INITIAL_ADMIN_PASSWORD / ACCEPTANCE_ADMIN_PASSWORD.' -ErrorAction Continue
    exit 2
}

$env:ACCEPTANCE_ADMIN_USERNAME = $AdminUsername
$env:ACCEPTANCE_ADMIN_PASSWORD = $AdminPassword
$env:ACCEPTANCE_ADMIN_NEW_PASSWORD = $AdminNewPassword

$python = Join-Path $repo 'backend/.venv/Scripts/python.exe'
if (-not (Test-Path -LiteralPath $python)) { $python = Join-Path $repo 'backend/.venv/bin/python' }
if (-not (Test-Path -LiteralPath $python)) {
    $python = (Get-Command python -ErrorAction SilentlyContinue).Source
}
if (-not $python) {
    Write-Error 'Python with pytest is required on the host, or run the acceptance suite from a prepared venv.' -ErrorAction Continue
    exit 2
}

$env:ACCEPTANCE_STACK = '1'
$env:ACCEPTANCE_BASE_URL = $BaseUrl.TrimEnd('/')
$env:ACCEPTANCE_CA_FILE = $CaFile
$env:ACCEPTANCE_CYCLES = "$Cycles"
$env:SITE_ADDRESS = $envValues['SITE_ADDRESS']
$env:DATA_ROOT = $dataRoot

Push-Location $repo
try {
    $summaryPath = Join-Path $evidence 'automated-summary.txt'
    "Automated acceptance run $(Get-Date -Format o) against $($env:ACCEPTANCE_BASE_URL)" |
        Set-Content -LiteralPath $summaryPath -Encoding UTF8
    & $python -m pytest tests/acceptance -q 2>&1 | Tee-Object -FilePath $summaryPath -Append
    $code = $LASTEXITCODE
    if ($code -ne 0) {
        Write-Error "Acceptance suite failed with exit code $code. See $summaryPath" -ErrorAction Continue
        exit 1
    }
    Write-Host "Acceptance suite passed. Summary: $summaryPath"
    & (Join-Path $PSScriptRoot 'update-evidence.ps1')
    if ($LASTEXITCODE -ne 0) {
        Write-Error 'Acceptance passed but the evidence sheet was not updated. Run scripts/update-evidence.ps1 manually.' -ErrorAction Continue
        exit 1
    }
    if (-not $AutomatedOnly) {
        Write-Host 'Now fill the manual rows and evidence pointers in docs/ACCEPTANCE-EVIDENCE.md.'
    }
    exit 0
}
finally {
    Pop-Location
}
