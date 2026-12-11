param(
    [string]$XamppPath = "C:\xampp",
    [string]$Database = "streamflix",
    [string]$OutFile = ""
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
if (-not $OutFile) {
    $OutFile = Join-Path $root "db\init\01-streamflix.sql"
}

$dump = Join-Path $XamppPath "mysql\bin\mysqldump.exe"
if (-not (Test-Path $dump)) {
    throw "No se encontro mysqldump en $dump"
}

Write-Host "Exportando la base $Database desde XAMPP..." -ForegroundColor Cyan
& $dump -u root --single-transaction --skip-lock-tables --routines --triggers --databases $Database --result-file=$OutFile

if ($LASTEXITCODE -ne 0) {
    throw "mysqldump fallo con codigo $LASTEXITCODE"
}

Write-Host "Dump generado en $OutFile" -ForegroundColor Green
