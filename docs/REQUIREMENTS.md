# Matriz de requisitos

**Estado:** propuesta F0 (2026-12-17), pendiente de aprobación. Origen: [Plan v4.0](../Plan%20Salud%20Plena%20v4.0.md).

Cada requisito tiene ID estable, versión (V1/V2/V3), fase en la que se implementa, criterio de aceptación verificable y tipo de prueba esperado. Tipos de prueba: **U** unitaria, **I** integración con PostgreSQL real, **E** E2E Playwright, **M** verificación manual con evidencia, **O** operativa (script/Compose). La columna *Evidencia* se completa al cerrar la fase; un requisito sin evidencia no se marca como cumplido.

## Alcance y principios

| ID | V | Fase | Requisito | Criterio de aceptación | Prueba | Evidencia |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-SCOPE-01 | V1 | F6 | Compra sin cuenta | Un visitante sin sesión navega, añade al carrito, registra pedido, abre WhatsApp, acepta cotización y ve el QR sin crear cuenta | E | |
| REQ-SCOPE-02 | V1 | F6 | Misma lógica para invitado y cliente | Ambas modalidades crean el mismo tipo de pedido con idénticos precios, estados y validaciones | I, E | |
| REQ-SCOPE-03 | V1 | F5 | Nombre del sitio configurable | Cambiar `site_name` en ajustes actualiza título, encabezado, metadatos y mensaje de WhatsApp sin desplegar | I, E | |

## Catálogo y marcas

| ID | V | Fase | Requisito | Criterio de aceptación | Prueba | Evidencia |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-CAT-01 | V1 | F4 | Catálogo paginado | `GET /public/products` pagina con `page` base 0, `size` 24 por defecto, máximo 100, orden estable con desempate por ID | I | |
| REQ-CAT-02 | V1 | F4 | Filtros combinables y compartibles | Marca, categoría, objetivo, presentación, precio y disponibilidad: AND entre tipos, OR dentro del tipo; la URL reproduce el mismo resultado | I, E | |
| REQ-CAT-03 | V1 | F4 | Búsqueda insensible a tildes y mayúsculas | "colageno" encuentra "Colágeno"; índice `pg_trgm` + `unaccent` validado con `EXPLAIN ANALYZE` | I | |
| REQ-CAT-04 | V1 | F4 | Solo publicado es público | Borradores, archivados y productos de marcas inactivas no salen por slug, listado, SSR ni sitemap (404) | I, E | |
| REQ-CAT-05 | V1 | F4 | Publicación independiente de disponibilidad | Un producto `PUBLISHED` puede estar `OUT_OF_STOCK`: visible pero no comprable | I | |
| REQ-CAT-06 | V1 | F4 | Ficha completa | Fotos, precio en Bs, presentación, contenido neto, ingredientes, modo de uso, advertencias, alérgenos y relacionados | E | |
| REQ-CAT-07 | V1 | F4 | Identidad de producto | `UNIQUE(brand_id, sku)` y slug global único; cambiar slug crea redirección 301 | I | |
| REQ-CAT-08 | V1 | F4 | Archivado en vez de borrado | Un producto con pedidos no puede eliminarse físicamente; se archiva y el pedido conserva su snapshot | I | |
| REQ-PRC-01 | V1 | F3 | Moneda base y tipo de cambio por marca | La marca guarda `price_currency` (BOB/USD) y `exchange_rate` (> 0, 4 decimales); editable en el panel con `brands.pricing.update` | U, I, E | |
| REQ-PRC-02 | V1 | F4 | Precio en Bs calculado por el servidor | `price = round(base_price × exchange_rate, 2, HALF_UP)`; el panel muestra el Bs resultante al editar el precio base; la API rechaza un precio en Bs enviado por el cliente | U, I | |
| REQ-PRC-03 | V1 | F4 | Recálculo al cambiar el tipo de cambio | Vista previa de todos los productos de la marca (Bs actual → nuevo) y de los pedidos pendientes afectados; al confirmar, una transacción recalcula todo, guarda historial y auditoría e invalida la caché pública. Con 9,80: PowerStrips US$ 85 → Bs 833,00 | I, E | |
| REQ-PRC-04 | V1 | F4 | Protección de errores de tipeo | Variación > 20 % exige confirmación adicional; valores ≤ 0 se rechazan | U, E | |
| REQ-PRC-05 | V1 | F4 | Pedidos no cambian solos | Cambiar precios o tipo de cambio no altera pedidos registrados ni cotizaciones aceptadas o pagadas | I | |
| REQ-PRC-06 | V1 | F4 | Solo precio público | La tienda muestra un único precio en Bs; no existen precios por tipo de cliente, puntos ni precios de inscripción en V1 | E | |
| REQ-CAT-09 | V1 | F4 | Destacados, nuevos y relacionados | Destacados ordenados desde el panel; "nuevos" por fecha de publicación; relacionados por categoría/objetivo | I | |
| REQ-BRD-01 | V1 | F5 | Landing de marca con identidad propia | `/marcas/:marca` aplica colores, tipografía, encabezado y pie de la marca en el HTML SSR inicial (sin parpadeo) | E, M | |
| REQ-BRD-02 | V1 | F5 | Tema según filtro | `/productos?marca=x` usa el tema de x; sin filtro o con ≥2 marcas vuelve el tema Salud Plena | E | |
| REQ-BRD-03 | V1 | F5 | Plantilla genérica | Una segunda marca se publica solo con configuración del panel, sin código nuevo | E, M | |
| REQ-BRD-04 | V1 | F3 | Validación de tema | El panel avisa si el contraste texto/fondo de la marca es < 4,5:1 o su primario se parece al de Salud Plena (ver DESIGN_SYSTEM) | U | |
| REQ-BRD-05 | V1 | F5 | Menú con una sola marca | Con una única marca publicada, "Marcas" lleva directo a su landing | E | |

