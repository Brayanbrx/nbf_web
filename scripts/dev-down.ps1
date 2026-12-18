# Detiene el entorno de desarrollo. CONSERVA los volúmenes (base de datos, medios, cachés).
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
docker compose -p saludplena-dev -f compose.yaml -f compose.dev.yaml --profile tools down --remove-orphans
