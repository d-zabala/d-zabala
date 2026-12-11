param(
    [int]$Cycles = 4,
    [int]$IntervalSeconds = 15,
    [string]$BaseUrl = "http://localhost:8090"
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Get-Health($url) {
    try {
        return Invoke-RestMethod -Uri $url -TimeoutSec 4 -ErrorAction Stop
    } catch {
        return $null
    }
}

Write-Host "Streamflix HA - modo chaos" -ForegroundColor White
Write-Host "Se alternaran fallas entre api1 y api2. Ctrl+C para detener." -ForegroundColor DarkGray

try {
    docker compose start api1 api2 | Out-Host
    Start-Sleep -Seconds 3

    for ($cycle = 1; $cycle -le $Cycles; $cycle++) {
        $target = if ($cycle % 2 -eq 1) { "api1" } else { "api2" }
        $other = if ($target -eq "api1") { "api2" } else { "api1" }

        Write-Host ""
        Write-Host ("Ciclo {0}/{1}: deteniendo {2}" -f $cycle, $Cycles, $target) -ForegroundColor Yellow
        docker compose stop $target | Out-Host
        Start-Sleep -Seconds 2

        $health = Get-Health "$BaseUrl/api/health"
        if ($health) {
            Write-Host ("  El frontend responde mediante {0}" -f $health.instance) -ForegroundColor Green
        } else {
            Write-Host "  El frontend no responde" -ForegroundColor Red
        }

        $otherHealth = Get-Health "$BaseUrl/$other/health"
        if ($otherHealth) {
            Write-Host ("  {0} sigue operativa ({1} peticiones)" -f $other, $otherHealth.requests) -ForegroundColor Green
        } else {
            Write-Host ("  {0} no responde" -f $other) -ForegroundColor Red
        }

        Start-Sleep -Seconds $IntervalSeconds
        Write-Host ("Reactivando {0}" -f $target) -ForegroundColor Cyan
        docker compose start $target | Out-Host
        Start-Sleep -Seconds 5
    }
} finally {
    Write-Host ""
    Write-Host "Restaurando ambas instancias..." -ForegroundColor Cyan
    docker compose start api1 api2 | Out-Host
}