## Carrito y pedidos

| ID | V | Fase | Requisito | Criterio de aceptación | Prueba | Evidencia |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-CART-01 | V1 | F6 | Carrito local seguro | `localStorage` versionado con solo ID, tipo y cantidad; sin precios ni datos personales; no se accede durante SSR | U, E | |
| REQ-CART-02 | V1 | F6 | Límites | Máximo 99 unidades por línea y 30 líneas (D-27) | U, I | |
| REQ-CART-03 | V1 | F6 | Comprar ahora | Inicia una solicitud para un producto sin borrar el carrito existente | E | |
| REQ-ORD-01 | V1 | F6 | Recálculo en servidor | La API recalcula precios; si difieren de lo mostrado, devuelve las diferencias antes de registrar | I | |
| REQ-ORD-02 | V1 | F6 | Bloqueo por agotado | `OUT_OF_STOCK` impide registrar; `ON_REQUEST` se permite con aviso | I | |
| REQ-ORD-03 | V1 | F6 | Idempotencia | Misma clave + mismo contenido devuelve el mismo pedido; misma clave + contenido distinto → 409; doble clic crea un único pedido | I, E | |
| REQ-ORD-04 | V1 | F6 | Referencia y token | Referencia visible única (p. ej. `SP-7K2Q8`) y token aleatorio de 256 bits; en BD solo el hash; nunca en logs ni analítica | I | |
| REQ-ORD-05 | V1 | F6 | Asociación a cliente | `GUEST` → `customer_id` NULL aunque haya sesión; `ACCOUNT` → ID desde la sesión verificada; el DTO rechaza `customer_id` | I | |
| REQ-ORD-06 | V1 | F6 | WhatsApp explícito | Botón que abre WhatsApp con mensaje codificado y referencia; abrirlo no cambia el estado | E, M | |
| REQ-ORD-07 | V1 | F6 | Fallback sin servidor | Si la API falla, se ofrece WhatsApp como consulta **sin referencia** y el carrito se conserva | E | |
| REQ-ORD-08 | V1 | F7 | Máquina de estados | Solo las transiciones de la tabla del plan; cualquier otra → 409; cada cambio queda en `order_status_history` | U, I | |
| REQ-ORD-09 | V1 | F7 | Cotización versionada | Cada propuesta crea revisión inmutable; aceptar una revisión no vigente → 409 | I | |
| REQ-ORD-10 | V1 | F7 | Concurrencia | Control de versión optimista; dos operadores no aplican transiciones incompatibles | I | |
| REQ-ORD-11 | V1 | F6 | Página privada | `/pedido/:token` con `Cache-Control: no-store`, `Referrer-Policy: no-referrer`, `noindex`; token revocable y con vigencia | I, E | |
| REQ-ORD-12 | V1 | F6 | Vencimientos | Solicitudes sin confirmar expiran a las 72 h; pedidos pagados nunca expiran por job (D-21) | I | |
| REQ-PAY-01 | V1 | F7 | QR tras aceptación | La imagen/URL del QR no se entrega antes de `CONFIRMED`; se sirve solo por backend con autorización | I, E | |
| REQ-PAY-02 | V1 | F7 | Pago manual | Solo un usuario con `payments.verify` registra el abono; un pago completo por pedido | I | |
| REQ-PAY-03 | V1 | F7 | Devolución completa | Con `payments.refund`, desde `PAID`/`SHIPPED`/`DELIVERED` a `REFUNDED`, con monto, motivo, operador y fecha | I | |
| REQ-PAY-04 | V1 | F1 | Dinero exacto | `NUMERIC(12,2)` / `BigDecimal`; la API serializa dinero como string decimal; prohibido `double`/`float` (regla ArchUnit o equivalente) | U | |

