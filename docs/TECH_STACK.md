# Stack técnico congelado

**Estado:** verificado en F1.02 el 2026-12-17 contra los registros oficiales (Docker Hub, MCR, GHCR, npm, Maven Central y la API de GitHub). Cambiar cualquier versión requiere aprobación del responsable y actualizar este archivo.

Reglas: versiones exactas, sin `^`/`~` en `package.json`; `package-lock.json` y Maven Wrapper versionados; imágenes por etiqueta exacta **y** digest; prohibido `latest`, `SNAPSHOT` y prereleases en producción.

## Imágenes base

| Uso | Imagen | Digest (índice multiplataforma) |
| --- | --- | --- |
| Backend dev/build | `eclipse-temurin:25.0.5.1_2-jdk-noble` | `sha256:0538ad255ad3893e3598b0b46f0314ae258481d483428c28f0ec3743602ac210` |
| Backend runtime | `eclipse-temurin:25.0.5.1_2-jre-noble` | `sha256:4d4dcd22a86e89648ddee73ca484ae307df38d26c33a7475fe0b0458d2da2c0e` |
| Base de datos y base de `saludplena/ops` | `postgres:18.7-trixie` | `sha256:768da55bc59463b98ff61568830df30af8bd092a37cd58b96de65ce3ceb8b2a1` |
| Frontend dev/build/SSR | `node:24.24.0-bookworm-slim` | `sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8` |
| Gateway y panel estático | `caddy:2.11.9-alpine` | `sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0` |
| Capturador SMTP (dev/test) | `axllent/mailpit:v1.35.1` | `sha256:1f1a10999bb1ff72519f4d2693b1e08d878dd90f3beeb6abb5ecf1889f960721` |
| Diagnóstico DB (perfil tools) | `adminer:5.5.1` | `sha256:4b04b8cac0ff85bccb3a1e65b63326bdb49baef4b75f81be8af5c67a6882bb96` |
| E2E | `mcr.microsoft.com/playwright:v1.66.1-noble` | `sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199` |
| CI: escáner | `ghcr.io/aquasecurity/trivy:0.77.0` | `sha256:6c905f47039ccead7e05e9c452b9a880e02d5a410d7eb6b70fa71fd9f7f54a36` |
| CI: secretos | `ghcr.io/gitleaks/gitleaks:v8.30.1` | `sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f` |

Paquetes de sistema en las imágenes del backend (Ubuntu 24.04, versión exacta en `backend/Dockerfile`): `curl 8.5.0-2ubuntu10.17`, `libvips-tools 8.15.1-1.1build4`, `libheif-plugin-aomenc 1.17.6-1ubuntu4.11`, `libheif-plugin-dav1d 1.17.6-1ubuntu4.11`. Cuando Ubuntu publique parches de seguridad, estas versiones se actualizan con aprobación.

Paquetes de `saludplena/ops` (Debian 13, versión exacta en `infrastructure/ops/Dockerfile`): `zip 3.0-15+deb13u1`, `unzip 6.0-29+deb13u1` y `age 1.2.1-1+b5` para cifrar la copia externa.

Lighthouse 13.9.1 se usó solo para medir en F10; no es una dependencia del proyecto.

## Backend

