# Pipeline launcher: sweeps bounty inbox, then opens the income dashboard.
# Run this instead of going to the dashboard directly.
#
# Usage: powershell -File scripts\run-pipeline.ps1

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host ">> Sweeping bounty inbox..." -ForegroundColor Cyan
C:\Python314\python.exe scripts\sweep-bounty-inbox.py
Write-Host ""

$url = if (Test-Path ".env.local") {
    $line = Select-String -Path ".env.local" -Pattern "^NEXTAUTH_URL=" | Select-Object -First 1
    if ($line) { ($line.Line -split "=", 2)[1].Trim() + "/income" }
    else { "http://localhost:3000/income" }
} else { "http://localhost:3000/income" }

Write-Host ">> Opening pipeline dashboard: $url" -ForegroundColor Cyan
Start-Process $url
