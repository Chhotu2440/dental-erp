# One-Click Launcher for Mediverse Storefront + Enterprise ERP (http://localhost:4000)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path

if (-not (Get-Process mysqld -ErrorAction SilentlyContinue)) {
    Write-Host "Starting XAMPP MySQL..." -ForegroundColor Cyan
    Start-Process -FilePath "C:\xampp\mysql\bin\mysqld.exe" -WindowStyle Hidden
    Start-Sleep -Seconds 3
}

if (-not (Test-Path "$Root\client\dist\index.html")) {
    Write-Host "Building React client..." -ForegroundColor Cyan
    Push-Location "$Root\client"
    npm run build
    Pop-Location
}

Write-Host "Launching Mediverse at http://localhost:4000 (Admin: http://localhost:4000/admin/login)" -ForegroundColor Green
Push-Location "$Root\server"
node src/index.js
Pop-Location