| Tecnología | Versión | Fuente de la versión |
| --- | --- | --- |
| Java (Temurin) | **25.0.5.1+2 LTS** | Imagen base |
| Maven (Wrapper 3.3.4, solo script) | **3.9.16** | `.mvn/wrapper/maven-wrapper.properties`, con `distributionSha256Sum` verificado contra el SHA-512 de Maven Central |
| Spring Boot | **4.2.1** | `pom.xml` (parent) |
| Spring Framework | 7.1.1 | BOM de Boot |
| Spring Security | 7.2.1 | BOM de Boot |
| Spring Data | 2026.1.1 | BOM de Boot |
| Hibernate ORM | 7.4.18.Final | BOM de Boot |
| Flyway | 12.11.0 | BOM de Boot (el job `migration` usa la imagen del backend, misma versión) |
| JDBC PostgreSQL | 42.7.15 | BOM de Boot |
| HikariCP | 7.1.0 | BOM de Boot |
| Spring Session JDBC | 4.2.0 | BOM de Boot |
| Jackson | 3.1.9 | BOM de Boot |
| Tomcat | 11.0.30 | BOM de Boot |
| JUnit Jupiter | 6.1.3 | BOM de Boot |
| Testcontainers | 2.0.5 | BOM de Boot |
| springdoc-openapi | **3.3.0** | `pom.xml` (compilado contra Boot 4.2.0) |
| Apache POI (`poi-ooxml`) | **6.0.1** | `pom.xml` |
| ArchUnit (pruebas) | **1.5.1** | `pom.xml`, **añadido en F1** (ver desviaciones) |

## Frontend

| Tecnología | Versión |
| --- | --- |
| Node.js | **24.24.0** (`.node-version`) |
| npm | **11.21.3** (incluido en Node 24.24.0; `packageManager` y `engines`) |
| Angular framework (`core`, `common`, `router`, `forms`, `platform-*`, `compiler`, `compiler-cli`) | **22.3.4** |
| Angular CLI, `@angular/build`, `@angular/ssr` | **22.3.2** |
| Angular CDK | **22.3.4** |
| ng-packagr | 22.3.0 |
| TypeScript | **6.0.3** |
| RxJS | **7.8.2** |
| Tailwind CSS y `@tailwindcss/postcss` | **4.3.5** |
| PostCSS | 8.5.35 |
| Vitest | **5.1.2** (peer de `@angular/build` 22.3.2: `^4.0.8 \|\| ^5.0.0`) |
| jsdom | 31.3.0 |
| Express (servidor SSR) | 5.3.0 |
| Playwright Test (e2e/) | **1.66.1** |

`npm install` limpio: 406 paquetes, **0 vulnerabilidades** (`npm audit`, 2026-12-17).

## Infraestructura y CI

| Tecnología | Versión |
| --- | --- |
| Docker Engine (host de desarrollo) | 29.6.1 |
| Docker Compose (host de desarrollo) | v5.1.4 |
| Caddy | 2.11.9 |
| GitHub Actions | `actions/checkout` v7.0.1 `3d3c42e5aac5ba805825da76410c181273ba90b1`; `actions/upload-artifact` v7.0.2 `cf430e030ddbb5b0abf93d22962f4752f3646cd9` |
| actionlint (validación local del workflow) | 1.7.12 |

## Desviaciones respecto a la matriz del plan v4.0

| Elemento | Plan | Congelado | Motivo | Estado |
| --- | --- | --- | --- | --- |
| Spring Boot | 4.2.0 | **4.2.1** | El plan pide revisar antes de F1 si existe 4.2.1 y actualizar de forma explícita. 4.2.1 es GA (Maven Central) | Aplicado según el plan |
| Hibernate | 7.4.15.Final | 7.4.18.Final | Lo gestiona el BOM de Boot 4.2.1; el plan prohíbe forzar versiones del BOM | Consecuencia del anterior |
| Spring Security | 7.2.0 | 7.2.1 | Ídem (BOM) | Consecuencia del anterior |
| ArchUnit | — | 1.5.1 (solo pruebas) | Regla automática "sin `double`/`float`" y fronteras entre módulos (F01.md) | Aprobado al cerrar F1 (2026-12-18) |
| Capturador SMTP | `maildev` (plan) | **Mailpit** v1.35.1 | F01.md admite Mailpit o MailDev; Mailpit tiene versiones y digests mantenidos, API de lectura para pruebas y UI bajo subruta (`/mailpit/`) | Aplicado (opción prevista por F1.07) |
| Imagen del job de migraciones | Flyway CLI o imagen del backend | **Imagen del backend** (perfil `migrate`) | La imagen oficial `flyway/flyway:12.11.0` (1,04 GB) trae drivers de todas las bases y Trivy halló 52 vulnerabilidades (2 críticas, p. ej. `mssql-jdbc`, Jackson 2.x, Netty). La del backend solo lleva lo necesario y sus dependencias Java salen limpias | Aplicado (opción prevista por el plan) |
| Vitest | "compatible, fijar en F1" | 5.1.2 | Versión que instala Angular CLI 22.3 y admitida por su peer | Fijado |
| TypeScript | 6.0.x | 6.0.3 | Último parche de la rama 6.0 | Fijado |

