#!/usr/bin/env bash
# Detiene el entorno de desarrollo. CONSERVA los volúmenes (base de datos, medios, cachés).
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose -p saludplena-dev -f compose.yaml -f compose.dev.yaml --profile tools down --remove-orphans
