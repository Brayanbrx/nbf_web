#!/usr/bin/env bash
# Vigila un entorno y avisa por correo. Lo ejecuta cada cinco minutos un temporizador del servidor, fuera de
# la aplicación: así también avisa cuando la aplicación no responde.
#
#   bash scripts/watch.sh prod            comprueba y avisa si algo cambió
#   bash scripts/watch.sh prod --print    solo muestra el resultado
#
# En .env: ALERT_EMAIL y los datos SMTP (MAIL_*). ALERT_COMMAND, si existe, reemplaza al correo: recibe el
# asunto como primer argumento y el texto por la entrada estándar.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1
# shellcheck source=scripts/lib.sh
. scripts/lib.sh
select_environment "${1:-}"

MIN_FREE_PERCENT=15
MAX_SERVER_ERRORS=5
BACKUP_HOURS=26
CERTIFICATE_DAYS=14

problems=()
problem() { problems+=("$1|$2"); }

# --- Servicios y errores
services="$(compose ps --all --format '{{.Service}} {{.State}} {{.Health}}' 2>/dev/null)"
for service in db backend storefront admin gateway ops; do
  line="$(grep "^$service " <<< "$services" | head -1)"
  case "$line" in
    "$service running healthy"* | "$service running ") ;;
    "$service running starting"*) ;;
    "") problem "servicio-$service" "El servicio $service no está creado." ;;
    *) read -r _ now health <<< "$line"
      problem "servicio-$service" "El servicio $service no funciona (${now:-?}${health:+, $health})." ;;
  esac
done
errors="$(compose logs --since 5m --no-log-prefix gateway 2>/dev/null | grep -c '"status":5[0-9][0-9]')"
[ "$errors" -lt "$MAX_SERVER_ERRORS" ] || problem errores "$errors respuestas con error del servidor en 5 minutos."

# --- Sitio y certificado
domain="$(setting SITE_DOMAIN)"
if [ "$ENVIRONMENT" != dev ] && [ -n "$domain" ]; then
  for path in / /api/v1/public/system/health; do
    curl -fsS -m 15 -o /dev/null "https://$domain$path" 2>/dev/null \
      || problem "sitio$path" "https://$domain$path no responde bien desde internet."
  done
  # El del propio servidor, no el de Cloudflare.
  certificate="$(openssl s_client -connect 127.0.0.1:443 -servername "$domain" </dev/null 2>/dev/null)"
  openssl x509 -noout -checkend $((CERTIFICATE_DAYS * 86400)) <<< "$certificate" >/dev/null 2>&1 \
    || problem certificado "El certificado del servidor no es válido o vence en menos de $CERTIFICATE_DAYS días."
fi

# --- Espacio y respaldos
free=$((100 - $(df -P . | awk 'NR==2 {sub("%", "", $5); print $5}')))
[ "$free" -ge "$MIN_FREE_PERCENT" ] || problem disco "Queda $free % libre en el disco del servidor."
declare -A backup=()
while IFS='=' read -r key value; do [ -z "$key" ] || backup[$key]="$value"; done < <(ops status 2>/dev/null </dev/null)
if [ ${#backup[@]} -eq 0 ]; then
  problem respaldos "No se pudo consultar el estado de los respaldos."
else
  number() { [[ "${backup[$1]:-}" =~ ^[0-9]+$ ]] && echo "${backup[$1]}" || echo 999999; }
  # Un respaldo grande ocupa al servicio un rato: el margen es amplio.
  [ "$(number worker_seconds)" -lt 3600 ] || problem respaldos "El servicio de respaldos no responde."
  [ "${backup[last_status]:-}" != FAILED ] || problem respaldo-fallido "El último respaldo falló. El motivo está en el panel, en Respaldos."
  if [ "${backup[daily_enabled]:-}" = true ] && [ "$(number ready_hours)" -ge "$BACKUP_HOURS" ]; then
    problem respaldo-antiguo "No hay un respaldo de las últimas $BACKUP_HOURS horas."
  fi
  [ "${backup[restore_requested]:-0}" = 0 ] || problem restauracion "En el panel se pidió una restauración: scripts/restore.sh $ENVIRONMENT --requested"
  if [ "$ENVIRONMENT" = prod ] && [ "$(number copied_hours)" -ge "$BACKUP_HOURS" ]; then
    problem copia-externa "Ninguna copia externa en las últimas $BACKUP_HOURS horas: si se pierde el servidor, se pierden los datos."
  fi
fi

# --- Aviso
report="$(for item in "${problems[@]+"${problems[@]}"}"; do echo "- ${item#*|}"; done)"
if [ "${2:-}" = --print ]; then
  [ -n "$report" ] && { echo "$report"; exit 1; }
  echo "Todo bien."
  exit 0
fi

send() {
  local subject="[Salud Plena $ENVIRONMENT] $1" command recipient host from user
  command="$(setting ALERT_COMMAND)"
  if [ -n "$command" ]; then
    bash -c "$command" alerta "$subject" <<< "$2"
    return
  fi
  recipient="$(setting ALERT_EMAIL)"; host="$(setting MAIL_HOST)"; from="$(setting MAIL_FROM)"; user="$(setting MAIL_USERNAME)"
  if [ -z "$recipient" ] || [ -z "$host" ]; then
    echo "Sin ALERT_EMAIL o MAIL_HOST no se puede avisar por correo." >&2
    return 1
  fi
  # La clave va por un archivo de configuración en la entrada, nunca en la línea de comandos.
  local secrets; secrets="$(setting SECRETS_DIR)"
  printf 'From: Salud Plena <%s>\r\nTo: <%s>\r\nSubject: =?UTF-8?B?%s?=\r\nDate: %s\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n%s\r\n' \
    "$from" "$recipient" "$(printf '%s' "$subject" | base64 | tr -d '\n')" "$(LC_ALL=C date -R)" "$2" > "$state.mail"
  { [ -z "$user" ] || printf 'user = "%s:%s"\n' "$user" "$(cat "${secrets:-./secrets}/mail_password")"; } \
    | curl -fsS -m 30 --ssl-reqd --config - --url "smtp://$host:$(setting MAIL_PORT)" \
      --mail-from "$from" --mail-rcpt "$recipient" --upload-file "$state.mail"
}

# Avisa cuando cambia la lista de problemas, una vez al día mientras sigan y cuando se resuelven.
mkdir -p .state
state=".state/watch-$ENVIRONMENT"
keys="$(for item in "${problems[@]+"${problems[@]}"}"; do echo "${item%%|*}"; done | sort | tr '\n' ' ')"
IFS=$'\t' read -r last_time last_keys < <(cat "$state" 2>/dev/null || printf '0\t\n') || true
now="$(date +%s)"
if [ -n "$keys" ]; then
  if [ "$keys" != "${last_keys:-}" ] || [ $((now - last_time)) -ge 86400 ]; then
    send "Atención: ${#problems[@]} aviso(s)" "$report" && printf '%s\t%s\n' "$now" "$keys" > "$state"
  fi
elif [ -n "${last_keys:-}" ]; then
  send "Resuelto" "Todo volvió a la normalidad." && printf '%s\t\n' "$now" > "$state"
fi