## Clientes

| ID | V | Fase | Requisito | Criterio de aceptación | Prueba | Evidencia |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-CUS-01 | V1 | F2 | Registro voluntario | Nombre, correo y contraseña (12–128); respuesta genérica que no revela si el correo existe | I, E | |
| REQ-CUS-02 | V1 | F2 | Verificación de correo | Token de un uso, hash persistido, 24 h, reenvío limitado; probado con correo capturado | I, E | |
| REQ-CUS-03 | V1 | F2 | Recuperación | Token de 30 min; tras el cambio se invalidan sesiones y tokens previos; no inicia sesión automáticamente | I, E | |
| REQ-CUS-04 | V1 | F2 | Perfil y direcciones | CRUD propio; máximo una dirección predeterminada; recurso ajeno → 404 | I | |
| REQ-CUS-05 | V1 | F6 | Carrito sobrevive a la autenticación | Iniciar sesión, registrarse o volver de verificar no vacía el carrito | E | |
| REQ-CUS-06 | V1 | F6 | Historial propio | Listado paginado solo con pedidos del cliente; nunca devuelve tokens | I, E | |
| REQ-CUS-07 | V1 | F6 | Volver a comprar | Reconstruye el carrito con precios vigentes y avisa faltantes/cambios; no crea pedido | I, E | |
| REQ-CUS-08 | V1 | F7 | Historial tras expirar enlace | El cliente ve y acepta su pedido desde el historial aunque el enlace privado haya expirado | E | |
| REQ-CUS-09 | V1 | F2 | Fallo de correo no bloquea compra | Con SMTP caído, cuenta sin verificar o login fallido, el checkout invitado funciona | E | |
| REQ-CUS-10 | V1 | F2 | Datos privados fuera de SSR | Perfil, direcciones, correo e historial no aparecen en HTML SSR, TransferState, CDN, analítica ni logs | E, M | |

## Administración y seguridad

