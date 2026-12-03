[CmdletBinding()]
param(
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib.ps1')

$envValues = Read-DotEnv
$repo = Get-RepoRoot

$dockerExe = 'C:\Program Files\Docker\Docker\Docker Desktop.exe'
if (-not (Test-Path -LiteralPath $dockerExe)) {
    Write-Warning "Docker Desktop was not found at $dockerExe. Adjust the boot task after installing it."
}

Write-Host 'Registering the boot task (best effort: Docker Desktop starts at boot in headless mode).'
$bootAction = New-ScheduledTaskAction -Execute $dockerExe -Argument '--headless'
$bootTrigger = New-ScheduledTaskTrigger -AtStartup
$bootTrigger.Delay = 'PT30S'
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -RunLevel Highest -LogonType S4U
$bootSettings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -StartWhenAvailable -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'RecordsStack-Boot' -Action $bootAction -Trigger $bootTrigger `
    -Principal $principal -Settings $bootSettings -Force | Out-Null

Write-Host 'Removing the old daily backup task (replaced by the 15-minute check).'
Unregister-ScheduledTask -TaskName 'RecordsStack-Backup' -Confirm:$false -ErrorAction SilentlyContinue

Write-Host 'Registering the 15-minute backup policy check.'
$tickAction = New-ScheduledTaskAction -Execute 'pwsh' `
    -Argument "-NoProfile -NonInteractive -File `"$repo\scripts\backup-due.ps1`"" -WorkingDirectory $repo
$tickTrigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) `
    -RepetitionInterval (New-TimeSpan -Minutes 15) `
    -RepetitionDuration (New-TimeSpan -Days 3650)
$tickSettings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -StartWhenAvailable `
    -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName 'RecordsStack-Backup-Tick' -Action $tickAction -Trigger $tickTrigger `
    -Principal $principal -Settings $tickSettings -Force | Out-Null

Write-Host ''
Write-Host 'Registered tasks:'
& schtasks /query /tn 'RecordsStack-Boot' /fo LIST | Select-Object -First 6
& schtasks /query /tn 'RecordsStack-Backup-Tick' /fo LIST | Select-Object -First 8

Write-Host ''
Write-Host 'If the boot task does not fire (Docker Desktop is not a server runtime), use the fallback:'
Write-Host '  - enable automatic sign-in for this Windows account, and'
Write-Host '  - enable "Start Docker Desktop when you sign in" in Docker Desktop settings.'
exit 0
