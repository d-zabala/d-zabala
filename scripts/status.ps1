param(
    [string]$BaseUrl = "http://localhost:8090"
)

$ErrorActionPreference = "Stop"

function Get-Health($url) {
    try {
        $response = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 4 -ErrorAction Stop
        $body = $response.Content | ConvertFrom-Json
        $instance = $response.Headers["X-API-Instance"]
        if (-not $instance) {
            $instance = $body.instance
        }
        return [PSCustomObject]@{
            Ok = $true
            Instance = "$instance"
            Database = $body.database
            Requests = $body.requests
            Uptime = $body.uptimeSeconds
        }
    } catch {
        return [PSCustomObject]@{
            Ok = $false
            Instance = "sin respuesta"
            Database = "-"
            Requests = "-"
            Uptime = "-"
        }
    }
}

$checks = @(
    @{ Name = "Nginx / API"; Url = "$BaseUrl/api/health" },
    @{ Name = "API 1"; Url = "$BaseUrl/api1/health" },
    @{ Name = "API 2"; Url = "$BaseUrl/api2/health" }
)

Write-Host "Streamflix HA - estado" -ForegroundColor White
foreach ($check in $checks) {
    $result = Get-Health $check.Url
    $color = if ($result.Ok) { "Green" } else { "Red" }
    Write-Host ("{0,-14} {1,-14} instancia={2,-8} bd={3,-5} peticiones={4}" -f $check.Name, $(if ($result.Ok) { "OK" } else { "CAIDA" }), $result.Instance, $result.Database, $result.Requests) -ForegroundColor $color
}
