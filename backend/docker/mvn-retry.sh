#!/bin/sh
# Ejecuta ./mvnw con reintentos. SOLO para descargas: Maven Central responde 429 a veces a IP compartidas (CI).
# No usarlo para compilar ni probar: un fallo real no debe repetirse hasta que pase.
# Uso: sh docker/mvn-retry.sh <argumentos de mvnw>
attempt=1
max=5
until sh ./mvnw "$@"; do
  if [ "$attempt" -ge "$max" ]; then
    echo "mvnw $*: falló tras $max intentos" >&2
    exit 1
  fi
  wait_seconds=$((attempt * 30))
  echo "mvnw $*: intento $attempt/$max fallido; se reintenta en ${wait_seconds}s" >&2
  sleep "$wait_seconds"
  attempt=$((attempt + 1))
done
