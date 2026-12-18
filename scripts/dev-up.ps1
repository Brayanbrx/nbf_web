# Levanta el entorno de DESARROLLO completo con un solo comando (PowerShell). Requiere solo Git y Docker.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$compose = @('compose', '-p', 'saludplena-dev', '-f', 'compose.yaml', '-f', 'compose.dev.yaml')

Write-Host '1/3 Secretos locales'
& "$PSScriptRoot\init-secrets.ps1"
Write-Host '2/3 Validando Compose'
docker @compose config --quiet
if ($LASTEXITCODE -ne 0) { throw 'compose config falló' }
Write-Host '3/3 Construyendo y levantando (la primera vez tarda varios minutos)'
docker @compose up -d --build --wait
if ($LASTEXITCODE -ne 0) { throw 'compose up falló' }

$port = if ($env:GATEWAY_HTTPS_PORT) { $env:GATEWAY_HTTPS_PORT } else { '8443' }
Write-Host ""
Write-Host "Listo:"
Write-Host "  Tienda       https://localhost:$port/"
Write-Host "  Panel        https://localhost:$port/admin/"
Write-Host "  API          https://localhost:$port/api/v1/public/system/health"
Write-Host "  Swagger UI   https://localhost:$port/api/swagger-ui.html"
Write-Host "  Correos      https://localhost:$port/mailpit/"
Write-Host "Parar: .\scripts\dev-down.ps1"
