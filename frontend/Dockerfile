# Frontend Salud Plena: targets dev, build, storefront-runtime (SSR) y admin-runtime (estático).
ARG NODE_IMAGE=node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
ARG CADDY_IMAGE=caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0

# ---------- dev: código montado desde el host; node_modules en un volumen ----------
FROM ${NODE_IMAGE} AS dev
ENV NG_CLI_ANALYTICS=false
WORKDIR /work
EXPOSE 4200 4201

# ---------- build: instalación limpia desde el lockfile y compilación de producción ----------
FROM ${NODE_IMAGE} AS build
ENV NG_CLI_ANALYTICS=false
WORKDIR /work
COPY package.json package-lock.json .npmrc ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit
COPY angular.json tsconfig.json .postcssrc.json ./
COPY projects projects
RUN npx ng build storefront && npx ng build admin

# ---------- storefront-runtime: Node SSR sin dependencias de desarrollo (el servidor va empaquetado) ----------
FROM ${NODE_IMAGE} AS storefront-runtime
ENV NODE_ENV=production PORT=4000
WORKDIR /app
COPY --from=build --chown=node:node /work/dist/storefront ./dist/storefront
USER node
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:4000/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/storefront/server/server.mjs"]

# ---------- admin-runtime: servidor estático mínimo con fallback de SPA bajo /admin/ ----------
FROM ${CADDY_IMAGE} AS admin-runtime
ENV XDG_CONFIG_HOME=/tmp XDG_DATA_HOME=/tmp
COPY docker/Caddyfile.admin /etc/caddy/Caddyfile
COPY --from=build /work/dist/admin/browser /srv/admin
USER 65534:65534
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
