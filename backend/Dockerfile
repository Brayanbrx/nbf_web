# Backend Salud Plena: targets dev, build y runtime.
# El job de migraciones usa la imagen runtime con el perfil "migrate" (misma versión de Flyway).
# Imágenes base fijadas por etiqueta exacta + digest (verificados en F1.02, ver docs/TECH_STACK.md).
ARG JDK_IMAGE=eclipse-temurin:25.0.5.1_2-jdk-noble@sha256:0538ad255ad3893e3598b0b46f0314ae258481d483428c28f0ec3743602ac210
ARG JRE_IMAGE=eclipse-temurin:25.0.5.1_2-jre-noble@sha256:4d4dcd22a86e89648ddee73ca484ae307df38d26c33a7475fe0b0458d2da2c0e

# Paquetes de sistema con versión exacta (Ubuntu 24.04). Actualizar aquí ante parches de seguridad.
ARG IMAGE_PACKAGES="curl=8.5.0-2ubuntu10.17 libvips-tools=8.15.1-1.1build4 libheif-plugin-aomenc=1.17.6-1ubuntu4.11 libheif-plugin-dav1d=1.17.6-1ubuntu4.11"

# ---------- dev: JDK + Maven Wrapper; código montado desde el host, recompila y reinicia solo ----------
FROM ${JDK_IMAGE} AS dev
ARG IMAGE_PACKAGES
RUN apt-get update \
 && apt-get install -y --no-install-recommends ${IMAGE_PACKAGES} \
 && rm -rf /var/lib/apt/lists/*
# Estructura del volumen de medios (se copia al volumen vacío la primera vez).
RUN mkdir -p /app/media/public /app/media/private /app/backups
WORKDIR /workspace
COPY docker/dev-entrypoint.sh /usr/local/bin/dev-entrypoint.sh
RUN chmod 0755 /usr/local/bin/dev-entrypoint.sh
EXPOSE 8080 8081
ENTRYPOINT ["/usr/local/bin/dev-entrypoint.sh"]

# ---------- build: compila el jar (las pruebas se ejecutan en scripts/test y en CI) ----------
FROM ${JDK_IMAGE} AS build
WORKDIR /build
COPY mvnw pom.xml ./
COPY .mvn .mvn
COPY docker/mvn-retry.sh docker/
RUN --mount=type=cache,target=/root/.m2 sh docker/mvn-retry.sh -B -ntp dependency:go-offline
COPY src src
RUN --mount=type=cache,target=/root/.m2 sh ./mvnw -B -ntp -o package -DskipTests \
 && java -Djarmode=tools -jar target/saludplena-backend-*.jar extract --layers --launcher --destination /build/extracted

# ---------- runtime: solo JRE, usuario sin privilegios, sin herramientas de compilación ----------
FROM ${JRE_IMAGE} AS runtime
ARG IMAGE_PACKAGES
RUN apt-get update \
 && apt-get install -y --no-install-recommends ${IMAGE_PACKAGES} \
 && rm -rf /var/lib/apt/lists/* \
 && groupadd --system --gid 10001 app \
 && useradd --system --uid 10001 --gid app --home-dir /app --shell /usr/sbin/nologin app \
 && mkdir -p /app/media/public /app/media/private /app/backups \
 && chown -R app:app /app
WORKDIR /app
COPY --from=build --chown=app:app /build/extracted/dependencies/ ./
COPY --from=build --chown=app:app /build/extracted/spring-boot-loader/ ./
COPY --from=build --chown=app:app /build/extracted/snapshot-dependencies/ ./
COPY --from=build --chown=app:app /build/extracted/application/ ./
USER app
EXPOSE 8080 8081
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+ExitOnOutOfMemoryError -Djava.io.tmpdir=/tmp"
HEALTHCHECK --interval=10s --timeout=3s --start-period=60s --retries=6 \
  CMD curl -fsS http://127.0.0.1:8081/actuator/health/readiness || exit 1
ENTRYPOINT ["java", "org.springframework.boot.loader.launch.JarLauncher"]