## Parches aplicados el 2026-12-18 (aprobados por el responsable)

| Paquete | Antes | Ahora |
| --- | --- | --- |
| Angular framework, CDK y `compiler-cli` | 22.3.0 | 22.3.4 |
| Angular CLI, build y SSR | 22.3.0 | 22.3.2 |
| Playwright (paquete e imagen) | 1.66.0 | 1.66.1 |
| Maven | 3.9.15 | 3.9.16 |
| springdoc-openapi | 3.2.1 | 3.3.0 |

`ng-packagr` sigue en 22.3.0 (no hay parche). Los paquetes de Angular exigen entre sí la misma versión exacta: se actualizan **todos juntos** (Dependabot los agrupa).

## Salidas de verificación (2026-12-17)

```text
$ docker version            → Client 29.6.1 / Server 29.6.1
$ docker compose version    → Docker Compose version v5.1.4
$ node --version            → v24.24.0   (en node:24.24.0-bookworm-slim)
$ npm --version             → 11.21.3
$ java -version             → openjdk version "25.0.5.1" 2026-11-17 LTS (Temurin-25.0.5.1+2)
$ ./mvnw --version          → Apache Maven 3.9.16
```

`./mvnw dependency:tree -Dscope=compile` (dependencias directas):

```text
+- org.springframework.boot:spring-boot-starter-webmvc:jar:4.2.1:compile
+- org.springframework.boot:spring-boot-starter-validation:jar:4.2.1:compile
+- org.springframework.boot:spring-boot-starter-actuator:jar:4.2.1:compile
+- org.springframework.boot:spring-boot-starter-data-jpa:jar:4.2.1:compile
+- org.springframework.boot:spring-boot-starter-flyway:jar:4.2.1:compile
+- org.flywaydb:flyway-database-postgresql:jar:12.11.0:compile
+- org.springframework.boot:spring-boot-starter-mail:jar:4.2.1:compile
+- org.springdoc:springdoc-openapi-starter-webmvc-ui:jar:3.3.0:compile
\- org.apache.poi:poi-ooxml:jar:6.0.1:compile
```

`./mvnw help:effective-pom` (propiedades relevantes): `spring-framework 7.1.1`, `spring-security 7.2.1`, `hibernate 7.4.18.Final`, `flyway 12.11.0`, `postgresql 42.7.15`, `spring-session 4.2.0`, `testcontainers 2.0.5`, `jackson-bom 3.1.9`, `tomcat 11.0.30`, `junit-jupiter 6.1.3`, `maven-compiler-plugin 3.16.0`, `maven-surefire-plugin 3.6.1`, `maven-failsafe-plugin 3.6.1`.

`npm ls --depth=0` (frontend): ver la tabla de Frontend; todas las versiones instaladas coinciden con `package.json` y no hay dependencias inválidas ni sin resolver.

## Prototipos de compatibilidad (F1.02)

