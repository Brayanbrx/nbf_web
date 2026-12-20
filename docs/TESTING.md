# Pruebas

Todo se ejecuta en contenedores con `bash scripts/test.sh` (o `.\scripts\test.ps1`), igual en local y en CI. Reportes en `test-reports/`.

| Nivel | Herramienta | Dónde | Qué cubre hoy (F1 a F12) |
| --- | --- | --- | --- |
| Unitarias backend (`*Test`) | JUnit 6 + ArchUnit | `backend/src/test` | Reglas de arquitectura, contraseñas, cifrado y límites de intentos, contraste y distancia de colores, tamaños de imagen, cálculo y límites de precios, prototipo XLSX (POI) |
| Integración backend (`*IT`) | Spring Boot Test + PostgreSQL 18 real | `backend/src/test` | Health, Problem Details, request ID, migración y extensiones, contrato OpenAPI, permiso de cada endpoint, archivos rechazados fuera de la ruta de subida, roles, sesiones, cuentas de cliente y correo, marcas, categorías, objetivos e imágenes con libvips real, productos, recálculo de precios, búsqueda, filtros y número fijo de consultas por página, ajustes del sitio y páginas legales, pedidos (envíos repetidos y simultáneos, precios alterados, agotados, copias, vencimientos, pedidos ajenos), cotizaciones, pagos, devoluciones, dos vendedores a la vez, QR y reglas de los pedidos |
| Unitarias frontend | Vitest (builder `@angular/build:unit-test`) | `frontend/projects/*/src` | Servicio de estado, portada, nombre del sitio, identidad por marca y vuelta a Salud Plena, plantilla de marca, contraste de los tonos calculados, textos legales, catálogo, ficha, filtros en la dirección, metadatos y datos estructurados, precios en el panel, CSRF, formularios, sesión y guardas del panel, pantallas de cuenta, `sps-picture`, direcciones y árbol de categorías, carrito, envío del pedido, mensajes de WhatsApp, aceptación, QR y acciones del vendedor |
| Build de producción | Angular CLI | contenedor `frontend-tests` | SSR de la tienda y CSR del panel |
| Infraestructura | `scripts/test.sh` | proyecto `saludplena-test` | Sin puertos publicados, usuario runtime sin DDL, migración aplicada por el job; las imágenes sobreviven a recrear los contenedores, y originales y QR no llegan al gateway |
| E2E / smoke | Playwright 1.66 (Chromium, Firefox, WebKit, móvil) | `e2e/` | HTML SSR sin JS, hidratación, 404 real, API same-origin, cabeceras, fallback SPA, gate de F2 (rol, usuario, revocación), ciclo completo de la cuenta de cliente, gate de F3 (marcas, imágenes, tipo de cambio) y gate de F4 (producto del panel al HTML del servidor, filtros compartidos, uso sin JavaScript, 301 y 404) y gate de F5 (dos marcas creadas solo con el panel, colores en el HTML del servidor, navegación completa a 360 px) y gate de F6 (compra como invitado y con cuenta, respuesta perdida, pedidos ajenos) y gate de F7 (del producto a la entrega, cotización reemplazada, pago exacto, enlace renovado y cancelación) |

## Simulacros

| Guion | Qué comprueba |
| --- | --- |
| `bash scripts/restore-drill.sh` | Restaura en otro proyecto vacío y contrasta el contenido de 18 tablas de catálogo y configuración. Prueba archivos dañados, ausencia total de imágenes, conteos, permisos, copia cifrada, rotación, eliminación pedida en el panel y vuelta atrás. Con `dev --save` conserva el ZIP verificado en `backups/` |
| `bash scripts/release-drill.sh` | Imágenes y configuración de producción, con claves propias: desplegar, recibir los datos de este equipo, migrar, volver de versión y recuperarse de un despliegue roto. Unos 5 minutos. Con `KEEP=1` queda abierto en https://localhost:9443 para revisarlo |

Los dos usan un proyecto propio, no tocan los datos de desarrollo y borran sus contenedores, volúmenes e imágenes. `scripts/test.sh` los ejecuta al final con los datos de las E2E.

## Base de datos en pruebas

- `scripts/test.sh` levanta una base **desechable en memoria** (tmpfs) en el proyecto `saludplena-test` y pasa `TEST_DB_URL` a las pruebas. No se monta el socket de Docker en ningún contenedor.
- Si `TEST_DB_URL` no está definida (p. ej. desde un IDE con Docker), las pruebas usan Testcontainers con la misma imagen `postgres:18.7-trixie`.
- Fixtures: solo datos sintéticos. Prohibido usar datos reales de clientes o del catálogo en pruebas.
- Las imágenes de prueba se generan al ejecutarlas; no hay logos ni fotos reales en el repositorio.
- Entre las pruebas de integración y las E2E la base se recrea, para probar desde cero las migraciones y el administrador inicial.

## E2E

- F12: `bundles.spec.ts` arma un combo de dos marcas, lo vende, lo edita y comprueba que el pedido no cambie. En integración, `BundleIT` y `BundleOrderIT`.
- F8.01 y F8.04 cubren las descargas de la plantilla y del catálogo en `catalog.spec.ts`. `CatalogWorkbookIT` abre los libros y comprueba encabezados, permisos, importes y el tratamiento literal de las celdas. La carga, la confirmación y las fotos se prueban en `ImportPreviewIT`, `ImportConfirmIT` y `PhotoImportIT`; los totales de interés, en `InterestIT`.
- F8.05 cubre la búsqueda, la revocación de sesiones y el historial de la cuenta en `CustomerAccountIT`, `OrderIT` y `customers.spec.ts`. En `orders.spec.ts` el panel desactiva y reactiva una cuenta y el cliente vuelve a consultar su pedido tras iniciar sesión. `admin-access.spec.ts` verifica el rechazo de accesos sin permisos a clientes y descargas.
- F8.03 comprueba los indicadores y los permisos con `OrderFlowIT`, `EndpointPermissionMatrixIT` y `home-page.spec.ts`. En navegador, `dashboard.spec.ts` comprueba la actualización del resumen y la lista filtrada. `admin-access.spec.ts` verifica que el rol sin analítica no vea el resumen ni pueda consultarlo por API.
- Van por HTTPS contra el gateway, con la CA interna de Caddy: la cookie de sesión lo exige.
- El proyecto `setup` de Playwright hace el primer acceso del administrador antes que los navegadores.
- Los enlaces de correo se leen de Mailpit. Los límites por IP se amplían solo en este entorno; los reales se prueban en integración.

## Reglas

- Una prueba que no se ejecutó no se declara aprobada. La evidencia de cada fase se registra en `docs/phases/FNN.md`.
- Cada endpoint nuevo añade casos 401/403/éxito/conflicto según la matriz de seguridad (desde F2).
