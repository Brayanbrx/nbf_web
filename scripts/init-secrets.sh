#!/usr/bin/env bash
# Crea los secretos de DESARROLLO que falten en ./secrets. Nunca sobrescribe uno existente.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p secrets
for name in db_superuser_password db_migrator_password db_app_password; do
  file="secrets/$name"
  if [ -s "$file" ]; then
    echo "  = $file ya existe (se conserva)"
  else
    # Sin pipefail en esta línea: `head` cierra la tubería a propósito (SIGPIPE en `tr`).
    value="$(set +o pipefail; LC_ALL=C tr -dc 'A-Za-z0-9' < /dev/urandom | head -c 40)"
    [ "${#value}" -eq 40 ] || { echo "No se pudo generar $name" >&2; exit 1; }
    printf '%s' "$value" > "$file"
    chmod 600 "$file" 2>/dev/null || true
    echo "  + $file creado"
  fi
done