| Prototipo | Resultado |
| --- | --- |
| Compilación Java 25 + Boot 4.2.1 + Hibernate + Flyway | Ver evidencia en [phases/F01.md](phases/F01.md) |
| Lectura/escritura XLSX con POI 6.0.1 (`XlsxPrototypeTest`) | Ver evidencia en F01.md |
| Conversión WebP/AVIF con libvips en la imagen runtime | Ver evidencia en F01.md |
| Build SSR Angular 22.3.x y build CSR del panel | Ver evidencia en F01.md |
| PostgreSQL 18.7 + Flyway (job) + validación al arrancar | Ver evidencia en F01.md |

## Escaneo de seguridad (Trivy 0.77.0 y Gitleaks 8.30.1, 2026-12-18)

| Objetivo | Resultado |
| --- | --- |
| Secretos (Gitleaks sobre el directorio de trabajo) | Sin hallazgos |
| `backend/pom.xml`, `frontend/package-lock.json`, Dockerfiles | 0 HIGH/CRITICAL (vulnerabilidades y configuración) |
| Dependencias Java dentro de la imagen del backend | 0 HIGH/CRITICAL |
| SO de `saludplena/backend` (Ubuntu 24.04) | 2 HIGH (`login`/`passwd`, CVE-2026-150246) con parche en Ubuntu, aún no incluido en la imagen base oficial |
| `saludplena/storefront` (Debian 12, `node:24.24.0-bookworm-slim`) | 18 HIGH del SO base (util-linux, glibc, pam, zlib, zstd…) y 22 HIGH en `tar`, dentro del `npm` que trae la imagen de Node (la tienda no lo usa al ejecutarse); 0 CRITICAL |
| `saludplena/admin` y gateway (`caddy:2.11.9-alpine`) | HIGH en busybox/openssl (Alpine) y en dependencias Go del binario de Caddy 2.11.9, 0 CRITICAL |

**Política de la CI en F1:** dependencias y configuración bloquean ante HIGH/CRITICAL; imágenes bloquean ante CRITICAL y reportan HIGH. **Antes del lanzamiento (F10) todo HIGH debe quedar resuelto o justificado.** Opciones a decidir (requieren aprobación): actualizar paquetes del SO durante el build (`apt-get upgrade`/`apk upgrade`, a costa de builds menos reproducibles), cambiar a bases más pequeñas (p. ej. `trixie-slim` o distroless para el SSR), renovar los digests cuando los publicadores reconstruyan sus imágenes, o quitar `npm` de la imagen de la tienda (elimina los 22 de `tar`).

## Proveedor SMTP productivo (D-36, comparativa sin contratar)

Todos los candidatos son servicios internacionales: en Bolivia la entrega depende sobre todo de autenticar el dominio (SPF, DKIM y DMARC) y de la reputación del remitente, no del país del proveedor. Volumen previsto en V1: bajo (verificación de correo y recuperación de contraseña). **Precios y cupos orientativos, de memoria: verificarlos en la web de cada proveedor antes de decidir.**

| Proveedor | A favor | En contra |
| --- | --- | --- |
| Amazon SES | El más barato por correo; SMTP con TLS; DKIM sencillo | Requiere cuenta AWS con tarjeta y solicitar salir del *sandbox*; panel menos amigable |
| Brevo | Plan gratuito con cupo diario suficiente para V1; SMTP estándar; panel en español | El plan gratuito añade límites y su marca en algunos envíos; mezcla marketing y transaccional |
| Postmark | Entregabilidad muy buena y separación estricta de correo transaccional | De pago desde el inicio (plan mensual mínimo) |
| Resend | Configuración rápida de dominio, plan gratuito para bajo volumen, SMTP disponible | Proveedor más joven; cupo gratuito diario bajo |

**Propuesta, a confirmar en F10:** Brevo o Resend para empezar (coste cero con el volumen previsto) y Amazon SES si el volumen crece. Con cualquiera hace falta un dominio propio con SPF, DKIM y DMARC, un remitente tipo `no-responder@<dominio>` y credenciales SMTP solo como secretos del servidor. El adaptador `SmtpEmailSender` no cambia: solo cambian host, puerto, usuario y secreto.
