[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$tests = Get-ChildItem -LiteralPath $PSScriptRoot -Filter 'test-*.ps1' | Sort-Object Name
if (@($tests).Count -eq 0) {
    Write-Host 'No script tests found.'
    exit 0
}

$failed = 0
foreach ($test in $tests) {
    Write-Host ("=== {0} ===" -f $test.Name)
    & pwsh -NoProfile -File $test.FullName
    if ($LASTEXITCODE -ne 0) {
        Write-Host ("FAILED: {0}" -f $test.Name)
        $failed += 1
    } else {
        Write-Host ("PASSED: {0}" -f $test.Name)
    }
}

Write-Host ("Script tests: {0} passed, {1} failed" -f (@($tests).Count - $failed), $failed)
if ($failed -gt 0) { exit 1 }
exit 0
