#!/usr/bin/env bash
# Crea los secretos que falten en ./secrets (o en SECRETS_DIR). Nunca sobrescribe uno existente.
set -euo pipefail
cd "$(dirname "$0")/.."
folder="${SECRETS_DIR:-secrets}"
mkdir -p "$folder"
# En Linux, Compose monta cada secreto con los permisos del host y los contenedores lo leen sin ser root
# (postgres uid 999, app uid 10001). Por eso el archivo es legible y lo que se cierra es la carpeta.
chmod 700 "$folder" 2>/dev/null || true
for name in db_superuser_password db_migrator_password db_app_password app_encryption_key \
  bootstrap_admin_password; do
  file="$folder/$name"
  if [ -s "$file" ]; then
    echo "  = $file ya existe (se conserva)"
  else
    # Sin pipefail en esta línea: `head` cierra la tubería a propósito (SIGPIPE en `tr`).
    value="$(set +o pipefail; LC_ALL=C tr -dc 'A-Za-z0-9' < /dev/urandom | head -c 40)"
    [ "${#value}" -eq 40 ] || { echo "No se pudo generar $name" >&2; exit 1; }
    printf '%s' "$value" > "$file"
    echo "  + $file creado"
  fi
  chmod 644 "$file" 2>/dev/null || true
done
# La da el proveedor de correo: se crea vacía para que Compose arranque, y se rellena en el servidor.
[ -e "$folder/mail_password" ] || : > "$folder/mail_password"
chmod 644 "$folder/mail_password" 2>/dev/null || true