| ID | V | Fase | Requisito | Criterio de aceptación | Prueba | Evidencia |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-SEC-01 | V1 | F2 | Sesiones same-origin | Cookies `HttpOnly`, `Secure`, `SameSite=Lax`, host-only; nada de JWT en `localStorage` | I, M | |
| REQ-SEC-02 | V1 | F2 | CSRF | Mutaciones sin `X-XSRF-TOKEN` válido → 403; token renovado tras login/logout | I | |
| REQ-SEC-03 | V1 | F2 | RBAC dinámico | Rol creado desde el panel con subconjunto de permisos: el usuario solo accede a eso (401 sin sesión, 403 sin permiso) | I, E | |
| REQ-SEC-04 | V1 | F2 | Revocación inmediata | Cambiar rol, permisos, contraseña o desactivar afecta a la siguiente petición | I | |
| REQ-SEC-05 | V1 | F2 | Último administrador | No se puede desactivar, degradar ni eliminar el último admin activo, incluso con peticiones concurrentes | I | |
| REQ-SEC-06 | V1 | F2 | Sin escalamiento | Un operador no concede permisos que no posee ni modifica el rol protegido | I | |
| REQ-SEC-07 | V1 | F2 | Separación de identidades | Un CUSTOMER nunca accede a `/api/v1/admin/**` ni recibe permisos RBAC | I | |
| REQ-SEC-08 | V1 | F2 | Auditoría | Cambios de rol, precio, publicación, cotización, pago, ajustes y QR quedan auditados en la misma transacción, sin secretos | I | |
| REQ-SEC-09 | V1 | F2 | Rate limiting | Login, registro, reset y token de pedido limitados; exceso → 429 | I | |
| REQ-SEC-10 | V1 | F7 | Cambio de QR sensible | Requiere `settings.qr.update`, reautenticación y auditoría | I, E | |
| REQ-SEC-11 | V1 | F1 | Superficie mínima | Solo el gateway expone puertos; PostgreSQL, Actuator y Adminer no son accesibles desde fuera | O | |
| REQ-ADM-01 | V1 | F2 | Usuarios y roles en el panel | Crear usuario con rol obligatorio, activar/desactivar, restablecer acceso | E | |
| REQ-ADM-02 | V1 | F8 | Clientes en el panel | Listado/detalle con `customers.read`; desactivar con `customers.disable` revoca sesiones y no borra pedidos | I, E | |
| REQ-ADM-03 | V1 | F8 | Dashboard | Solicitudes pendientes, pedidos confirmados, pagos verificados y productos publicados como métricas separadas | E | |

## Medios, importación y respaldos

| ID | V | Fase | Requisito | Criterio de aceptación | Prueba | Evidencia |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-MED-01 | V1 | F3 | Derivados de imagen | Producto: 320/640/960/1280 px en AVIF y WebP sin ampliar; EXIF eliminado; nombres aleatorios | I | |
| REQ-MED-02 | V1 | F3 | Privacidad de archivos | Originales y QR fuera del árbol público; el gateway solo lee derivados publicados | I, O | |
| REQ-MED-03 | V1 | F3 | Persistencia | Recrear el contenedor no pierde archivos | O | |
| REQ-IMP-01 | V1 | F8 | Importación con vista previa | Nada se guarda hasta confirmar; nuevos, actualizados y errores con motivo | I, E | |
| REQ-IMP-02 | V1 | F8 | Importación no destructiva | Celda vacía no borra; una carga nunca elimina productos; marcas/categorías deben existir | I | |
| REQ-IMP-03 | V1 | F8 | Seguridad de archivos | Límites de tamaño/filas, rechazo de macros, ZIP bombs y rutas peligrosas; exportación protegida contra inyección de fórmulas | I | |
| REQ-IMP-05 | V1 | F8 | Precio en la moneda de la marca | La columna de precio se interpreta en la moneda base de la marca; la vista previa muestra el Bs calculado con el tipo de cambio vigente; el Excel no puede cambiar el tipo de cambio; la exportación incluye precio base y Bs (ADR-0007) | U, I | |
| REQ-IMP-04 | V1 | F8 | Permisos en importación | Importar no concede cambiar precios ni publicar sin esos permisos | I | |
| REQ-BKP-01 | V1 | F9 | Respaldo completo | Un .zip con dump custom, medios, manifiesto SHA-256 y versión de esquema; sin secretos | O | |
| REQ-BKP-02 | V1 | F9 | Restauración verificada | Restaurar en un proyecto Compose vacío reproduce conteos, imágenes y permisos; archivo corrupto rechazado | O | |
| REQ-BKP-03 | V1 | F9 | Retención | 7 diarios y 4 semanales; copia externa cifrada | O | |

