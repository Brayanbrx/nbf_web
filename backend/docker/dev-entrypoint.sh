#!/usr/bin/env bash
# Desarrollo: arranca Spring Boot con devtools y recompila cuando cambian las fuentes.
# Los bind mounts de Windows no propagan eventos inotify, por eso se usa sondeo (cada 2 s).
set -euo pipefail
cd /workspace

sh ./mvnw -B -ntp -q compile
touch /tmp/last-build

(
  while true; do
    sleep 2
    if [ -n "$(find src pom.xml -newer /tmp/last-build -type f -print -quit 2>/dev/null)" ]; then
      touch /tmp/last-build
      echo "[dev] Cambios detectados: recompilando..."
      if sh ./mvnw -B -ntp -q -o compile; then
        echo "[dev] Compilado; devtools reinicia la aplicación."
      else
        echo "[dev] Error de compilación: corrige y guarda de nuevo."
      fi
    fi
  done
) &

exec sh ./mvnw -B -ntp spring-boot:run \
  -Dspring-boot.run.profiles=dev \
  -Dspring-boot.run.jvmArguments="-XX:MaxRAMPercentage=60"
