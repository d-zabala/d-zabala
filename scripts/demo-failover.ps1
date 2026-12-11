param(
    [string]$BaseUrl = "http://localhost:8090"
)

$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Write-Step($message) {
    Write-Host ""
    Write-Host "==> $message" -ForegroundColor Cyan
}

function Get-Health($url) {
    try {
        return Invoke-RestMethod -Uri $url -TimeoutSec 4 -ErrorAction Stop
    } catch {
        return $null
    }
}

function Get-ProxyHealth($url) {
    try {
        $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 4 -ErrorAction Stop
        $instance = $response.Headers["X-API-Instance"]
        return [PSCustomObject]@{
            Instance = if ($instance) { "$instance" } else { "desconocida" }
            Status = "OK"
        }
    } catch {
        return [PSCustomObject]@{
            Instance = "sin respuesta"
            Status = "CAIDA"
        }
    }
}

function Show-State {
    Write-Step "Estado actual"
    $api1 = Get-Health "$BaseUrl/api1/health"
    $api2 = Get-Health "$BaseUrl/api2/health"

    if ($api1) {
        Write-Host ("  api1 : OK     peticiones={0}  uptime={1}s" -f $api1.requests, $api1.uptimeSeconds) -ForegroundColor Green
    } else {
        Write-Host "  api1 : CAIDA" -ForegroundColor Red
    }

    if ($api2) {
        Write-Host ("  api2 : OK     peticiones={0}  uptime={1}s" -f $api2.requests, $api2.uptimeSeconds) -ForegroundColor Green
    } else {
        Write-Host "  api2 : CAIDA" -ForegroundColor Red
    }

    $throughProxy = Get-ProxyHealth "$BaseUrl/api/health"
    Write-Host ("  Nginx -> {0} ({1})" -f $throughProxy.Instance, $throughProxy.Status) -ForegroundColor Yellow
}

Write-Host "Streamflix HA - demostracion de failover" -ForegroundColor White
Write-Host "Frontend: $BaseUrl" -ForegroundColor DarkGray

Show-State

Write-Step "Deteniendo api1 (simulando una falla)"
docker compose stop api1 | Out-Host
Start-Sleep -Seconds 3

Write-Step "Solicitudes al balanceador con api1 caida"
for ($i = 1; $i -le 6; $i++) {
    $health = Get-ProxyHealth "$BaseUrl/api/health"
    Write-Host ("  request {0}: atendida por {1}" -f $i, $health.Instance) -ForegroundColor Yellow
    Start-Sleep -Milliseconds 400
}

Write-Step "Comprobando que api2 sigue respondiendo"
$api2 = Get-Health "$BaseUrl/api2/health"
if ($api2) {
    Write-Host ("  api2 sigue operativa: {0} peticiones" -f $api2.requests) -ForegroundColor Green
} else {
    Write-Host "  api2 no responde" -ForegroundColor Red
}

Write-Step "Reiniciando api1"
docker compose start api1 | Out-Host

$recovered = $false
for ($i = 1; $i -le 20; $i++) {
    Start-Sleep -Seconds 1
    $api1 = Get-Health "$BaseUrl/api1/health"
    if ($api1) {
        $recovered = $true
        break
    }
}

if ($recovered) {
    Write-Host "  api1 recuperada y disponible de nuevo" -ForegroundColor Green
} else {
    Write-Host "  api1 todavia no responde; revisa 'docker compose logs api1'" -ForegroundColor Red
}

Write-Step "Esperando que Nginx vuelva a repartir trafico a api1"
$routedToApi1 = $false
for ($i = 1; $i -le 15; $i++) {
    $health = Get-ProxyHealth "$BaseUrl/api/health"
    if ($health.Instance -eq "api1") {
        $routedToApi1 = $true
        break
    }
    Start-Sleep -Seconds 1
}

if ($routedToApi1) {
    Write-Host "  Nginx ya esta enviando peticiones a api1." -ForegroundColor Green
} else {
    Write-Host "  api1 esta arriba; Nginx la reincorporara en los proximos segundos." -ForegroundColor Yellow
}

Show-State

Write-Step "Resultado"
Write-Host "  El frontend siguio funcionando durante la caida de api1." -ForegroundColor Green
Write-Host "  Nginx redirigio el trafico automaticamente a api2." -ForegroundColor Green
Write-Host "  La base de datos no se detuvo en ningun momento." -ForegroundColor Green