## SEO, rendimiento y accesibilidad

| ID | V | Fase | Requisito | Criterio de aceptación | Prueba | Evidencia |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-SEO-01 | V1 | F4 | SSR público | Inicio, marcas, catálogo y fichas devuelven contenido y metadatos en el HTML inicial sin JavaScript | E | |
| REQ-SEO-02 | V1 | F10 | Sitemap y robots | Sitemap dinámico solo con publicados; robots por entorno; staging `noindex` | I, M | |
| REQ-SEO-03 | V1 | F4 | Datos estructurados | JSON-LD `Product`/`Offer` con BOB y disponibilidad reales; sin valoraciones inventadas | E | |
| REQ-SEO-04 | V1 | F4 | Canonical | Canonical de la ficha independiente del filtro de marca; combinaciones de filtros no indexables | E | |
| REQ-NFR-01 | V1 | F10 | Rendimiento | Lighthouse móvil Performance ≥ 90; LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms | M | |
| REQ-NFR-02 | V1 | F5 | Accesibilidad | WCAG 2.2 AA; Lighthouse Accessibility ≥ 95; navegación completa por teclado | E, M | |
| REQ-NFR-03 | V1 | F5 | Mobile-first | Flujo de compra completo en 360 px de ancho | E | |
| REQ-NFR-04 | V1 | F1 | Idioma y formato | `lang="es-BO"`, precios `Bs 150,00`, fechas en `America/La_Paz` | U | |

## Infraestructura

| ID | V | Fase | Requisito | Criterio de aceptación | Prueba | Evidencia |
| --- | --- | --- | --- | --- | --- | --- |
| REQ-INF-01 | V1 | F1 | Arranque con un comando | Desde un checkout limpio, `scripts/dev-up` levanta todo sin Java/Node/PostgreSQL en el host | O | |
| REQ-INF-02 | V1 | F1 | Versiones congeladas | `TECH_STACK.md` con salidas reales de `mvn help:effective-pom`, `dependency:tree`, `npm ls`, `docker version` | O | |
| REQ-INF-03 | V1 | F1 | Persistencia PG18 | Los datos sobreviven a `down` + `up` y a recrear el contenedor (sin `-v`) | O | |
| REQ-INF-04 | V1 | F1 | Healthchecks reales | `db`, `backend`, `storefront`, `admin` y `gateway` reportan healthy; `--wait` termina con éxito | O | |
| REQ-INF-05 | V1 | F1 | Migraciones separadas | Job `migration` con usuario DDL; backend con usuario DML y Flyway desactivado en runtime | O, I | |
| REQ-INF-06 | V1 | F1 | CI | PR ejecuta validación Compose, build, tests y escaneo; un fallo bloquea el merge | O | |
| REQ-INF-07 | V1 | F1 | Correo local | El backend envía un correo de prueba que aparece en el capturador y nunca sale a internet | O | |
| REQ-INF-08 | V1 | F10 | Producción por digest | Despliegue con imágenes fijadas por digest; sin `latest` ni snapshots | O | |

## V2 / V3 (trazabilidad, no se implementan en V1)

| ID | V | Fase | Requisito |
| --- | --- | --- | --- |
| REQ-V2-01 | V2 | F12 | Combos de una o varias marcas con composición y precio fijo o suma |
| REQ-V2-02 | V2 | — | Páginas `/bienestar/:objetivo` |
| REQ-V2-03 | V2 | — | Favoritos, carrito sincronizado y vinculación de pedidos de invitado con prueba de posesión |
| REQ-V2-04 | V2 | — | Inventario por cantidades, promociones, historial de precios, guías, distribuidores |
| REQ-V3-01 | V3 | — | Pasarela de pago, carga de comprobantes, reseñas, cupones y fidelización |
