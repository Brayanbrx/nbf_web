#!/usr/bin/env bash
# Levanta el entorno de DESARROLLO completo con un solo comando. Requiere solo Git y Docker.
set -euo pipefail
cd "$(dirname "$0")/.."
compose=(docker compose -p saludplena-dev -f compose.yaml -f compose.dev.yaml)

echo "1/3 Secretos locales"
bash scripts/init-secrets.sh
echo "2/3 Validando Compose"
"${compose[@]}" config --quiet
echo "3/3 Construyendo y levantando (la primera vez tarda varios minutos)"
"${compose[@]}" up -d --build --wait

port="${GATEWAY_HTTPS_PORT:-8443}"
cat <<MSG

Listo:
  Tienda       https://localhost:${port}/
  Panel        https://localhost:${port}/admin/
  API          https://localhost:${port}/api/v1/public/system/health
  Swagger UI   https://localhost:${port}/api/swagger-ui.html
  Correos      https://localhost:${port}/mailpit/
Logs:  docker compose -p saludplena-dev -f compose.yaml -f compose.dev.yaml logs -f backend
Parar: bash scripts/dev-down.sh
MSG
