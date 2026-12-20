# Respaldos y restauración: las mismas herramientas de PostgreSQL que la base, más zip y cifrado.
# No publica puertos, no recibe el socket de Docker y no contiene secretos.
FROM postgres:18.7-trixie@sha256:768da55bc59463b98ff61568830df30af8bd092a37cd58b96de65ce3ceb8b2a1
# Versiones exactas de Debian 13. Actualizar aquí ante parches de seguridad.
RUN apt-get update \
 && apt-get install -y --no-install-recommends zip=3.0-15+deb13u1 unzip=6.0-29+deb13u1 age=1.2.1-1+b5 \
 && rm -rf /var/lib/apt/lists/* \
 && mkdir -p /backups /media/public /media/private \
 && chown -R 10001:10001 /backups /media
COPY ops.sh /usr/local/bin/ops
RUN chmod 0755 /usr/local/bin/ops
# El mismo usuario que el backend: ambos leen y escriben los mismos volúmenes.
USER 10001:10001
HEALTHCHECK NONE
ENTRYPOINT ["/usr/local/bin/ops"]
CMD ["loop"]
