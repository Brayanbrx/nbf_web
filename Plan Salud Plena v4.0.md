# Plan de desarrollo: Salud Plena

**Versión 4.0 — 17 de diciembre de 2026** · @Brayan Blanco

Documento maestro funcional, técnico y operativo para implementar mediante fases verificables con Codex o Claude Code. Conserva la arquitectura y el desarrollo dockerizado por fases de V3.0 e incorpora el registro opcional de clientes desde V1. Las nuevas decisiones operativas son propuestas sujetas a validación en F0.

## Resumen y alcance

Salud Plena reúne varias marcas de suplementos, cuidado personal y bienestar en un solo sitio. Cada marca tiene una landing con identidad propia, y todas comparten catálogo, carrito y compra por WhatsApp. La primera versión sale con una sola marca, pero construida para sumar otras sin rehacer el núcleo comercial.

**Salud Plena es un e-commerce multimarca, no una aplicación multitenant ni un marketplace de vendedores independientes.** Existe una sola operación comercial, administración, base de datos, carrito y flujo de pedidos. Las marcas son entidades del catálogo y no organizaciones independientes con usuarios, bases de datos o procesos de venta separados.

| Entra en la primera versión | Queda para después |
| --- | --- |
| Inicio, landing de la primera marca, catálogo con filtros y ficha de producto | Pasarela de pago |
| Carrito y botón “Comprar ahora”, ambos hacia WhatsApp | Subir el comprobante en la web |
| QR fijo tras confirmación y comprobante enviado por WhatsApp | Reseñas y cupones |
| Panel para marcas, productos, pedidos y ajustes, con carga desde Excel y respaldos | Inventario por cantidades y envíos calculados |
| Nombre, logo y dominio configurables | Blog y página para distribuidores |
| Usuarios administrativos, roles personalizados y permisos granulares | Fidelización |
| Compra como invitado y cuenta de cliente voluntaria: registro, acceso, perfil, direcciones opcionales, historial y repetir pedidos | Favoritos, carrito sincronizado entre dispositivos y vinculación de pedidos previos de invitados |
| Productos relacionados, destacados, nuevos y analítica básica | Combos, promociones, favoritos e historial de precios |

**Regla de alcance innegociable:** cualquier visitante puede navegar, consultar precios, utilizar el carrito, registrar pedidos, continuar por WhatsApp, aceptar la cotización final y pagar por QR sin crear una cuenta. Registrarse es una opción, no un prerrequisito; las dos modalidades comparten el mismo núcleo de pedidos, pagos, disponibilidad y catálogo.

El nombre del sitio se guarda como un ajuste. Así se puede empezar sin decidir todavía entre “Salud Plena” y “Salud Plena Bolivia”.

## Páginas del sitio

El menú principal lleva cinco entradas: **Inicio, Marcas, Productos, Cómo comprar y Contacto**. El buscador y el carrito quedan siempre visibles. Un acceso «Mi cuenta» permite registrarse o iniciar sesión sin desplazar ni bloquear la compra como invitado.

| Página | Ruta | Qué resuelve | Versión |
| --- | --- | --- | --- |
| Inicio | `/` | Presenta Salud Plena, sus marcas, los productos destacados y los pasos para comprar | Primera |
| Marcas | `/marcas` | Lista de marcas. Con una sola, el menú lleva directo a su landing | Primera |
| Landing de marca | `/marcas/:marca` | Historia, productos estrella y acceso a su catálogo, con estilo propio | Primera |
| Productos | `/productos` | Catálogo completo con búsqueda, filtros y orden | Primera |
| Ficha de producto | `/productos/:producto` | Fotos, precio, ingredientes, modo de uso, advertencias y relacionados | Primera |
| Carrito | `/carrito` | Productos de una o varias marcas, cantidades y total | Primera |
| Finalizar compra | `/checkout` | Continuar como invitado o usar cuenta sin perder carrito | Primera |
| Iniciar sesión | `/iniciar-sesion` | Acceso de cliente (no del personal) | Primera |
| Registro | `/registro` | Creación voluntaria de cuenta | Primera |
| Verificar correo y recuperar acceso | `/verificar-correo`, `/recuperar-contrasena`, `/restablecer-contrasena` | Confirmar identidad por correo y recuperar acceso | Primera |
| Mi cuenta | `/mi-cuenta` | Perfil, contraseña y direcciones guardadas opcionales | Primera |
| Mis pedidos | `/mi-cuenta/pedidos`, `/mi-cuenta/pedidos/:id` | Historial propio, estado, cotización, QR y repetir compra | Primera |
| Estado del pedido | `/pedido/:token` | Resumen privado, estado, QR tras confirmación y enlace al chat | Primera |
| Cómo comprar | `/como-comprar` | Pasos, pago por QR, envíos y preguntas frecuentes | Primera |
| Contacto y nosotros | `/contacto` | Quién atiende, ciudad, horario y WhatsApp | Primera |
| Legales | `/legal/:pagina` | Términos, privacidad y aviso sobre suplementos | Primera |
| Combos | `/combos` y `/combos/:combo` | Catálogo y ficha de combos | Segunda |
| Bienestar | `/bienestar/:objetivo` | Productos por objetivo: energía, digestión, descanso, piel | Segunda |
| Guías | `/guias` | Artículos para atraer visitas desde Google | Segunda |
| Quiero ser distribuidor | `/distribuidor` | Contacto para afiliarse a una marca | Segunda |

**Bienestar** es la página nueva con más valor: mucha gente busca por necesidad y no por marca. En la primera versión ya existe como filtro del catálogo; después gana página propia.

### Filtros del catálogo

- Marca, categoría, objetivo de bienestar, rango de precio y disponibilidad.
- Presentación: cápsulas, polvo, bebida, crema u otra.
- Los filtros quedan en la dirección, por ejemplo `/productos?marca=mi-marca&objetivo=energia`, para poder compartir la lista por WhatsApp.

## Marcas con estilo propio

Salud Plena tiene identidad propia, y al entrar a una marca parece que se abrió otro sitio. Cambian los colores, la tipografía, el encabezado, el pie y la forma de la página. Solo quedan dos señales de Salud Plena: el carrito y un enlace discreto para volver.

### Separación de identidad visual y funcionalidades compartidas

La identidad visual se define mediante un tema y un layout de marca; el comportamiento comercial reside en componentes y servicios reutilizables. El tema cambia el aspecto, nunca las reglas de precios, carrito, búsqueda o pedidos.

| Elemento | Implementación |
| --- | --- |
| Identidad | Logo, favicon, paleta, tipografía, radio de bordes y banners por marca |
| Tema | CSS Custom Properties y tokens semánticos; valores validados, no CSS arbitrario |
| Landings | Plantilla configurable y componentes personalizados registrados en código, con lazy loading |
| Núcleo compartido | Tarjetas, filtros, fichas, carrito, compra, formularios, estados de carga y errores |
| Contenido | Secciones de hero, historia, destacados y preguntas frecuentes, con orden configurable |

El `BrandThemeService` resuelve el tema a partir de la ruta y los filtros, también durante SSR, para evitar parpadeos de colores e inconsistencias de hidratación. Al quitar el filtro de marca o seleccionar varias marcas se recupera la identidad de Salud Plena. No se crea una aplicación Angular por marca.

### Identidad de Salud Plena

- Logo, paleta y tipografía propios, usados en el inicio, el catálogo general, el carrito y el pedido.
- Su color principal no debe coincidir con el de ninguna marca, para que el cambio se note al entrar.
- El tono es sereno y neutral: Salud Plena presenta a las marcas sin competir con ellas.

### Qué cambia en cada lugar

| Elemento | Landing de marca | Catálogo de una marca y ficha | Catálogo general, carrito y pedido |
| --- | --- | --- | --- |
| Colores y tipografía | De la marca | De la marca | Salud Plena |
| Encabezado y pie | Propios de la marca, con su logo y su menú | Comunes, con logo y colores de la marca | Salud Plena |
| Estructura y animaciones | Propias de la marca | Comunes | Comunes |
| Pestaña del navegador | Nombre e ícono de la marca | Nombre e ícono de la marca | Salud Plena |
| Señal de Salud Plena | Carrito y enlace para volver | Carrito y enlace para volver | Todo el sitio |

El panel revisa que los colores de cada marca se lean bien sobre su fondo. Si no hay contraste suficiente, avisa antes de publicar.

### De la landing al catálogo

- “Ver todos los productos” abre `/productos?marca=mi-marca`, ya filtrado y con los colores de la marca.
- Arriba aparece la etiqueta “Marca: Mi Marca ✕”. Al quitarla se ve el catálogo completo y vuelven los colores de Salud Plena.
- Si se filtran dos o más marcas a la vez, se usan los colores de Salud Plena.
- Los productos estrella se eligen y ordenan desde el panel.

### Cómo se agrega una marca nueva

1. Se crea en el panel: nombre, logo, colores, tipografía, textos y productos estrella.
2. Se revisa la vista previa y se publica una landing basada en la plantilla común.
3. Si se quiere un diseño totalmente distinto, se programa un componente propio para esa marca. Se carga solo en su landing, así que no hace más pesado el resto del sitio.

La primera marca usa el diseño propio. La plantilla común se prepara al mismo tiempo, para que la segunda marca no dependa de programar.

## Carrito, pedidos, WhatsApp y QR

La web registra la solicitud y WhatsApp cierra la venta. No existe una integración automática con WhatsApp ni con el banco en V1. El cliente no necesita una cuenta. Puede continuar como invitado o, voluntariamente, iniciar sesión o registrarse. El flujo comercial y los precios son idénticos en ambas modalidades.

### Modalidades de compra y cuenta de cliente

| Capacidad | Invitado | Cliente autenticado con correo verificado |
| --- | --- | --- |
| Explorar, buscar, ver precios y usar carrito | Sí | Sí |
| Crear pedido, contactar WhatsApp y pagar QR | Sí | Sí |
| Consultar/aceptar pedido | Enlace privado con token | Historial propio o enlace privado vigente |
| Guardar perfil y direcciones | No | Sí, opcional |
| Historial de pedidos vinculados | No | Sí, paginado |
| Repetir compra | Añadir productos manualmente | Acción «Volver a comprar» que reconstruye el carrito con precios actuales |
| Favoritos y fidelización | No | V2 y V3, respectivamente |

En `/checkout` se muestran «Continuar como invitado» como acción directa destacada y «Iniciar sesión / Crear cuenta» como alternativa. No se exige correo electrónico al invitado; la ciudad es necesaria para el pedido y los demás datos de contacto se solicitan cuando sean necesarios para atenderlo. El carrito no se pierde al iniciar sesión, registrarse o volver de la verificación de correo. El formulario no crea cuentas implícitamente ni obliga a consentir comunicaciones comerciales. Una cuenta pendiente de verificación nunca impide comprar como invitado.

El registro solicita nombre, correo y contraseña; el teléfono y las direcciones pueden añadirse voluntariamente. Se envía un enlace de verificación por correo. Tras verificar, el cliente puede iniciar sesión mediante sus credenciales; no es necesario pasar por registro nuevamente en futuras compras. «Mi cuenta» permite actualizar perfil, gestionar direcciones, cambiar contraseña, cerrar sesión y revisar pedidos. No se guardan datos bancarios ni comprobantes en la cuenta.

Los pedidos anteriores como invitado permanecen accesibles mediante su enlace privado; no se vinculan por coincidencia de nombre, teléfono o correo, ni por introducir la referencia visible. La vinculación retroactiva queda fuera de V1; si se implementa en V2, requerirá una sesión verificada y prueba de posesión del acceso privado, con confirmación explícita y auditoría. No crear cuentas automáticamente tras una venta.

### Flujo de compra

1. El cliente añade productos al carrito o pulsa «Comprar ahora» (este último inicia una solicitud para el producto seleccionado, sin perder el carrito existente).
2. El frontend conserva el carrito en `localStorage` con signals, solo en navegador y sin información sensible. El cliente indica cantidades y ciudad; nombre y teléfono pueden registrarse opcionalmente durante la atención comercial. Si usa su cuenta, el cliente puede seleccionar datos guardados o introducir otros para ese pedido; nunca se impone guardar una dirección.
3. El cliente elige continuar como invitado o usar su sesión de cliente verificada; no se le obliga a autenticarse. El backend valida identificadores, publicación, disponibilidad y cantidades, recalcula precios y devuelve las diferencias antes de confirmar si algún importe cambió. Se informa si un producto está a pedido.
4. Se registra una solicitud con referencia visible única, token privado aleatorio y precios históricos. Si selecciona modalidad ACCOUNT, se asigna `customer_id` exclusivamente desde la identidad de cliente autenticada y verificada; si selecciona GUEST, queda NULL incluso si hay una sesión de cliente activa. El DTO nunca acepta un ID de cliente proporcionado por el navegador. El estado inicial es `PENDING_CONFIRMATION`. La operación acepta una clave de idempotencia para evitar duplicados.
5. Se ofrece un botón explícito de apertura de WhatsApp con el mensaje y la referencia. Abrir el enlace no significa que el cliente haya enviado el mensaje.
6. El vendedor busca la referencia, verifica disponibilidad y propone el costo de envío y total final. Se registra una cotización final versionada y el pedido pasa a `PENDING_ACCEPTANCE`. El cliente acepta explícitamente la revisión vigente en la página privada del pedido antes de pagar.
7. Solo tras la aceptación de la cotización vigente, el pedido pasa a `CONFIRMED` y se habilita el QR en la página privada del pedido. El QR es fijo y no lleva importe; la página muestra el monto definitivo que debe introducirse en la aplicación bancaria.
8. El cliente envía el comprobante por WhatsApp. El vendedor verifica el abono en el banco y registra el pago manualmente en el panel; la web no guarda el archivo del comprobante en V1.
9. El vendedor registra el envío o entrega y cierra el pedido.

```mermaid
flowchart TD
  A[Carrito o Comprar ahora] --> M{Modalidad de compra}
  M --> GUEST[Continuar como invitado]
  M --> ACCOUNT[Usar cuenta voluntaria]
  GUEST --> B[Validación y recálculo en API]
  ACCOUNT --> B
  B --> C[Solicitud con referencia y token]
  C --> D[Continuar por WhatsApp]
  D --> E[Vendedor confirma disponibilidad y total]
  E --> EA[Cliente acepta cotización final]
  EA --> F[Mostrar QR en página privada]
  F --> G[Comprobante por WhatsApp]
  G --> H[Verificar pago manualmente]
  H --> I[Entrega]
```

### Mensaje de ejemplo

```text
Hola, quiero hacer este pedido en Salud Plena:
Ref: SP-7K2Q8
• 2 × Producto A (Marca 1): Bs 150 c/u = Bs 300
• 1 × Producto B (Marca 1): Bs 90
Subtotal estimado: Bs 390
Ciudad: La Paz
¿Me confirman disponibilidad y costo de envío?
```

### Estados del pedido y del pago

| Estado | Significado | Transiciones permitidas |
| --- | --- | --- |
| `PENDING_CONFIRMATION` | Solicitud registrada, no confirmada | `PENDING_ACCEPTANCE`, `CANCELLED`, `EXPIRED` |
| `PENDING_ACCEPTANCE` | Cotización final ofrecida, pendiente de aceptación | `CONFIRMED`, `CANCELLED`, `EXPIRED` |
| `CONFIRMED` | Disponibilidad y total acordados | `PAID`, `CANCELLED`, `EXPIRED` |
| `PAID` | Abono verificado | `SHIPPED`, `DELIVERED` (retiro o entrega directa) |
| `SHIPPED` | Enviado al cliente | `DELIVERED` |
| `DELIVERED` | Entrega registrada | Terminal para entrega; permite la operación especial de devolución completa |
| `REFUNDED` | Reembolso completo verificado | Terminal |
| `CANCELLED` | Cancelación previa al pago | Terminal |
| `EXPIRED` | Solicitud vencida sin pago | Terminal |

El estado de pago se registra por separado (`PENDING`, `VERIFIED`, `REFUNDED`). En V1 se admite un pago completo y, si es necesario, una devolución completa manual; pagos parciales, contracargos y múltiples abonos quedan fuera del alcance. El pedido pagado no se cancela: la devolución registra monto, referencia, motivo, operador y fecha y pasa a `REFUNDED` desde `PAID`, `SHIPPED` o `DELIVERED`, sin eliminar historial. La devolución no ejecuta una transferencia bancaria desde la web.

La cotización inicial es estimativa. Toda propuesta del vendedor genera una revisión de cotización con líneas, subtotal, envío, total, vencimiento y QR asociado. La aceptación indica el número de revisión; si cambió, se devuelve 409 y se solicita revisar el importe. Mientras esté pendiente, no se entrega imagen ni URL del QR. Un cambio posterior a la aceptación pero anterior a un pago requiere invalidar la cotización, registrar motivo y regresar a `PENDING_ACCEPTANCE`. Tras recibir un posible abono, primero se concilia; no se modifica el total ni se vence automáticamente el pedido si existe una verificación en curso. No se cambia una cotización pagada.

### Reglas explícitas

- La API es la única fuente de verdad de precios, subtotales, envío y total. No acepta importes calculados por el cliente como definitivos.
- La disponibilidad `OUT_OF_STOCK` bloquea la creación de pedidos para ese producto, aunque puede permanecer visible. `ON_REQUEST` permite solicitar confirmación.
- Si el servidor falla, se ofrece WhatsApp como **consulta sin pedido registrado**, nunca con una referencia inventada. No se pierde el carrito.
- Los cambios de estado son operaciones transaccionales, autorizadas y auditadas. Se evita la concurrencia conflictiva mediante control de versión optimista.
- Una solicitud no se marca como enviada o pagada por abrir WhatsApp ni por mostrar el QR. La verificación del banco es manual.
- La referencia corta sirve para buscar en el panel; el cliente autenticado accede también a sus propios pedidos por identidad y titularidad. El token privado de 256 bits generado criptográficamente permite consultar el pedido sin login. Se almacena su hash, se excluye de logs y analítica, se limita su vigencia y se puede revocar/regenerar. Las páginas y respuestas privadas se sirven con `Cache-Control: no-store`, `Referrer-Policy: no-referrer` y `noindex`.
- El QR se configura centralmente, no por marca. Los cambios requieren permiso sensible, reautenticación y auditoría. El QR que corresponde a una cotización se conserva asociado a su revisión; cualquier cambio que afecte una cotización vigente exige invalidarla y solicitar una nueva aceptación antes de pagar. Las imágenes bancarias no se sirven desde el área pública.
- Se registra subtotal, costo de envío y total en BOB (Bs), y se conserva la información comercial histórica del pedido.

## Tecnologías y versiones

Stack objetivo para un proyecto nuevo, con referencia al 17/12/2026. Se eligen versiones estables conocidas, no necesariamente la última disponible. No se mezclan ramas incompatibles ni se actualizan dependencias sin aprobación.

### Frontend

| Tecnología | Versión objetivo | Uso |
| --- | --- | --- |
| Angular framework | **22.3.0** | Standalone components, signals, lazy loading, routing e hidratación |
| Angular CLI, build y SSR | **22.3.0** | Workspace, compilación y servidor de renderizado |
| Angular CDK | 22.x, patch compatible a fijar en F1 | Primitivas accesibles, overlays y componentes compartidos |
| Node.js | **24.24.0 LTS** | Desarrollo, build y ejecución SSR |
| TypeScript | **6.0.x** (>=6.0.0 y <6.1.0) | Modo strict; patch a fijar en F1 |
| RxJS | **7.8.2** | HTTP y flujos asíncronos cuando corresponde |
| Tailwind CSS | **4.3.5** | Estilos y design tokens, con PostCSS compatible |
| npm | Versión incluida/compatible con Node 24.24.0, fijar exacta en F1 | Gestor único; `package-lock.json` y `npm ci` |
| Vitest | Versión compatible con el builder Angular 22.3.0, fijar en F1 | Pruebas unitarias y componentes |
| Playwright Test | **1.66.0** | E2E en Chromium, Firefox y WebKit |

Angular 22 requiere Node 22.22.3+, 24.15.0+ dentro de la rama 24 o 26 compatible; TypeScript debe estar en la rama 6.0. Se fija Node 24 LTS y se conservan todos los paquetes Angular de framework y tooling en revisiones compatibles.

### Backend y datos

| Tecnología | Versión objetivo | Uso |
| --- | --- | --- |
| Java | **25 LTS, Eclipse Temurin 25.0.5.1+2** | Compilación y runtime |
| Spring Boot | **4.2.0 GA** | Monolito modular, starters, configuración y Actuator |
| Spring Framework | 7.1.x, gestionada por BOM de Boot | MVC, DI, transacciones y validación |
| Spring Security | **7.2.0**, gestionada por BOM | Sesiones, autorización y CSRF |
| Spring Data JPA | Versión gestionada por BOM de Boot 4.2.0 | Persistencia |
| Hibernate ORM | **7.4.15.Final**, gestionada por BOM | ORM y control de versión |
| PostgreSQL | **18.7** | Datos, consultas, integridad y búsqueda |
| JDBC PostgreSQL | Versión gestionada por BOM de Boot | Conexión y pooling HikariCP |
| Flyway | **12.11.0**, gestionada por BOM | Migraciones; incluir módulo PostgreSQL |
| Spring Session JDBC | **4.2.0**, gestionada por BOM | Sesiones de personal y clientes en PostgreSQL |
| Maven | **3.9.15** mediante Maven Wrapper | Build reproducible |
| Spring Boot Mail / Jakarta Mail | Versiones gestionadas por BOM de Boot | Verificación de correo y recuperación de acceso por SMTP; validar en F1 |
| OpenAPI | **3.1** | Contrato API REST |
| springdoc-openapi | **3.2.1**, compatibilidad declarada con Boot 4.2 | Generación de OpenAPI y Swagger UI |
| Apache POI | **6.0.1** (`poi-ooxml`) | Importación/exportación XLSX |
| JUnit Jupiter | Versión gestionada por BOM de Boot | Pruebas unitarias e integración |
| Testcontainers | **2.0.5**, gestionada por BOM | PostgreSQL real en pruebas |

Se emplea Spring MVC, no WebFlux. Se evita imponer versiones manuales sobre dependencias administradas por el BOM `spring-boot-dependencies` (incluidas Spring Data, Jackson, JDBC, HikariCP y JUnit). Spring Boot 4.2.0 tiene publicación oficial y documentación estable verificadas; antes de iniciar F1 se revisará si 4.2.1 u otro parche GA de la misma rama ya está publicado y validado, y se actualizará la matriz de forma explícita.

### Infraestructura, imágenes y calidad

| Tecnología | Versión objetivo | Uso |
| --- | --- | --- |
| Ubuntu Server | **24.04 LTS** | VPS Linux recomendado |
| Docker Engine | **29.x** | Contenedores; patch a fijar en F1 |
| Docker Compose | Plugin estable compatible con Engine, versión exacta a fijar en F1 | Orquestación de un único servidor |
| Caddy | **2.11.9** | HTTPS y proxy inverso |
| Cloudflare | Servicio gestionado, sin versión local | DNS, CDN y protección básica |
| SMTP transaccional | Servicio externo a seleccionar; sin versión local | Enlaces de verificación y recuperación; credenciales por secretos |
| Capturador SMTP local | Imagen estable y digest por fijar en F1 | Correo de desarrollo/testing sin entregas reales |
| libvips + libheif | Ramas estables compatibles con WebP/AVIF; versiones exactas de paquetes de imagen en F1 | Procesamiento de imágenes aislado mediante adaptador |
| GitHub Actions | SHA inmutable de cada acción | CI/CD |
| Lighthouse | Versión estable fijada en el lockfile o CI | SEO, rendimiento y accesibilidad |

### Control de versiones y criterio de cierre

- Los números concretos son una línea base propuesta; no constituyen una instalación ni una prueba de integración ya ejecutada. Las filas con `x`, BOM o «a fijar» tienen resolución pendiente, no versiones inventadas. No se inicia el desarrollo funcional hasta congelarlas en `TECH_STACK.md` con la salida de `mvn help:effective-pom`, `mvn dependency:tree`, `npm ls`, `node --version`, `docker version` y `docker compose version`.
- Usar Maven Wrapper, `package-lock.json`, `.node-version` y etiquetas de imágenes exactas más digest en producción. Prohibir `latest`, snapshots y prereleases en producción. No fijar un digest que no se haya consultado en el registro.
- En F1, ejecutar instalación limpia, compilación Java/Angular, prueba SSR, arranque PostgreSQL + Flyway, lectura XLSX y pruebas de generación WebP/AVIF. Registrar incompatibilidades y ajustar solo mediante aprobación.
- Antes de desplegar, revisar parches y avisos de seguridad. No se reutilizarán dependencias del proyecto anterior sin auditar su compatibilidad.

### Arquitectura

La API sigue un **monolito modular con principios de arquitectura hexagonal simplificada**: una sola aplicación dividida en módulos, con interfaces en fronteras externas cuando aporten valor. No hay carpetas `in`, `out`, `input` ni `output` obligatorias, ni microservicios.

```
saludplena/
├── marcas/
├── catalogo/
│   ├── Producto.java             datos y reglas del producto
│   ├── ProductoService.java      lo que se puede hacer con él
│   ├── ProductoController.java   API
│   └── ProductoRepository.java   base de datos
├── pedidos/
├── importacion/                  carga desde Excel
├── respaldos/
├── contenido/                    textos y ajustes del sitio
├── usuarios/                     personal administrativo
├── clientes/                     cuentas, perfiles, direcciones y verificación
├── notificaciones/               correo transaccional y reintentos
├── seguridad/                    autenticación, roles y permisos
├── medios/                       procesamiento y almacenamiento de imágenes
├── auditoria/                    operaciones sensibles
├── integraciones/                WhatsApp, QR, Excel, archivos
└── compartido/
```

Cuatro acuerdos bastan para mantenerlo desacoplado:

1. Cada módulo es una carpeta por funcionalidad; puede tener subpaquetes internos cuando su tamaño lo justifique.
2. Un módulo usa el servicio de otro, nunca sus tablas.
3. Las reglas de negocio van en la entidad o en el servicio, no en el controlador.
4. Solo se crea una interfaz si hay algo externo detrás. Lo demás se escribe directo.

| Interfaz | Hoy | Mañana, sin tocar el resto |
| --- | --- | --- |
| `CanalDePedido` | Enlace de WhatsApp | API de WhatsApp o correo |
| `MedioDePago` | QR fijo | Pasarela de pago |
| `LectorDeCatalogo` | Excel | CSV o sistema de una marca |
| `AlmacenDeArchivos` | Carpeta del servidor | Almacenamiento en la nube |

La tienda y el panel son dos aplicaciones Angular en el mismo repositorio. Comparten modelos y componentes, pero el cliente nunca descarga el código del panel.

### Repositorio y despliegue

```text
salud-plena/
├── backend/
├── frontend/
│   └── projects/{storefront,admin,shared}/
├── infrastructure/{caddy,backup,scripts}/
├── docs/
├── .agents/skills/
├── .claude/skills/
├── .github/workflows/
├── compose.yaml
├── compose.dev.yaml
├── compose.prod.yaml
├── .env.example
├── AGENTS.md
├── CLAUDE.md
├── PLANS.md
└── README.md
```

La tienda usa SSR híbrido, el panel usa CSR y el backend es la única API. Caddy enruta `/api/` al backend, `/admin/` a la SPA administrativa, `/media/` a derivados públicos y el resto al servidor Angular SSR. Solo el proxy queda expuesto a internet; PostgreSQL y servicios internos permanecen en redes privadas de Docker. El panel y la API comparten esquema, host y puerto HTTPS para simplificar cookies y CSRF.

Se usan nombres técnicos en inglés para clases, tablas y endpoints; el árbol ilustrativo anterior muestra los módulos conceptuales en español. La interfaz se presenta en español (Bolivia). No se agrega una segunda arquitectura alternativa a este plan.

## Infraestructura Docker: desarrollo, pruebas y producción

**Todo el proyecto se ejecuta en contenedores desde F1.** El equipo anfitrión necesita Git y Docker con su plugin Compose; Java, Maven, Node, npm, PostgreSQL y herramientas de pruebas se ejecutan en sus imágenes de desarrollo o CI. Docker Desktop con WSL2 es una opción para Windows, y Docker Engine + Compose para Linux/Proxmox/VPS. No se requieren instalaciones manuales del stack en el host. Las Skills y los agentes de programación se ejecutan en su propio entorno, no en los servicios productivos.

### Topología y servicios

| Servicio Compose | Responsabilidad | Puerto interno orientativo | Exposición |
| --- | --- | --- | --- |
| `gateway` | Caddy, TLS, routing, estáticos públicos seleccionados | 80/443 | Único servicio público en prod |
| `storefront` | Angular con Node SSR en producción; dev server en desarrollo | 4000 prod / 4200 dev | Solo red frontend |
| `admin` | Angular CSR; dev server o servidor estático mínimo con fallback SPA | 8080 prod / 4201 dev | Solo red frontend |
| `backend` | Spring Boot REST, sesiones, catálogo, pedidos, procesamiento de medios | 8080 | Solo redes internas |
| `db` | PostgreSQL 18 | 5432 | Solo red de datos; sin puerto público |
| `migration` | Ejecución Flyway de una sola vez con credenciales de DDL, usando la misma revisión backend o imagen Flyway compatible | — | Perfil/job de despliegue |
| `maildev` | Capturador SMTP con buzón local para desarrollo/tests; jamás envía a clientes reales | SMTP y UI según imagen fijada | Perfil dev/test, UI solo loopback |
| `adminer` | Diagnóstico local de DB, nunca producción | 8080 | Perfil tools, bind 127.0.0.1:8081 |
| `backup` | Job de respaldo y verificación; se invoca desde scheduler del host | — | Perfil ops, sin publicación de puerto |
| `restore` | Job de recuperación operado de forma controlada | — | Perfil ops, no permanente |
| `e2e` | Playwright y prueba de rutas SSR en contenedor | — | Perfil test |

```mermaid
flowchart TD
  C[Cliente / Administrador] --> CF[Cloudflare]
  CF --> GW[Caddy gateway]
  GW --> SF[Angular SSR]
  GW --> AD[Angular Admin CSR]
  GW --> API[Spring Boot REST]
  SF --> API
  API --> DB[(PostgreSQL 18)]
  API --> MED[(Volumen de imágenes)]
  GW -. lectura solo de derivados públicos .-> MED
  B[Job backup] --> DB
  B --> MED
  B --> EXT[Destino externo cifrado]
```

- Redes Compose: `edge` para gateway; `app` para gateway, storefront, admin y backend; `data` interna para backend, db, migration y jobs autorizados. El backend es la única puerta de acceso a los datos de negocio; los jobs operativos no constituyen microservicios.
- SSR usa una URL interna como `http://backend:8080` para datos públicos seleccionados; el navegador utiliza rutas relativas `/api/v1/...`. No trasladar cookies administrativas ni tokens del pedido a las llamadas SSR públicas. No incluir datos privados en TransferState.
- Caddy conserva prefijo `/api/`, resuelve `/admin/` con base href y fallback correcto, y sirve medios públicos únicamente desde un subdirectorio publicado montado solo-lectura. QR y originales privados quedan fuera de ese árbol y se entregan exclusivamente por backend con autorización.
- Desarrollo usa el mismo origen con gateway local; probar cookies Secure/CSRF mediante HTTPS local confiable. Si se permite HTTP local, desactivar Secure solo mediante perfil dev explícito, nunca en staging/prod.
- No se necesita Docker-in-Docker para la aplicación. Los tests con Testcontainers se ejecutan en un runner aislado con acceso controlado al daemon o con una DB de prueba Compose desechable; jamás montar el socket Docker en backend, admin, storefront ni jobs accesibles desde la web.

### Archivos, comandos y paridad de entornos

| Archivo | Función |
| --- | --- |
| `compose.yaml` | Servicios, redes, volúmenes, healthchecks y contratos comunes |
| `compose.dev.yaml` | Targets dev, bind mounts de código, caches y hot reload |
| `compose.prod.yaml` | Imágenes inmutables, límites, restart, TLS y secretos |
| `compose.test.yaml` | DB/volúmenes aislados, fixtures y runner de tests |
| `compose.staging.yaml` | Adaptación productiva con dominio y datos de prueba |
| `backend/Dockerfile` | Targets dev, build y runtime Java sin herramientas de compilación en prod |
| `frontend/Dockerfile` | Targets dev, build, storefront-runtime y admin-runtime |
| `infrastructure/caddy/Caddyfile.{dev,prod}` | Proxy y rutas específicas del entorno |
| `.env.example`, `.dockerignore` | Variables de ejemplo no secretas y contexto de build limpio |
| `scripts/dev-up`, `scripts/test`, `scripts/deploy`, `scripts/backup`, `scripts/restore` | Operaciones documentadas; wrapper PowerShell o instrucciones WSL2 |

Comandos objetivo (se implementan y verifican en F1; no son archivos ya creados):

```bash
docker compose -p saludplena-dev -f compose.yaml -f compose.dev.yaml config --quiet
docker compose -p saludplena-dev -f compose.yaml -f compose.dev.yaml up -d --build --wait
docker compose -p saludplena-dev -f compose.yaml -f compose.dev.yaml logs -f backend
docker compose -p saludplena-test -f compose.yaml -f compose.test.yaml --profile test run --rm e2e
docker compose -p saludplena-prod -f compose.yaml -f compose.prod.yaml config --quiet
```

El script de pruebas prepara DB desechable, migra, espera la disponibilidad de la aplicación, carga fixtures, ejecuta tests y conserva el reporte; el comando e2e mostrado supone ese entorno previamente inicializado. El despliegue no es un build desde el VPS: obtiene imágenes del registro fijadas por digest, ejecuta migración y smoke tests siguiendo la estrategia de release. Staging usa otro nombre de proyecto, volúmenes, secretos, DNS y datos sintéticos; nunca apunta a la DB productiva.

### Volúmenes y almacenamiento

| Volumen | Montaje / propietario | Observaciones |
| --- | --- | --- |
| `pg_data` | `/var/lib/postgresql` en DB oficial 18 | PGDATA por defecto `/var/lib/postgresql/18/docker`; no reutilizar la antigua ruta de PG 17 |
| `media_data` | `/app/media` en backend | Originales/privados separados de derivados públicos; gateway solo lectura de estos últimos |
| `backup_data` | Directorio de trabajo de jobs | Temporal o retención local limitada, copia externa obligatoria |
| `caddy_data` / `caddy_config` | `/data` y `/config` | Certificados/configuración persistentes |
| `maven_cache`, `node_modules_cache` | Solo dev/CI | Caché regenerable y no contiene datos de negocio |

PostgreSQL 18 modificó su estructura de volumen en la imagen oficial. Fuente: https://github.com/docker-library/postgres/blob/master/18/trixie/Dockerfile. Migrar una versión mayor requiere procedimiento de actualización y respaldo, no simplemente cambiar una etiqueta usando el volumen existente. Evitar comandos destructivos como `docker compose down -v` o `docker system prune --volumes` en datos persistentes. El script de limpieza de test comprueba el nombre del proyecto y solo elimina volúmenes desechables propios.

### Build, runtime y seguridad operativa

- Dockerfiles multistage, imágenes base explícitas verificadas, usuarios sin root donde sea compatible, sin privileged, sin montar secretos en capas, sistema de archivos de solo-lectura donde sea viable y tmpfs para temporales. En producción no hay bind mounts de código, dev server ni dependencias de prueba.
- `healthcheck` real: PostgreSQL con pg_isready; backend con readiness interna; storefront/admin con rutas de verificación. La dependencia healthy ordena el inicio, pero no reemplaza reintentos con backoff; no reportar readiness antes de validar DB y migraciones. Readiness y liveness independientes y no exponen detalles sensibles.
- Credenciales por archivos/secrets o gestor seguro; `.env` local protegido y nunca en Git. Separar usuario migrador con DDL y usuario runtime con DML mínimo; deshabilitar Flyway automático en runtime cuando el job migration sea el responsable. No crear extensiones con credenciales de la aplicación.
- Logging estructurado a stdout con request ID; limitar tamaño y retención del driver. Redactar datos de pedido, tokens, cookies, cabeceras y credenciales en Caddy, Spring, Node, CDN y observabilidad; no loguear URLs privadas completas.
- Definir límites CPU/RAM por contenedor y revisar con `docker stats`. Para un VPS inicial de bajo tráfico, punto de partida estimativo: 4 vCPU, 8 GB RAM, SSD 80–100 GB (ajustar por imágenes/respaldos y carga medida). No es una capacidad garantizada; mantener margen de disco, memoria y alertas.
- Cloudflare en TLS Full (strict) con certificado válido en el origen; desactivar cache para rutas privadas y evitar confianza en encabezados de proxy de clientes externos. No abrir 5432, Actuator, Adminer ni interfaces administrativas de infraestructura a internet.

### CI/CD, migraciones y entrega

1. Pull request: validar Compose, wrapper Maven, lockfiles, lint, pruebas unitarias, integración real con PostgreSQL, OpenAPI y build de cada imagen; escanear dependencias, secretos e imágenes. Rechazar fallos e incompatibilidades.
2. Main: publicar imágenes identificadas por versión + SHA; crear manifiesto release con digests, versiones, migraciones y compatibilidad de restauración. Conservar imagen anterior.
3. Staging: levantar revisión exacta, migrar, ejecutar E2E y pruebas de recuperación. Producción exige aprobación explícita.
4. Producción: verificar espacio y backup externo recuperable, activar mantenimiento si una migración lo exige, ejecutar job migration una vez, desplegar frontend/backend compatibles y esperar readiness. Probar catálogo SSR, login, roles, pedido de prueba controlado y medios. Registrar release.
5. Rollback: volver a imágenes anteriores solo si el esquema sigue siendo compatible. Para cambios destructivos, aplicar estrategia expand/contract en releases distintas; no usar Flyway clean ni asumir que revertir código revierte DB. Restaurar desde respaldo bajo procedimiento aprobado cuando no exista recuperación hacia adelante.

### Respaldo, recuperación y operación

- El job backup usa pg_dump en formato custom más manifiesto SHA-256, versión de esquema, revisión de aplicación y archivos originales/derivados necesarios; coordinar ventana de solo lectura o mecanismo probado de consistencia con medios inmutables. No copiar en caliente los ficheros físicos de PG como sustituto de pg_dump.
- Respaldo programado con systemd timer/cron del host que invoca el job Docker (no daemon privilegiado). Panel puede solicitar/listar/descargar jobs autorizados; un ejecutor de operaciones separado consume solicitudes acotadas de respaldo. Restauración solicitada desde panel requiere confirmación del operador de infraestructura: job independiente, modo mantenimiento, verificación del ZIP, restauración primero en entorno aislado y respaldo previo. Backend no obtiene permisos de DDL, Docker socket ni shell arbitraria.
- Copia externa cifrada y prueba periódica de recuperación. Objetivos iniciales propuestos: RPO 24 h y RTO 2 h, no garantizados hasta realizar simulacro. Alertas por backup fallido, espacio bajo, errores 5xx, readiness y certificados.
- Runbook para fallas de DB, disco lleno, caída SSR, rotación de QR/secreto, rollback, restauración y renovación de dominio/TLS. Un solo VPS sigue siendo un único punto de fallo; no se promete alta disponibilidad en V1.

### Correo transaccional dockerizado (V1)

- El backend envía correos mediante un adaptador SMTP. Desarrollo y testing usan el contenedor `maildev` en una red autorizada para backend, con UI ligada solo al loopback; staging usa capturador aislado o destinatarios de prueba explícitamente permitidos; producción usa proveedor SMTP autenticado y TLS. En producción se habilita únicamente la salida necesaria hacia el SMTP elegido y se comprueba conectividad sin exponer puertos de correo entrantes. No se requiere un microservicio ni alojar un servidor de correo público en el VPS.
- URL pública base configurada y validada, remitente autorizado, configuración DNS del proveedor (SPF/DKIM/DMARC según corresponda), credenciales mediante secretos y logs sin enlaces/token.
- Persistir trabajos de envío/reintento en PostgreSQL mediante outbox transaccional y un trabajador programado del monolito. No almacenar el token en texto plano; el contenido temporal necesario de outbox se cifra y purga tras completar o expirar. Límite de reintentos y estado de error observable sin divulgar el destinatario.
- Las solicitudes de verificación y reset responden de forma genérica, admiten reenvío limitado y no revelan existencia de cuenta. Si el correo falla, se informa al cliente de la posibilidad de reintentar; comprar como invitado y los pedidos existentes no dependen del SMTP. En F1 elegir proveedor e imagen de pruebas, validar resolución DNS/TLS y fijar versiones/digests; en F2 comprobar el flujo con correos capturados.


## Modelado de datos y panel

Se define el modelo relacional antes de iniciar los CRUD. Toda entidad de negocio usa identificadores UUID internos, salvo catálogos de códigos cuando corresponda. Las claves comerciales (slug, SKU, referencia) son independientes del identificador interno.

### Modelo lógico inicial

| Tabla | Campos principales y restricciones |
| --- | --- |
| `brands` | id, name, slug único, description, logo_asset_id, landing_template, status, timestamps |
| `brand_themes` | brand_id PK/FK, primary_color, secondary_color, accent_color, background_color, text_color, font_family, border_radius, favicon_asset_id |
| `brand_sections` | id, brand_id, section_type, contenido estructurado validado, sort_order, enabled |
| `brand_featured_products` | brand_id, product_id, sort_order; PK compuesta, el producto pertenece a la marca |
| `categories` | id, name, slug único, parent_id opcional, sort_order, status |
| `wellness_goals` | id, name, slug único, icon, sort_order, status |
| `products` | id, brand_id, category_id, sku, slug global único, name, price, currency, presentation, net_content, description, ingredients, directions, warnings, allergens, publication_status, availability, version; UNIQUE(brand_id, sku) |
| `product_wellness_goals` | product_id, wellness_goal_id; PK compuesta N:M |
| `media_assets` | id, storage_key único, mime_type, width, height, size_bytes, checksum, alt_text, status |
| `media_variants` | id, asset_id, format, width, height, storage_key único, size_bytes; UNIQUE(asset_id, format, width, height) |
| `product_images` | product_id, asset_id, sort_order, is_primary, alt_text; máximo una imagen principal por producto |
| `customers` | id UUID, name, email normalizado único, password_hash, email_verified_at, phone opcional, status (PENDING_VERIFICATION/ACTIVE/DISABLED), auth_version, timestamps; sin role_id |
| `customer_addresses` | id, customer_id FK, label, recipient, city, address_line, reference opcional, phone opcional, is_default, timestamps; máximo una predeterminada por cliente |
| `customer_action_tokens` | id, customer_id FK, purpose (VERIFY_EMAIL/RESET_PASSWORD), token_hash único, expires_at, consumed_at, created_at |
| `notification_outbox` | id, customer_id, template, payload_ciphertext temporal, status, attempt_count, next_attempt_at, expires_at; idempotencia por evento |
| `orders` | id, customer_id nullable FK, delivery_address_snapshot opcional, reference única, access_token_hash único, token_expires_at, status, city, contact_name/phone opcionales, subtotal, shipping_amount nullable hasta confirmación, total, currency, note, qr_asset_id, confirmed_at, version |
| `order_quotes` | id, order_id, revision, subtotal, shipping_amount, total, currency, qr_asset_id, status, expires_at, accepted_at; UNIQUE(order_id, revision) |
| `order_quote_items` | quote_id, product_id, quantity, unit_price, line_total y snapshots; cada revisión es inmutable |
| `order_idempotency` | key_hash único, request_hash, order_id, response_ciphertext temporal, expires_at |
| `order_items` | id, order_id, product_id o bundle_id (V2), sku_snapshot, product_name_snapshot, brand_name_snapshot, quantity, unit_price, line_total; snapshots inmutables tras confirmar |
| `order_status_history` | id, order_id, from_status, to_status, actor_type (ADMIN/CUSTOMER/GUEST/SYSTEM), actor_id nullable según tipo, reason, created_at |
| `payments` | id, order_id, kind (PAYMENT/REFUND), status, amount, currency, bank_reference opcional, verified_by, verified_at, note |
| `users` | id, username/email únicos normalizados, password_hash, role_id, enabled, must_change_password, auth_version, timestamps |
| `roles` | id, name único, description, protected, enabled |
| `permissions` | id, code único, module, action, description; catálogo controlado por código/migración |
| `role_permissions` | role_id, permission_id; PK compuesta N:M |
| `audit_logs` | id, actor_type (ADMIN/CUSTOMER/GUEST/SYSTEM), actor_id nullable según tipo, action, resource_type/id, datos de cambio redactados, request_id, timestamp |
| `import_jobs` | id, created_by, status, checksum, row_counts, created_at, completed_at |
| `site_settings` | configuración central tipada: nombre, logo, WhatsApp, QR, horarios, redes, textos, SEO y dominio |
| `slug_redirects` | entity_type, old_path único, target_path, created_at |

La entidad `customers` existe desde V1 pero ningún visitante está obligado a tener una fila allí. `orders.customer_id` se permite NULL y utiliza FK a `customers`; no borrar pedidos en cascada al desactivar una cuenta. El contacto/ciudad y, si se selecciona, la dirección se guardan como snapshot del pedido, independientes de las ediciones del perfil. `customer_addresses` nunca se comparte entre cuentas. Los favoritos pueden añadirse en V2 con `customer_favorites(customer_id, product_id)`, PK compuesta. Los combos se detallan en la sección siguiente.

```mermaid
erDiagram
    BRANDS ||--|| BRAND_THEMES : define
    BRANDS ||--o{ PRODUCTS : agrupa
    CATEGORIES ||--o{ PRODUCTS : clasifica
    PRODUCTS ||--o{ PRODUCT_WELLNESS_GOALS : tiene
    WELLNESS_GOALS ||--o{ PRODUCT_WELLNESS_GOALS : clasifica
    PRODUCTS ||--o{ PRODUCT_IMAGES : contiene
    MEDIA_ASSETS ||--o{ PRODUCT_IMAGES : referencia
    MEDIA_ASSETS ||--o{ MEDIA_VARIANTS : genera
    CUSTOMERS o|--o{ ORDERS : realiza
    CUSTOMERS ||--o{ CUSTOMER_ADDRESSES : guarda
    CUSTOMERS ||--o{ CUSTOMER_ACTION_TOKENS : verifica
    CUSTOMERS ||--o{ NOTIFICATION_OUTBOX : notifica
    ORDERS ||--|{ ORDER_ITEMS : contiene
    ORDERS ||--o{ ORDER_QUOTES : propone
    ORDER_QUOTES ||--|{ ORDER_QUOTE_ITEMS : contiene
    ORDERS ||--o{ ORDER_IDEMPOTENCY : registra
    PRODUCTS ||--o{ ORDER_ITEMS : referencia
    ORDERS ||--o{ ORDER_STATUS_HISTORY : registra
    ORDERS ||--o{ PAYMENTS : registra
    ROLES ||--o{ USERS : asigna
    ROLES ||--o{ ROLE_PERMISSIONS : concede
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : define
```

### Integridad y reglas de persistencia

- **Precios e importes: `NUMERIC(12,2)` en PostgreSQL y `BigDecimal` en Java. Nunca `double` ni `float`.** Usar `scale=2`, validación de rango, cálculos decimales exactos y `RoundingMode.HALF_UP` cuando sea necesario; la API serializa dinero como string decimal y moneda `BOB`, evitando aritmética de punto flotante en TypeScript (usar centavos enteros si se necesita cálculo local).
- `quantity` entero positivo, `price >= 0`, `shipping_amount >= 0` cuando se define; `line_total = quantity × unit_price`; `total = subtotal + shipping_amount` cuando se confirma. Verificar límites y overflow antes de guardar.
- Publicación independiente de disponibilidad: `DRAFT`, `PUBLISHED`, `ARCHIVED`; disponibilidad `AVAILABLE`, `ON_REQUEST`, `OUT_OF_STOCK`. Un producto publicado puede estar agotado.
- No se elimina físicamente un producto vinculado a pedidos históricos. Se archiva y se conserva su snapshot. FKs con comportamiento explícito; nunca borrar en cascada un pedido por eliminar un producto.
- Indexar `orders(customer_id, created_at)` (paginación de historial) y ownership de direcciones. No reutilizar el ID de usuario administrativo como ID de cliente. Desactivación revoca sesiones, no elimina historial comercial; anonimización de datos personales según política de retención aprobada. Nunca almacenar contraseñas, tokens sin hash ni datos de tarjetas.

- Fechas como `TIMESTAMPTZ` en UTC; presentación en zona `America/La_Paz`. Migraciones Flyway versionadas, `ddl-auto=validate` en producción y prohibición de editar migraciones aplicadas.
- Índices para FKs, estado, slug, marca/categoría, búsqueda por referencia, fechas y consultas del catálogo. Búsqueda con `pg_trgm`, `unaccent` y, si procede, una columna normalizada mantenida de forma consistente. Validar índices mediante `EXPLAIN ANALYZE`.
- Usar DTO de entrada/salida, paginación y proyecciones; evitar serializar directamente entidades JPA y consultas N+1. El catálogo público nunca devuelve borradores ni datos administrativos.

### Pantallas del panel

| Pantalla | Alcance V1 |
| --- | --- |
| Inicio / dashboard | Solicitudes pendientes, ventas verificadas, productos publicados y accesos rápidos |
| Marcas | Datos, tema, landings, destacados, vista previa y publicación |
| Productos | CRUD, fotos, disponibilidad, publicar/archivar, filtros e importación/exportación |
| Categorías y bienestar | Catálogos configurables |
| Pedidos | Búsqueda, detalle, estados, verificación del pago e historial |
| Usuarios | Crear, editar, activar/desactivar, restablecer acceso y asignar rol administrativo |
| Clientes | Listado y detalle con permisos específicos, pedidos asociados y desactivación cuando corresponda; no mostrar hash ni permitir asignar rol administrativo |
| Roles y permisos | Crear roles personalizados y asignar permisos granulares |
| Ajustes | QR, WhatsApp, identidad, SEO y textos |
| Auditoría | Consultar operaciones y cambios sensibles según permisos |
| Respaldos | Crear y descargar, programación y restauración según sección correspondiente |

## Precisiones de dominio y contratos antes de implementar

| Tema | Decisión propuesta para V1 |
| --- | --- |
| Identidad de producto | SKU normalizado por marca, slug global único sin reutilización de rutas redirigidas. Un producto tiene una categoría principal y múltiples objetivos. No variantes de SKU/stock hasta fase posterior. |
| Catálogo | Búsqueda insensible a tildes y mayúsculas, paginación server-side y orden estable por identificador de desempate. Filtros combinados AND entre tipos y OR dentro del mismo tipo; probar URL compartida. |
| Publicación | Marca inactiva oculta productos y landing pública sin borrar pedidos. Archivar categoría con hijos o productos exige reasignar/validar relaciones. Publicación requiere foto principal válida y datos comerciales mínimos. |
| Carrito | Versión de esquema local, solo ID/tipo/cantidad, máximos configurados (propuesta 99 por línea y 30 líneas), recalcular siempre; confirmar el vaciado únicamente al registrar el pedido. |
| Cotización | Decimal exacto, moneda BOB, revisión y vencimiento; envío acordado separado de subtotal. Venta directa y carrito usan mismo caso de uso. |
| Idempotencia | El cliente genera clave aleatoria por intento y la reutiliza ante timeout. Misma clave/mismo contenido devuelve el resultado previo; distinto contenido devuelve 409. Guardar hash del payload y respuesta sensible cifrada por TTL corto; nunca almacenar token en texto plano. Tras expirar la recuperación, emitir nueva credencial mediante flujo autorizado. |
| Vigencias | Propuestas: cotización preliminar 15 min, solicitud 72 h, cotización final 24 h, acceso privado 7 días prorrogables por vendedor. Distinguir vigencia de acceso y estado del pedido. Pagados no expiran por job. |
| Pago | Una confirmación de abono exacto y una devolución completa máxima; edición de importe bloqueada tras pago. Reintentos idempotentes con restricción de unicidad e historial. |
| Dirección de entrega | Se acuerda por WhatsApp; ciudad necesaria y nota opcional para ambas modalidades. El cliente registrado puede seleccionar una de sus direcciones opcionales; copiar snapshot al pedido, nunca depender del registro editable. No exigir domicilio ni publicarlo. |
| Identidad del comprador | Invitado customer_id NULL, cliente verificado ID desde sesión. No asociar pedidos por coincidencia de contacto. Historial propio únicamente. |
| Repetir compra | Reconstruir carrito a partir de las líneas históricas usando productos vigentes; mostrar faltantes/cambios de precio, nunca recrear ni pagar automáticamente el pedido anterior. |
| Auditoría | Evento en la misma transacción para cambios de rol, precio, publicación, cotización, pago, ajustes y referencias QR. Apéndice protegido de modificaciones ordinarias. |
| Ajustes | Una configuración central de marca institucional, WhatsApp, QR, legales y datos SEO; cambios sensibles con confirmación y versiones. |
| Validación de acceso | Permisos consistentes también en importación/exportación y acciones masivas; poseer permiso de importación no concede permiso implícito de cambiar precios o publicar. |

El contrato OpenAPI detalla ejemplos de dinero como string decimal, DTO por operación, errores con `code`, `detail`, `fieldErrors`, `traceId` y reglas de paginación. Usar fechas ISO-8601 UTC; token de pedido en rutas privadas se redacta en todas las capas (considerar enlace fragmento + intercambio seguro como ADR antes de F6). Los tokens de sesión y copia de QR no aparecen en respuestas públicas, mensajes automáticos ni analítica.

### Diseño técnico y documentación mínima

Antes de cada módulo: definir casos de uso, entidad/estado, migración, API, permisos, pantalla y pruebas. Usar una matriz endpoint → caso de uso → permiso → test (incluye 401, 403, éxito, conflicto por versión y operaciones concurrentes). Mapear V1/V2 explícitamente en requisitos `REQ-...`. Documentar invariantes monetarias y de estado. Versionar ADR solo para decisiones relevantes (por ejemplo, autenticación, Docker/volúmenes, migraciones, storage, aceptación de cotización, importación y política de caché). No generar diez documentos duplicados.

## Combos de productos

Se incorpora desde ahora la capacidad de evolución hacia combos de una o varias marcas. La primera versión diseña el contrato y las extensiones del modelo; la gestión y venta de combos quedan en V2 para no retrasar el MVP.

- Un combo tiene nombre, slug, descripción, imágenes, composición, estado y precio. No es necesario duplicar productos existentes ni asignar una marca ficticia a un combo multimarca.
- Ejemplos comerciales: Combo Skin Care (productos de cuidado de la piel), Combo Bienestar, Combo Nutrición. La composición se configura desde el panel.
- `bundles`: id, sku, slug único, name, description, publication_status, pricing_mode (`SUM_OF_ITEMS` o `FIXED_PRICE`), fixed_price, version, timestamps.
- `bundle_items`: bundle_id, product_id, quantity; PK compuesta; cantidades positivas y al menos un componente para publicar.
- `bundle_images`: relación con `media_assets`, orden e imagen principal. `order_item_components`: snapshot de la composición, cantidades, nombre y marca de cada componente vendido.
- Un combo de una marca se puede destacar en su landing; uno multimarca usa la identidad de Salud Plena. No se admiten combos dentro de combos en V2.
- Si algún componente está agotado o no publicado, el combo no es comprable; si alguno está a pedido, el combo queda a pedido. Recalcular disponibilidad y precio en el servidor.
- El carrito admite líneas de producto o combo, con identificadores y DTO discriminados por tipo. Los importes y la composición confirmados no cambian por ediciones posteriores del combo.
- En V2 se amplía `order_items` con `bundle_id` y una restricción XOR para exigir exactamente una referencia de producto o combo. Los pedidos de V1 conservan su compatibilidad.
- El panel permite crear, editar, previsualizar y archivar combos con permisos `bundles.*`, y la tienda incluye `/combos` y `/combos/:combo`.

## Carga masiva desde Excel

El panel acepta un Excel con los productos y, aparte, un .zip con sus fotos. Nada se guarda hasta que revisas la vista previa y confirmas.

1. Descargas la plantilla desde el panel.
2. Subes el Excel completo y, si quieres, el .zip de fotos.
3. Ves cuántos productos son nuevos, cuáles se actualizan y qué filas tienen errores, con su motivo.
4. Confirmas. Las filas correctas se guardan y las que fallan quedan en un reporte descargable.

| Columna | Obligatoria | Ejemplo |
| --- | --- | --- |
| Marca | Sí | Mi Marca |
| Código | Sí | MM-001 |
| Nombre | Sí | Colágeno en polvo |
| Categoría | Sí | Suplementos |
| Precio (Bs) | Sí | 150 |
| Disponibilidad | Sí | Disponible, A pedido o Agotado |
| Presentación y contenido neto | No | Polvo, 300 g |
| Objetivos de bienestar | No | Piel; Articulaciones |
| Descripción, ingredientes, modo de uso y advertencias | No | Texto libre |
| Producto estrella | No | Sí o No |

- **Código y marca identifican al producto.** Si ya existe, se actualiza; si no, se crea.
- **Una celda vacía no borra nada**, y una carga nunca elimina productos.
- **Las fotos se nombran con el código:** `MM-001.jpg`, `MM-001-2.jpg`. La primera es la principal. Si dos marcas repiten un código, cada una sube su propio .zip.
- **Lo incompleto entra como borrador.** Sin foto o sin los campos comerciales obligatorios, el producto no se publica.
- **Las marcas y categorías deben existir antes.** Así un error de escritura no crea una marca nueva.
- **El catálogo también se exporta** en el mismo formato, para cambiar precios en Excel y volver a subirlo.

### Validaciones y trazabilidad

La previsualización crea un trabajo temporal de importación con checksum, filas y errores; no modifica el catálogo. Al confirmar, se revalidan los datos para evitar conflictos por modificaciones concurrentes. Se guarda cada fila válida en una transacción delimitada y se entrega reporte de las rechazadas. Registrar operador, cambios, resultados y fecha. Limitar tamaño de XLSX/ZIP, cantidad de filas y tamaño descomprimido; rechazar rutas relativas peligrosas, ZIP bombs, macros y tipos de archivo no permitidos. Las celdas de fórmulas no se ejecutan como código; se valida su uso y se protege la exportación contra inyección de fórmulas.

## Respaldos y mudanza

Un respaldo es un solo archivo .zip con la base de datos y todas las imágenes. Con ese archivo y la configuración, la aplicación se levanta igual en otro servidor.

| Qué | Dónde va |
| --- | --- |
| Base de datos completa: marcas, productos, pedidos y ajustes | En el .zip |
| Imágenes de productos, logos y QR | En el .zip |
| Fecha, versión de la aplicación y código de verificación | En el .zip |
| Claves y contraseñas del servidor | Aparte, en el archivo `.env`. Nunca en el .zip |
| Diseños propios de las landings | En el repositorio, con el código |

### Desde el panel

- Crear un respaldo con un botón y descargarlo.
- Respaldo automático cada noche. Se guardan los últimos 7 diarios y 4 semanales.
- Restaurar uno guardado o subir uno desde la computadora.
- Antes de restaurar se pide la contraseña, se crea un respaldo del estado actual y se solicita confirmación explícita. La ejecución real se realiza mediante el procedimiento separado de recuperación descrito en infraestructura; nunca por acceso del backend al socket de Docker.
- Solo el administrador protegido puede restaurar; crear, programar y descargar requieren permisos sensibles explícitos. El archivo incluye datos de clientes.

Los respaldos automáticos también deben copiarse fuera del servidor. Si solo viven ahí, se pierden junto con él.

### Pasar a otro servidor

1. Instalar Docker en el servidor nuevo.
2. Copiar el proyecto y el archivo `.env`.
3. Levantar la aplicación con un comando.
4. Restaurar el .zip.
5. Revisar que abran los productos y las fotos, y apuntar el dominio.

Un respaldo anterior solo se restaura en una versión compatible y validada con Flyway. Se prueba la recuperación primero en un entorno aislado. La restauración desde el panel es una operación administrativa protegida por reautenticación, permiso explícito, modo mantenimiento, verificación de integridad y respaldo previo; se ejecuta mediante un proceso de recuperación controlado, no mediante SQL arbitrario. Los respaldos se cifran en almacenamiento externo y se valida la consistencia entre base de datos e imágenes.

## Seguridad: autenticación, roles y permisos granulares

### Autenticación

Se utilizarán sesiones de Spring Security con cookies `HttpOnly`, `Secure` y protección CSRF, manteniendo tienda, panel y API bajo el mismo origen mediante Caddy. No se guardan JWT ni credenciales en `localStorage`.

- Spring Session JDBC conserva sesiones en PostgreSQL. Cookies host-only, `SameSite=Lax`, `Path=/` cuando sea necesario, sin `Domain` amplio; HTTPS obligatorio en producción.
- El token CSRF viaja mediante el mecanismo compatible con Angular y Spring Security (`XSRF-TOKEN` accesible a JS y cabecera `X-XSRF-TOKEN`, o endpoint explícito equivalente). La cookie de sesión nunca es accesible a JavaScript. Renovar CSRF tras login/logout; proteger también login, logout y mutaciones públicas donde corresponda.
- Contraseñas con `PasswordEncoder` delegante y BCrypt/Argon2id correctamente configurado; nunca texto plano. Rotación del ID de sesión al autenticarse, expiración por inactividad (propuesta: 30 min) y límite absoluto (propuesta: 8 h).
- Inicio de sesión con usuario/correo y contraseña. Administrador inicial mediante bootstrap seguro, sin credenciales en el repositorio; cambios iniciales obligatorios. Restablecimiento manual mediante credencial temporal de un solo uso o enlace expirable; nunca mostrar la contraseña anterior.
- Rate limiting por IP/cuenta, errores de login genéricos, revocación de sesiones por desactivación, cambio de contraseña, rol o permisos. La modificación de accesos debe surtir efecto en solicitudes posteriores sin esperar el cierre de sesión.

### Identidades y autenticación de clientes

- Mantener dos tipos de identidad: `ADMIN` (tabla users y RBAC dinámico) y `CUSTOMER` (tabla customers, propiedad de recursos). Sesiones Spring Security / Spring Session JDBC con contextos y rutas de autenticación controlados; cada principal tiene tipo e ID inequívocos, no solo email. En V1 se propone una sesión autenticada por navegador/mismo origen: al cambiar de identidad, cerrar/recrear sesión; si se requiere coexistencia, diseñar separación de sesiones mediante ADR y pruebas en F2. Un cliente jamás recibe permisos RBAC ni accede al panel.
- Registro público de clientes solamente, por correo y contraseña. Normalizar correo y validar unicidad; no revelar existencia de cuenta a terceros. Verificar correo mediante token criptográfico de un solo uso (hash persistido, propuesta 24 h), expiración, consumo transaccional y reenvío limitado. Reset de contraseña con token de un solo uso (propuesta 30 min); invalidar sesiones y tokens de reset anteriores tras cambio. No iniciar sesión automáticamente después del reset.
- Contraseñas de cliente sin truncado silencioso, permitir frases largas y gestores de contraseñas, aplicar una política de longitud razonable (propuesta mínimo 12 y máximo 128 caracteres, adaptar algoritmo sin truncado), rate limit y mensajes genéricos. No exigir cambio periódico arbitrario. Actualizar correo queda condicionado a verificar la nueva dirección y reautenticarse; en V1 puede mantenerse no editable si aún no se implementa ese flujo.
- El acceso a `/api/v1/customer/**` exige principal CUSTOMER activo/verificado. Todas las consultas y mutaciones de direcciones/pedidos se filtran por ID del cliente de la sesión; UUID y ocultar botones no equivalen a autorización. Para recursos ajenos devolver 404 uniforme. La API pública por token se mantiene como capacidad independiente; jamás permite consultar otros pedidos ni asociarlos a una cuenta.
- Aceptación de cotización y descarga de QR se autorizan por token privado vigente **o** por titularidad del cliente verificado en rutas distintas que delegan en el mismo caso de uso. Los estados y validaciones monetarias son idénticos. Acceso al historial no depende de que siga vigente el enlace del pedido; nunca devolver tokens privados en listados. Revocar sesiones al desactivar la cuenta o cambiar contraseña; tras logout conservar solo el carrito anónimo (IDs y cantidades), limpiar perfil, historial y caché privada del navegador.
- No incluir perfil, direcciones, correo ni historial en HTML SSR, TransferState, CDN, analítica o logs. Páginas de cuenta y checkout privadas en CSR con no-store/noindex. Consentimiento de privacidad separado de marketing opcional; definir retención y procedimiento de solicitud de baja en F0.
- El fallo o retraso de correo, el olvido de contraseña o una cuenta aún sin verificar no deshabilitan el checkout de invitados. El registro y la venta son casos de uso independientes.

### Autorización RBAC dinámica

El administrador crea roles desde el panel, asigna permisos granulares y crea usuarios asociados a **un rol por usuario** en V1. No hay roles fijos obligatorios excepto el rol protegido de administrador del sistema, inicializado con acceso completo. Los nombres de roles personalizados son libres: por ejemplo, Editor de catálogo, Vendedor o Gestor de contenido. Son ejemplos, no perfiles codificados.

El catálogo de permisos sí está controlado por el backend y versionado mediante migraciones. Crear un texto de permiso arbitrario no crea una capacidad nueva en el sistema. Cada endpoint u operación sensible requiere un permiso conocido. La relación entre rol y permisos es N:M. No hay permisos individuales por usuario en V1; el acceso se obtiene de su rol.

| Módulo | Permisos granulares (códigos de ejemplo vinculantes) |
| --- | --- |
| Marcas | `brands.read`, `brands.create`, `brands.update`, `brands.publish`, `brands.archive` |
| Productos | `products.read`, `products.create`, `products.update`, `products.publish`, `products.archive`, `products.price.update` |
| Categorías / objetivos | `categories.read`, `categories.manage`, `wellness.read`, `wellness.manage` |
| Imágenes | `media.read`, `media.upload`, `media.delete` |
| Importación/exportación | `catalog.import.preview`, `catalog.import.confirm`, `catalog.export` |
| Pedidos | `orders.read`, `orders.confirm`, `orders.cancel`, `orders.expire`, `orders.ship`, `orders.deliver` |
| Pagos | `payments.read`, `payments.verify`, `payments.refund` |
| Contenido y ajustes | `content.read`, `content.update`, `settings.read`, `settings.update`, `settings.qr.update` |
| Clientes | `customers.read`, `customers.disable`; acceso a PII mínima necesaria, sin editar credenciales ni asociar pedidos arbitrariamente |
| Usuarios | `users.read`, `users.create`, `users.update`, `users.disable`, `users.reset_password`, `users.assign_role` |
| Roles | `roles.read`, `roles.create`, `roles.update`, `roles.delete`, `roles.assign_permissions`, `permissions.read` |
| Auditoría | `audit.read` |
| Respaldos | `backups.read`, `backups.create`, `backups.download`, `backups.schedule`, `backups.restore` |
| Combos (V2) | `bundles.read`, `bundles.create`, `bundles.update`, `bundles.publish`, `bundles.archive`, `bundles.price.update` |
| Analítica | `analytics.read` |

### Reglas de administración

1. Pantalla de roles: nombre, descripción, estado, permisos agrupados por módulo, búsqueda, selección individual y confirmación de cambios.
2. Pantalla de usuarios: crear usuario, datos básicos, rol obligatorio, estado, restablecimiento de acceso y revocación de sesiones. Sin registro público de administradores.
3. El administrador protegido puede crear cualquier rol y usuario; no puede eliminarse, desactivarse ni degradarse el último usuario administrador activo. No se elimina un rol asignado a usuarios; primero se reasignan.
4. Operaciones de administración delegada, si se habilitan, no pueden conceder permisos que el operador no posee ni modificar el rol protegido. La delegación no permite escalar privilegios.
5. Autorización por defecto denegada. Spring Security valida cada acción (`@PreAuthorize` u otra política equivalente); las rutas y botones ocultos en Angular son solo una mejora de UX, no una frontera de seguridad.
6. Registrar actor, operación, recurso, cambios antes/después redactados, hora y request ID. Nunca registrar contraseñas, tokens de sesión ni secretos.
7. Cambiar QR, restaurar respaldos, verificar/devolver pagos o asignar privilegios sensibles exige permiso específico y confirmación; reautenticación para QR, restauración y privilegios administrativos.

### Seguridad transversal

- Validar DTO, límites de payload, MIME y archivos. Usar consultas parametrizadas, CSP, HSTS, protección XSS, encabezados de seguridad y sanitización de contenido enriquecido.
- CORS cerrado por defecto (mismo origen). No exponer Actuator, Swagger UI administrativo, base de datos, `.env` ni backups a internet. El frontend no contiene secretos.
- Los endpoints privados de pedido requieren token independiente vigente o identidad de cliente verificada con titularidad comprobada, según la ruta. No exponen datos por referencia pública. Limitar intentos y evitar enumeración.
- Pruebas de autorización para cada familia de endpoints: sin sesión `401`, sin permiso `403`, con permiso éxito; probar acceso cruzado, manipulación de precios, CSRF, revocación y protección del último administrador.

## Almacenamiento y tratamiento de imágenes

El almacenamiento inicial es local en volumen persistente, mediante `StorageProvider` (`LocalStorageProvider`; futuro adaptador de object storage). Un `MediaService` gestiona validación, transformaciones, referencias y metadatos. No se guardan imágenes en PostgreSQL ni en el filesystem efímero de un contenedor.

| Tipo | Derivados propuestos | Uso |
| --- | --- | --- |
| Producto | 320, 640, 960 y 1280 px de ancho, sin ampliar originales | Miniatura, tarjeta y ficha |
| Banner escritorio | Hasta 1920 × 960 px | Hero de escritorio |
| Banner móvil | Hasta 1080 × 1350 px | Hero adaptado a móvil |
| Logo / favicon | SVG de confianza sanitizado o PNG/WebP; favicon 32/64 px | Identidad |
| QR | PNG original sin pérdida, con margen y contraste conservados | Pago bancario; verificar escaneo |

- Conservar original privado cuando sea necesario; generar AVIF y WebP para fotografías, con fallback compatible. No recomprimir QR ni convertirlo a formatos con pérdida.
- Objetivos orientativos: WebP calidad 80–85, AVIF con calidad visual equivalente calibrada por encoder; tarjeta de 640 px preferiblemente menor a 150 KB y banner de escritorio menor a 350 KB si la calidad lo permite. No forzar pérdida visible ni distorsión. Verificar colores, legibilidad y transparencias.
- `srcset`, `sizes`, `<picture>` y dimensiones declaradas; lazy loading fuera del primer viewport, prioridad alta solo para la imagen LCP y recortes específicos para banners móviles. Texto alternativo configurable.
- Verificar contenido binario, dimensiones, tamaño máximo (propuesta 15 MB/archivo y 40 megapíxeles), nombres internos aleatorios, metadatos EXIF eliminados y ausencia de rutas peligrosas. Las variantes públicas son inmutables con URLs versionadas por hash; cachear en CDN solo archivos publicados. El original y los archivos privados no se exponen.
- Procesamiento con libvips/libheif mediante adaptador y ejecución controlada, con timeout y límites de memoria/CPU; sin comandos concatenados desde nombres de archivo. Validar codecs WebP/AVIF en F1. Los cambios de imagen son atómicos a nivel de publicación: no mostrar referencias hasta que la variante exista.
- Eliminación física solo cuando no existen referencias activas o históricas; limpieza segura de huérfanos y respaldos consistentes. Migración futura a object storage sin cambiar el catálogo.

## SEO y renderizado híbrido

Angular usa SSR con hidratación en páginas públicas dinámicas, prerenderizado en rutas realmente estáticas y CSR en páginas privadas/administrativas. No se renderiza información personalizada en HTML cacheado.

| Ruta | Renderizado | Indexación |
| --- | --- | --- |
| `/`, `/marcas`, `/marcas/:marca` | SSR | Sí |
| `/productos`, `/productos/:producto` | SSR | Sí, según canonical y política de filtros |
| `/como-comprar`, `/contacto`, `/legal/:pagina` | SSR si editable desde panel; prerender si estático | Según contenido |
| `/bienestar/:objetivo`, `/combos`, `/combos/:combo` | SSR en V2 | Sí |
| `/carrito`, `/checkout` | CSR | No |
| `/iniciar-sesion`, `/registro`, `/verificar-correo`, `/recuperar-contrasena`, `/restablecer-contrasena`, `/mi-cuenta/**` | CSR | No, `no-store` |
| `/pedido/:token` | CSR | No, `no-store` |
| `/admin/**` | CSR | No |

- Metadatos por ruta desde el servidor: título, descripción, canonical, Open Graph y Twitter Card con URL absoluta de imagen. Verificar el HTML inicial sin JavaScript y las vistas previas al compartir enlaces públicos.
- Sitemap XML dinámico con marcas/productos publicados y rutas indexables; robots.txt por entorno. Canonical de ficha independiente del filtro de marca. No indexar combinaciones arbitrarias de filtros; definir páginas de aterrizaje indexables expresamente. `robots.txt` no es control de acceso.
- Datos estructurados JSON-LD `Product`, `Offer`, `Organization`, `BreadcrumbList` cuando corresponda, con precio BOB y disponibilidad reales. No inventar valoraciones. Hreflang solo si existen variantes lingüísticas reales; `lang=es-BO`.
- Slugs estables y redirecciones HTTP 301 al cambiar rutas; 404 real para inexistentes y 410 cuando proceda. Excluir borradores de SSR y sitemap.
- CDN con caché solo de contenido público, TTL definido y estrategia de invalidación al publicar o cambiar precio/disponibilidad. API administrativa, carrito privado, sesión, pedido y respuestas con cookies sensibles no se cachean.
- Objetivos: LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 en percentil 75 de campo cuando haya datos; Lighthouse Performance >=90, SEO y Accessibility >=95 como objetivos de laboratorio, WCAG 2.2 AA y diseño mobile-first. Verificar en móvil y con red limitada.

## API REST y documentación

API versionada `/api/v1`, contratos OpenAPI 3.1, JSON, DTO tipados, filtros paginados, orden mediante allowlist y errores `application/problem+json` (RFC 9457). El servidor valida y autoriza; Angular no sustituye las reglas de negocio.

| Método y ruta | Propósito |
| --- | --- |
| `GET /api/v1/public/brands` | Marcas publicadas |
| `GET /api/v1/public/brands/{slug}` | Tema, contenido y destacados |
| `GET /api/v1/public/products` | Catálogo paginado y filtrado |
| `GET /api/v1/public/products/{slug}` | Ficha pública y relacionados |
| `GET /api/v1/public/categories` / `wellness-goals` | Filtros |
| `GET /api/v1/public/settings` | Configuración pública permitida |
| `POST /api/v1/public/orders/quote` | Validación y cotización preliminar |
| `POST /api/v1/public/orders` | Registrar pedido idempotente como invitado o asociado a cliente verificado según sesión y modalidad, sin aceptar customer_id de entrada |
| `GET /api/v1/public/orders/{token}` | Consulta privada y QR cuando corresponda |
| `POST /api/v1/public/orders/{token}/accept-quote` | Aceptar la revisión vigente; cambiar a CONFIRMED |
| `GET /api/v1/public/orders/{token}/qr` | Imagen privada del QR solo para el pedido confirmado y no vencido |
| `GET /api/v1/auth/csrf` | Obtener token CSRF si el flujo lo necesita |
| `POST /api/v1/auth/login` / `logout` | Abrir/cerrar sesión |
| `GET /api/v1/auth/me` | Usuario administrativo, rol y permisos efectivos |
| `GET /api/v1/customer/auth/csrf` | Obtener CSRF de tienda cuando corresponda |
| `POST /api/v1/customer/auth/register` | Registrar cuenta voluntaria |
| `POST /api/v1/customer/auth/verify-email` | Consumir token de verificación |
| `POST /api/v1/customer/auth/resend-verification` | Solicitar nuevo enlace |
| `POST /api/v1/customer/auth/login` / `logout` | Abrir/cerrar sesión de cliente |
| `POST /api/v1/customer/auth/forgot-password` | Solicitar restablecimiento |
| `POST /api/v1/customer/auth/reset-password` | Consumir token y fijar contraseña |
| `GET/PATCH /api/v1/customer/me` | Perfil propio; campos permitidos, sin role ni email no verificado |
| `PUT /api/v1/customer/me/password` | Cambio autenticado de contraseña |
| `GET/POST /api/v1/customer/addresses` | Listar/crear direcciones propias |
| `PUT/DELETE /api/v1/customer/addresses/{id}` | Editar/eliminar dirección propia |
| `GET /api/v1/customer/orders` / `{id}` | Historial y detalle propios paginados |
| `POST /api/v1/customer/orders/{id}/accept-quote` | Aceptar revisión vigente del pedido propio |
| `GET /api/v1/customer/orders/{id}/qr` | QR del pedido propio cuando corresponde |
| `POST /api/v1/customer/orders/{id}/reorder-preview` | Proponer líneas vigentes para añadir al carrito, sin crear pedido |
| `GET /api/v1/admin/customers` / `{id}` | Consulta de clientes con permisos |
| `PATCH /api/v1/admin/customers/{id}/status` | Desactivar/reactivar cliente según reglas y permiso |
| `GET/POST /api/v1/admin/brands` | Listado/alta |
| `GET/PUT /api/v1/admin/brands/{id}` | Detalle/edición |
| `GET/POST /api/v1/admin/products` | Listado/alta |
| `GET/PUT /api/v1/admin/products/{id}` | Detalle/edición |
| `PATCH /api/v1/admin/products/{id}/publication` | Publicar/archivar |
| `PATCH /api/v1/admin/products/{id}/price` | Actualizar precio con permiso específico |
| `POST /api/v1/admin/media` | Subir imagen |
| `GET /api/v1/admin/orders` / `{id}` | Pedidos y detalle |
| `POST /api/v1/admin/orders/{id}/confirm` | Proponer cotización final versionada y solicitar aceptación |
| `PATCH /api/v1/admin/orders/{id}/status` | Transiciones no financieras autorizadas |
| `POST /api/v1/admin/orders/{id}/payments/verify` | Verificar pago |
| `POST /api/v1/admin/orders/{id}/payments/refund` | Registrar devolución verificada |
| `GET/POST /api/v1/admin/users` | Listar/crear usuarios |
| `GET/PUT /api/v1/admin/users/{id}` | Consultar/editar usuario |
| `PUT /api/v1/admin/users/{id}/role` | Asignar rol |
| `POST /api/v1/admin/users/{id}/reset-password` | Restablecer acceso |
| `GET/POST /api/v1/admin/roles` | Listar/crear roles |
| `GET/PUT/DELETE /api/v1/admin/roles/{id}` | Gestión de rol |
| `PUT /api/v1/admin/roles/{id}/permissions` | Asignar permisos granulares |
| `GET /api/v1/admin/permissions` | Catálogo de permisos |
| `POST /api/v1/admin/imports` | Preparar importación |
| `POST /api/v1/admin/imports/{id}/confirm` | Aplicar importación |
| `GET /api/v1/admin/imports/{id}` | Resultado y errores |
| `GET /api/v1/admin/products/export` | Exportar Excel |
| `GET/PUT /api/v1/admin/settings` | Configuración |
| `PUT /api/v1/admin/settings/qr` | Cambio sensible de QR |
| `GET /api/v1/admin/audit` | Auditoría |
| `GET/POST /api/v1/admin/backups` | Listar/crear respaldo |
| `GET /api/v1/admin/backups/{id}/download` | Descarga protegida |

Los endpoints de categorías, bienestar, secciones, programación/restauración de respaldo y combos se completan en el contrato OpenAPI de sus fases. Las rutas abreviadas de la tabla comparten el prefijo indicado y no son rutas literales con barra doble.

- Los endpoints públicos de registro/login/reset/verificación se permiten sin sesión CUSTOMER pero conservan CSRF y controles de abuso; las rutas de autenticación también validan el tipo de principal. En pedidos públicos el modo `GUEST` no asocia cuenta; `ACCOUNT` requiere sesión verificada, rechaza 401/403 sin acceso; el frontend nunca incluye customer_id. Scope de idempotencia y hash incluyen el modo y la identidad cuando corresponda, evitando recuperar una respuesta ajena. Las rutas públicas por token y las autenticadas comparten servicio de negocio, no comparten DTO privados indiscriminadamente.

- Paginación `page` base cero, `size` por defecto 24 y máximo 100; respuesta con items, total y metadatos. Filtros por marca, categoría, objetivos, presentación, precio y disponibilidad.
- `201` al crear, `200/204` al actualizar, `400` para entrada inválida, `401/403` acceso, `404` inexistente, `409` conflicto de estado/versionado y `429` límite de solicitudes. No devolver stack traces.
- Operaciones de dinero y estados con DTO específicos; no permitir modificar campos sensibles por mass assignment en un PUT genérico. Aplicar permisos en cada campo/operación relevante.
- Mantener `openapi.yaml` generado y revisado en `docs/api/`, ejemplos de request/response y cliente TypeScript generado si se valida el generador en F1. Swagger UI en desarrollo o bajo acceso administrativo; nunca exponer contratos sensibles sin necesidad.

## Plan de desarrollo por fases

El objetivo es construir incrementos verticales completos, no desarrollar todo el backend y luego todo el frontend. **Cada fase termina con una versión funcional levantada con Docker Compose, pruebas ejecutadas, documentación sincronizada y un punto de control Git.** No se avanza sin aceptación o excepción aprobada por el responsable. Las fases conservan la numeración de V3.0 y amplían las tareas de cuentas de clientes en V4.0; F1 sigue siendo el cierre de versiones y fundamentos.

### Hoja de ruta general

| Fase | Entrega verificable | Depende de | Release objetivo | Horas orientativas |
| --- | --- | --- | --- | ---: |
| F0 | Decisiones, contenido y alcance confirmado | — | Plan aprobado | 8–12 |
| F1 | Entorno Docker reproducible, stack, SMTP local y CI inicial | F0 | v0.1.0 | 28–42 |
| F2 | Autenticación administrativa, RBAC y cuentas de cliente | F1 | v0.2.0 | 44–66 |
| F3 | Catálogos base y pipeline de imágenes | F2 | v0.3.0 | 28–44 |
| F4 | CRUD de productos y catálogo SSR | F3 | v0.4.0 | 36–54 |
| F5 | Storefront y primera landing multimarca | F4 | v0.5.0 | 32–48 |
| F6 | Carrito, compra invitada/con cuenta e historial | F5 | v0.6.0 | 36–56 |
| F7 | Cotización final, QR, pagos, pedidos e historial propio | F6 | v0.7.0 | 40–60 |
| F8 | Excel, configuración, analítica y administración de clientes | F7 | v0.8.0 | 32–50 |
| F9 | Respaldo/restauración y operación | F8 | v0.9.0 | 20–32 |
| F10 | Endurecimiento, verificación de correo, staging y lanzamiento | F9 | v1.0.0 | 32–50 |
| F11 | Incorporación y validación de segunda marca | F10 | v1.1.0 | 12–24 |
| F12 | Combos y evolución priorizada | F11 | v2.0.0 inicial | 32–52 solo combos |

Estimación de planificación, no compromiso: F0–F10 suman 336–514 horas de una persona con experiencia y asistencia de agentes, incluyendo implementación y pruebas. Con 20 h/semana serían aproximadamente 17–26 semanas de trabajo efectivo; con 40 h/semana, 8,5–13 semanas. Añadir colchón del 15–25 % si el contenido, UX o infraestructura sufren cambios. No incluye las futuras funcionalidades V2/V3 completas, ni espera de material, revisión externa o incidentes. Refinar al terminar F1 según velocidad real y alcance; no tratar estas cifras como presupuesto contractual.

```mermaid
flowchart LR
 F0 --> F1 --> F2 --> F3 --> F4 --> F5 --> F6 --> F7 --> F8 --> F9 --> F10
 F10 --> F11 --> F12
```

### F0 — Validación del proyecto (8–12 h)

**Objetivo:** cerrar alcance y reducir decisiones pendientes. No generar funcionalidades.

- F0.01 Revisar V4.0 con responsable; decidir proyecto nuevo vs reutilizar repositorio previo y documentar ventajas/riesgos de migración.
- F0.02 Identificar primera marca (p. ej., Go Life, solo si el responsable confirma), reunir 10–20 productos auténticos, precios, imágenes, categorías y contenidos.
- F0.03 Acordar logo/paleta, ciudad, moneda, número WhatsApp, vencimientos, formas de entrega, operación manual de QR y datos necesarios.
- F0.04 Aceptar alcance V1 (invitado y registro opcional), combos V2, política de roles, proveedor SMTP, campos del perfil y direcciones, criterios de publicación y requisitos no funcionales. Crear matriz de requisitos y ADR iniciales.
- F0.05 Identificar equipo host, Docker/Compose, repositorio, registry, VPS/staging y disponibilidad de horas. Preparar calendario ajustable.

**Entregables:** alcance aprobado, datos de muestra, backlog y decisiones. **Gate:** ninguna duda que impida F1; no introducir versiones o módulos por suposición silenciosa.

### F1 — Fundamentos Docker y arquitectura (28–42 h)

- F1.01 Crear monorepo, estructura de backend/frontend, .gitignore/.dockerignore, documentos AGENTS.md/CLAUDE.md, PLANS.md, ADRs y Skills locales revisadas. Configurar Context7 sin secretos en Git.
- F1.02 Resolver todas las versiones y parches heredados de V2.0 mediante fuentes oficiales, BOM, registro de imágenes y compatibilidad real. Compilar prototipos con Java/Angular/Flyway/POI y WebP/AVIF; confirmar Maven/npm lockfiles y digests.
- F1.03 Crear Dockerfiles multi-stage y Compose base/dev/test/prod/staging; healthchecks, redes privadas, volúmenes PG18, secretos y gateway. Probar en host de desarrollo.
- F1.04 Backend Spring minimal con endpoint público de salud/sistema no sensible, PostgreSQL con Flyway, primer esquema y rol runtime mínimo. Angular workspace con storefront SSR, admin CSR y librería shared.
- F1.05 Configurar OpenAPI, formato Problem Details, request ID, pruebas iniciales y pipeline CI. Probar una página SSR con metadatos, una llamada API same-origin y un ciclo de rebuild.
- F1.06 Documentar comandos de arranque/parada, hot reload, logs y troubleshooting; preparar fixture inicial no sensible.
- F1.07 Agregar capturador SMTP al perfil dev/test, conectar adaptador desde backend y probar correo de ejemplo sin redirección a destinatarios reales. Fijar versiones, secretos y contrato de proveedor productivo.

**Docker:** dev completo, DB privada, Adminer opcional local, runner test. **Gate:** checkout limpio → levantar con un comando sin Java/Node/PostgreSQL instalados en host; healthchecks correctos, dato persistente tras reinicio/recreación, build prod local exitoso, smoke tests y versiones exactas registradas. Cualquier incompatibilidad bloquea cierre.

### F2 — Seguridad, RBAC y cuentas de clientes (44–66 h)

- F2.01 Migraciones roles, permissions, role_permissions, users, sesiones y audit_logs; seed idempotente de permisos y bootstrap seguro del admin.
- F2.02 Spring Security con sesiones JDBC, CSRF, cookies y recuperación de acceso; invalidación de sesiones y límite de intentos.
- F2.03 API de usuarios, roles, asignación granular y catálogo de permisos. Protección transaccional del último admin y prevención de escalamiento.
- F2.04 Admin CSR: login, shell, menú dinámico, rutas protegidas, formulario roles (grupos y selección granular) y usuarios (rol, estado, reset).
- F2.05 Matriz endpoint-permiso-test, auditoría y pruebas negativas/concurrentes.
- F2.06 Crear migraciones customers, customer_addresses, customer_action_tokens y notification_outbox; registro, verificación de correo, recuperación, login/logout y sesiones de cliente, separados de RBAC administrativo.
- F2.07 Storefront: registro, login, verificación, recuperación, «Mi cuenta», gestión de perfil y direcciones; CSR, validaciones, estados de correo y accesibilidad.
- F2.08 Pruebas de registro duplicado, expiración/consumo de tokens, recuperación, sesiones revocadas, CSRF, tipo de principal, escalamiento, ownership de direcciones y correo capturado. No habilitar pedidos aún.

**Gate:** crear un rol nuevo desde la interfaz, asignar un subconjunto de permisos y usuario; el usuario accede solo a sus capacidades. Revocar acceso durante una sesión y comprobar siguiente request. Probar 401/403/CSRF, último admin y login/logout desde mismo origen Docker. No hardcodear Editor/Vendedor. El cliente puede verificar correo, acceder, recuperar contraseña y gestionar datos propios sin recibir un solo permiso administrativo; pruebas de aislamiento y reset exitosas.

### F3 — Marcas, categorías, bienestar y medios (28–44 h)

- F3.01 Migraciones, DTO y CRUD para marcas, temas, secciones, categorías jerárquicas y objetivos; validación de slugs y ciclos.
- F3.02 MediaService y StorageProvider local; validar archivos, procesar WebP/AVIF, separar originales/privados/derivados públicos y guardar metadata.
- F3.03 Admin de marcas/categorías/objetivos, configuración de logos, paleta, banners, previsualización básica y orden.
- F3.04 Auditoría, publicación y permisos de cada entidad; pruebas de archivos corruptos, límites, variante y persistencia.

**Gate:** crear/editar dos marcas de prueba, subir imágenes reales, verificar variantes, restricciones de publicación y que reiniciar el contenedor no pierde archivos. QR de prueba y originales no deben quedar en carpeta pública. No construir aún landings finales.

### F4 — Productos y catálogo funcional (36–54 h)

- F4.01 Migraciones products, product_images, product_wellness_goals, destacados y redirects; invariantes decimales y UNIQUE(marca, SKU).
- F4.02 CRUD admin, imágenes múltiples, precio, borrador/publicado/archivado, disponibilidad, categoría, objetivo y campos informativos.
- F4.03 API pública de listados/fichas, búsqueda, filtros combinables, orden estable y paginación; consultas sin N+1.
- F4.04 Storefront catálogo y ficha mobile-first SSR: estados de carga, sin resultados, agotado, 404, relacionados, metadatos y datos estructurados.
- F4.05 Cargar manualmente productos reales representativos y pruebas de consistencia precio/disponibilidad.

**Gate:** crear producto desde panel y verlo desde HTML SSR; filtro compartible, búsqueda con tildes, archivos y permisos correctos; productos/ marcas no publicados no aparecen por slug, API ni sitemap. Probar duplicados, precio inválido y archivo histórico. Catálogo funciona antes de crear importador masivo.

### F5 — Identidad de Salud Plena y primera landing (32–48 h)

- F5.01 Definir design system: tokens semánticos, tipografía, contraste, componentes comunes, estados y breakpoints.
- F5.02 Inicio, navegación, footer, marcas, contacto, cómo comprar y páginas legales generales; sección de destacados y nuevos.
- F5.03 Template genérico con secciones configurables y landing propia de la primera marca, lazy loading, BrandThemeService SSR y transición de tema.
- F5.04 Probar segunda marca ficticia vía panel, sin incorporar comercialmente aún; verificar catálogo por marca, filtros cruzados y volver a identidad principal.
- F5.05 Revisar móvil, escritorio, accesibilidad y Open Graph. Evitar duplicar fichas o servicios de carrito por marca.

**Gate:** navegación pública completa, cambios de marca coherentes en HTML inicial y cliente, assets optimizados, plantilla de segunda marca funcionando solo con configuración. Aprobación visual del responsable antes de compra.

### F6 — Carrito, compra invitada/con cuenta y WhatsApp (36–56 h)

- F6.01 Estado de carrito persistente en navegador, versión de datos, cantidades, eliminar, vaciar controlado y experiencia mobile.
- F6.02 API de cotización preliminar y registro de solicitud idempotente; migraciones orders/order_items y mecanismo privado de acceso. Snapshot de nombres/precios y vencimientos.
- F6.03 Flujo Comprar ahora y carrito multimarca, resumen, ciudad, recálculo y confirmación de cambios; mensaje WhatsApp codificado correctamente.
- F6.04 Página privada de pedido con estado inicial, sin QR todavía; fallback consulta si la API falla.
- F6.05 Pruebas de duplicados por doble clic/reintento, clave con payload diferente, precios adulterados, producto agotado, SSR/localStorage, token inválido y referencia no suficiente.
- F6.06 Migrar orders.customer_id nullable, snapshot de entrega y actor de historial; checkout con invitado por defecto y cuenta opcional; retener carrito al autenticar y permitir envío sin correo.
- F6.07 Listado/detalle CSR de pedidos propios y reutilización del carrito mediante preview de líneas vigentes; sin asociación de invitados por coincidencia de datos.
- F6.08 E2E: invitado sin email crea pedido; cliente verificado compra y ve solo su pedido; cuenta no verificada, SMTP simulado no disponible y login fallido no impiden modo invitado. Probar pérdida de sesión, cambio de identidad, manipulación de customer_id, ID ajeno y cache privado.

**Gate:** solicitud registrada exactamente una vez con referencia válida y snapshots; clic WhatsApp no equivale a compra; carrito persiste tras error. Pruebas Chromium/WebKit y validación manual de WhatsApp móvil. Ambas modalidades generan el mismo tipo de pedido; el cliente ve únicamente su historial, el invitado accede con token. No exigir registro, verificación ni SMTP para compra invitada. No habilitar pagos hasta F7.

### F7 — Cotización, QR, pagos y pedidos (40–60 h)

- F7.01 Implementar máquina de estados, migraciones de revisiones, historial y pagos; validación de transición, concurrencia y expiración.
- F7.02 Admin pedidos: búsqueda, detalle, confirmación de disponibilidad, costo de envío y cotización final; cambios auditados.
- F7.03 Aceptación de revisión vigente desde página privada, acceso QR exclusivamente tras CONFIRMED, vigencia y protección de archivos.
- F7.04 Verificación de pago completo por vendedor, devoluciones completas manuales, envío/entrega, vista de historial y actualización de estado.
- F7.05 Configuración central de QR con permiso sensible y reautenticación; probar escaneo de una imagen de prueba y cambios de configuración.
- F7.06 E2E de pedido autorizado y todas las transiciones negativas, reintentos, cotizaciones antiguas, pago duplicado y recuperación de token.
- F7.07 Exponer aceptación de cotización y QR en historial propio y por token invitado mediante el mismo servicio; probar acceso cruzado, persistencia de snapshots, historial después de expirar enlace y rechazo de QR antes de aceptar.

**Gate:** pedido completo desde ficha hasta entregado, importe decimal exacto, QR no accesible antes de aceptar cotización, pago confirmado únicamente por usuario autorizado; pedido pagado conserva datos históricos. Ambas modalidades aceptan la cotización y acceden al QR según su autorización; probar que el historial autenticado permanece disponible tras expirar el enlace privado. Prueba con QR de prueba, sin mover dinero real en CI/staging.

### F8 — Excel, administración de clientes y analítica (32–50 h)

- F8.01 Plantilla XLSX documentada y exportación; import_jobs, preview persistente temporal, validación e informe.
- F8.02 Confirmación por lotes con revalidación, importación de fotos ZIP segura y resultados por fila; comprobar permisos sobre precio y publicación.
- F8.03 Ajustes centralizados, contenidos editables, dashboard con solicitudes, confirmaciones, pagos y productos. Registro agregado de búsquedas sin resultados y clics WhatsApp.
- F8.04 Pruebas con archivo real, duplicados, columnas vacías, formulas, ZIP bombs mediante fixtures controlados, trabajos repetidos y concurrencia.
- F8.05 Admin de clientes: listado paginado, detalle y pedidos, desactivar/reactivar con permiso, revocar sesiones y registrar evento; validar PII mínima y ausencia de hashes/roles administrativos.

**Gate:** importar/actualizar productos con Excel sin borrar existentes, preservar borradores y fotos válidas, descargar informe de fallos y exportar/reimportar datos sin cambios involuntarios. Dashboard separa eventos comerciales. El listado de clientes respeta permisos y desactivar una cuenta revoca sesiones sin borrar pedidos. Todas las acciones usan permisos.

### F9 — Respaldo, recuperación y operación (20–32 h)

- F9.01 Implementar jobs Docker de backup y restore, manifiesto, cifrado, rotación, copia externa y fixture de restauración.
- F9.02 Programación por host, integración controlada con panel (solicitud, estado, descarga y solicitud de restauración; aprobación de operador externo).
- F9.03 Alertas iniciales: espacio, readiness, errores y backup; política de logs, secretos y runbook.
- F9.04 Restaurar backup en otro proyecto Compose con volúmenes vacíos, verificar conteos, referencias, imágenes y permisos; medir tiempos.

**Gate:** restauración completa verificada, recuperación de medios y órdenes, prueba de archivo corrupto rechazado, evidencia de RPO/RTO medido. No entregar interfaz capaz de ejecutar shell o Docker arbitrario.

### F10 — Staging y lanzamiento V1 (32–50 h)

- F10.01 Cerrar matriz de requisitos y endpoints, pruebas de seguridad, análisis de dependencias/imágenes, revisar logs y secretos. Corregir hallazgos críticos/altos antes de release.
- F10.02 Finalizar SEO (sitemap, canonicals, robots, 404 real, JSON-LD, previews) y rendimiento: LCP/CLS/laboratorio, accesibilidad y presupuesto de imágenes/JS.
- F10.03 Publicar imágenes y desplegar staging con configuración equivalente a producción, DNS/TLS, datos sintéticos y smoke tests.
- F10.04 Simular migración y rollback compatible; ejecutar plan de restauración y prueba supervisada de móvil.
- F10.05 Con aprobación explícita: provisionar VPS, configurar secretos, Cloudflare, Caddy, backups externos y desplegar imágenes por digest. Verificar producción sin efectuar pagos reales de prueba salvo autorización.
- F10.06 Documentar operación diaria y handover, incidencias conocidas y monitorización inicial.
- F10.07 Validar DNS/remitente y entrega del correo transaccional en entorno autorizado; ejecutar checkout invitado y autenticado, recuperación, aislamiento de datos, no-store/noindex y regresión con SMTP indisponible. Verificar retención de datos y procedimiento de baja.

**Gate:** checklist release aprobado, ningún defecto bloqueante, certificado válido, DB no expuesta, backups externos recuperables, E2E y permisos aprobados, sitio de producción completo. Pruebas de compra invitada, cuenta, correo, recuperación y aislamiento aprobadas; procedimiento de soporte y baja documentado. El lanzamiento requiere autorización humana.

### F11 — Segunda marca (12–24 h)

- F11.01 Incorporar una nueva marca real mediante configuración y plantilla genérica (componente especial solo si se requiere).
- F11.02 Importar catálogo, revisar tema, enlaces y metadatos, probar carrito con ambas marcas y gestión centralizada.
- F11.03 Registrar problemas de reutilización sin modificar el núcleo innecesariamente.

**Gate:** segunda marca publicada sin crear otra aplicación/base de datos ni duplicar carrito, pedidos o panel.

### F12 — Combos y mejoras V2 (32–52 h para combos)

- F12.01 ADR de contrato de línea discriminada; migraciones bundles, bundle_items, bundle_images y snapshots de componentes; ampliar order_items conservando pedidos V1.
- F12.02 API/admin de composición, precio fijo/suma, validación y permisos.
- F12.03 Catálogo/ficha SSR de combos, carrito multimarca, recálculo y disponibilidad.
- F12.04 E2E de venta y edición posterior del combo, historial inmutable y regresión de pedidos V1.
- F12.05 Planificar por separado las páginas bienestar, inventario, promociones, historial de precios, favoritos y demás V2; no desarrollarlas automáticamente junto con combos.

**Gate:** combo compuesto por productos de dos marcas vendido mediante el mismo circuito de pedidos, preservando precio y composición de la venta tras editarlo. Cada mejora restante tendrá su propia fase, estimación y aceptación.

### Estrategia de trabajo fase a fase (Codex o Claude Code)

1. Fijar fase y tarea; leer AGENTS.md/CLAUDE.md, PLANS.md, TECH_STACK.md, ARCHITECTURE.md, BUSINESS_RULES.md y Skill pertinente. Inspeccionar archivos existentes, diff Git y estado Compose.
2. Proponer mini-plan de tarea, archivos, contrato, migraciones y tests. Si cambia decisión aprobada, escribir propuesta/ADR y detener solo esa decisión hasta aprobación.
3. Implementar de extremo a extremo con pruebas; verificar el módulo en Docker de desarrollo. No avanzar a tareas futuras, no instalar dependencias por conveniencia ni borrar datos.
4. Ejecutar CI local equivalente o documentar bloqueo reproducible. Guardar evidencias, actualizar OpenAPI, documentación y matriz de permisos; revisar que el alcance siga intacto.
5. Al cierre, actualizar PLANS.md con tareas terminadas, pruebas ejecutadas, resultados, estado de Docker, migraciones, riesgos y siguientes tareas. Mostrar resumen y diff para aprobación. Crear commit/tag solo cuando corresponda al flujo autorizado por el responsable.
6. La siguiente sesión comienza leyendo el estado persistido, no rehaciendo fases anteriores. No declarar pruebas exitosas si no se ejecutaron.

### Definition of Done obligatoria

- [ ] Requisito y criterio de aceptación vinculados a tarea.
- [ ] Código revisado y sin cambios ajenos a la fase.
- [ ] Docker Compose validado e imágenes correspondientes compiladas.
- [ ] Migración aplicada en DB limpia y, si corresponde, sobre revisión anterior; no se alteran migraciones aplicadas.
- [ ] Tests unitarios, integración y E2E requeridos ejecutados y con resultado registrado.
- [ ] Autorización, CSRF, validaciones, datos sensibles y concurrencia comprobados cuando apliquen.
- [ ] UI responsive, estados vacío/carga/error y accesibilidad básica verificados.
- [ ] Documentación y OpenAPI actualizados, sin secretos ni datos reales en fixtures.
- [ ] Evidencia de aceptación, riesgos pendientes y fase siguiente registrados.
- [ ] No cerrar fase con errores críticos/altos sin mitigación aprobada; no ocultar pruebas omitidas.

### Estructura de documentación operativa del repositorio

```text
AGENTS.md                  instrucciones del agente Codex
CLAUDE.md                  instrucciones del agente Claude Code
PLANS.md                   índice, estado global y enlaces por fase
README.md                  arranque, servicios y comandos
docs/
  ARCHITECTURE.md
  TECH_STACK.md
  BUSINESS_RULES.md
  REQUIREMENTS.md          REQ-ID, fase, criterio y prueba
  SECURITY.md             matriz permisos y amenazas
  DATABASE.md             ERD, constraints y migraciones
  api/openapi.yaml
  DESIGN_SYSTEM.md
  DEPLOYMENT.md
  BACKUP_RECOVERY.md
  TESTING.md
  adr/
  phases/F00.md ... F12.md
```

Los archivos por fase usan plantilla: objetivo, exclusiones, requisitos, dependencias, tareas con ID, archivos previstos, migraciones, pruebas, gate, evidencia real, decisiones y pendientes. PLANS.md mantiene un único estado por tarea (`TODO`, `IN_PROGRESS`, `BLOCKED`, `DONE`). No duplicar el documento maestro en cada archivo.

### Pruebas transversales y riesgos

| Riesgo | Prueba/mitigación | Fase |
| --- | --- | --- |
| Versiones incompatibles o imagen inexistente | Resolución oficial, build limpio y registry digest | F1 |
| Datos perdidos al recrear contenedores | Volúmenes PG18, persistencia, restauración real | F1/F9 |
| Escalamiento de privilegios | Matriz RBAC, revocación y último admin concurrente; cliente no es administrador | F2 |
| Acceso a datos de otro cliente | Ownership de pedidos/direcciones, IDOR, perfiles de sesión y no-store | F2/F6/F7/F10 |
| Fallo del correo o registro | Capturador SMTP, tokens de un uso, reintentos y checkout invitado disponible | F1/F2/F6/F10 |
| Filtración de archivos/token | Medios privados, logs redactados, no-store | F3/F6/F7 |
| Precio adulterado o duplicados | Recálculo decimal e idempotencia con concurrencia | F6/F7 |
| QR antes de aceptar importe | API protegida y E2E de estado/revisión | F7 |
| Importación destruye catálogo | Preview, revalidación, UPSERT y auditoría | F8 |
| Incompatibilidad de esquema al volver a release | Staging, expand/contract y recuperación | F9/F10 |
| SSR entrega información privada o tema incorrecto | HTML inspeccionado, tests rutas y cache | F5/F10 |
| VPS único caído | Runbook, backups externos, alertas; migración a nuevo host | F9/F10 |

### Prompt de arranque recomendado

> Lee el plan maestro de Salud Plena v4.0 y valida exclusivamente F0. Genera el registro de decisiones y las tareas de F1 pendientes, con criterios de aceptación concretos. No empieces módulos de negocio ni instales dependencias sin verificar sus versiones y compatibilidad. Al aprobar F0, implementa solamente F1: monorepo, Docker Compose dev/test/prod, stack congelado, healthchecks, SSR mínimo, Flyway y CI. Ejecuta las verificaciones y documenta resultados reales; detente al cierre de F1 y presenta pendientes para aprobación.



## Funcionalidades adicionales y evolución

| Funcionalidad | Valor comercial | Versión |
| --- | --- | --- |
| Productos relacionados | Alto | V1 |
| Búsquedas sin resultados registradas (agregadas, sin PII innecesaria) | Alto | V1 |
| Analítica de clics en WhatsApp | Muy alto | V1 |
| Analítica de conversiones confirmadas | Alto | V1 |
| Productos destacados configurables | Alto | V1 |
| Productos nuevos | Medio | V1 |
| Combos de productos | Muy alto | V2 |
| Páginas por objetivos de bienestar | Muy alto | V2 |
| Historial de precios | Medio | V2 |
| Gestión de inventario por cantidades | Alto | V2 |
| Favoritos | Medio | V2 |
| Promociones | Alto | V2 |
| Guías y página de distribuidores | Medio | V2 |
| Pasarela de pagos | Alto | V3 |
| Registro opcional, verificación, login y recuperación | Alto | V1 |
| Perfil, direcciones voluntarias, historial y volver a comprar | Alto | V1 |
| Vincular pedidos anteriores de invitados con prueba de posesión y sincronizar carrito | Medio | V2 |
| Programa de fidelización | Medio | V3 |
| Carga web de comprobantes, reseñas y cupones | Medio | V3 |

Un clic a WhatsApp, una solicitud registrada, un pedido confirmado y un pago verificado son eventos distintos. La analítica no los mezcla ni incluye tokens de pedido, números de teléfono o información privada. Las prioridades de V2/V3 son una propuesta de evolución y no comprometen el MVP.

## Skills para el desarrollo

Se usarán Skills locales al repositorio, complementadas por herramientas MCP cuando corresponda. Se revisa cada `SKILL.md` y sus scripts antes de instalar; no se incorporan colecciones masivas ni se permite que una Skill reemplace las decisiones de arquitectura.

| Skill o herramienta | Responsabilidad | Decisión |
| --- | --- | --- |
| Context7 | Documentación actualizada de versiones y APIs; integración MCP | Agregar |
| [Angular Skills](https://github.com/angular/skills) (`angular-developer`, `angular-new-app`) | Angular moderno, SSR y signals | Mantener |
| [Spring Boot Skill](https://github.com/sivaprasadreddy/sivalabs-agent-skills) (`spring-boot`) | Backend Java y pruebas | Mantener |
| [PostgreSQL Best Practices](https://github.com/supabase/agent-skills) | Modelo, índices y consultas | Mantener |
| Docker Skills | Infraestructura, Dockerfile y Compose | Mantener |
| Impeccable | Diseño frontend e identidad visual | Mantener |
| [Playwright CLI](https://playwright.dev/agent-cli/skills) | Pruebas en navegador | Mantener |
| [Web Quality Skills](https://github.com/addyosmani/web-quality-skills) | SEO y rendimiento | Mantener |
| Security Review | Revisión de seguridad y permisos | Agregar (Skill local propia) |

Context7 se configura como herramienta MCP en los agentes que se utilicen; no es una dependencia de runtime de la tienda. Consultar su documentación oficial para versiones exactas y contrastar con fuentes del fabricante; si una Skill propone una API obsoleta o incompatible, no aplicarla.

### Skills propias del proyecto

| Nombre local | Cuándo usarla | Procedimiento que debe contener |
| --- | --- | --- |
| `salud-plena-architecture` | Nuevos módulos o cambios estructurales | Límites de módulos, convenciones, API, migraciones y pruebas de dependencias |
| `salud-plena-brand` | Agregar o editar una marca | Tema, tokens, plantilla, contenido, SSR y no duplicación del núcleo |
| `salud-plena-commerce` | Catálogo, combos, carrito, pedidos y pagos | Compra invitada/opcional, importes decimales, disponibilidad, snapshots, idempotencia y estados |
| `salud-plena-customer` | Registro, cuenta, checkout e historial | Aislamiento de identidades, ownership, verificación/reset, dirección histórica y continuidad sin cuenta |
| `salud-plena-security-review` | Autenticación, permisos y revisión de seguridad | RBAC, sesiones, CSRF, tipo de identidad, ownership, escalamiento, archivos, pedidos privados y auditoría |

Cada Skill tendrá su propio `SKILL.md` con metadatos `name` y `description`, instrucciones, criterios de aceptación y ejemplos cuando aporten valor. Se mantienen locales al repositorio, en `.agents/skills/` para Codex y `.claude/skills/` para Claude Code, con un mecanismo de sincronización documentado para no tener reglas divergentes. Las credenciales MCP se guardan fuera de Git.

### Instalación y control

Comandos de referencia del plan base (verificar CLI, nombre de Skill y destino antes de ejecutar; fijar revisión exacta del repositorio o herramienta en F1):

```bash
npx skills add https://github.com/angular/skills
npx skills add https://github.com/sivaprasadreddy/sivalabs-agent-skills --skill spring-boot
npx skills add supabase/agent-skills --skill supabase-postgres-best-practices
npx skills add addyosmani/web-quality-skills
```

Context7: seguir https://github.com/upstash/context7 para configurar el MCP de Codex/Claude Code. Playwright CLI: seguir su guía oficial de Skills, instalar una versión fijada y no confundir el CLI del agente con `@playwright/test` utilizado por CI. Docker Skills e Impeccable: verificar repositorio/distribución y revisión antes de copiar a las rutas locales. No se afirma que estén instaladas o disponibles en una cuenta concreta. Mantener un inventario con origen, commit/versión, licencia y destino; ejecutar herramientas externas con el mínimo privilegio. Evitar `@latest` en automatizaciones del proyecto.

### Archivos de instrucciones y documentación

| Archivo | Responsabilidad |
| --- | --- |
| `AGENTS.md` | Instrucciones para Codex |
| `CLAUDE.md` | Instrucciones para Claude Code |
| `PLANS.md` | Planes de implementación, fases, dependencias y aceptación |
| `docs/ARCHITECTURE.md` | Arquitectura y reglas técnicas |
| `docs/TECH_STACK.md` | Tecnologías y versiones exactas |
| `docs/BUSINESS_RULES.md` | Reglas comerciales del catálogo y pedidos |
| `SKILL.md` | Procedimientos especializados reutilizables |

`AGENTS.md` y `CLAUDE.md` referencian los mismos documentos, fijan comandos de build/test, rutas, límites de cambios, manejo de secretos y prohibición de modificar el alcance o dependencias sin aprobación. Las reglas del proyecto prevalecen sobre sugerencias genéricas de Skills de terceros. `docs/adr/` registra decisiones y cambios. Los archivos indicados son entregables de F1; este documento no pretende que ya existan.

### Descartadas

- Colecciones de cientos de Skills, generadores que impongan otra arquitectura y herramientas que dupliquen responsabilidades sin justificación.
- Skills de Redis, Kafka, Kubernetes o microservicios, que no forman parte del stack inicial.

## Decisiones pendientes

- [ ] ¿Cuál es la primera marca que se incorporará?
- [ ] ¿Se muestran los precios a todos? Propuesta: sí, según precio configurado en catálogo.
- [ ] ¿Hay stock propio o se compra a pedido?
- [ ] ¿A qué ciudades se envía y quién paga el envío? Propuesta: se acuerda por WhatsApp.
- [ ] ¿Un solo número de WhatsApp para todas las marcas? Propuesta: sí.
- [ ] ¿Qué dominio está libre y se va a usar?
- [ ] ¿Quién desarrolla y con cuántas horas por semana?
- [ ] ¿Salud Plena ya tiene logo y colores, o se diseñan desde cero?
- [ ] ¿Ya existe un Excel de productos? Si existe, la plantilla se adapta a sus columnas.

- [ ] ¿Se reutiliza el repositorio previo o se inicia uno nuevo?
- [ ] Aprobar la política de expiración de solicitudes y tokens, permisos y roles iniciales.
- [ ] Elegir proveedor SMTP y remitente, vigencia de verificación/reset, política de retención de datos y soporte para cuentas. Confirmar que registro y direcciones no son obligatorios para comprar.
- [ ] Aprobar política de sesión de cliente y ausencia de vinculación retroactiva de pedidos invitados en V1.

- [ ] Aprobar las versiones pendientes de fijar y verificar el stack con una instalación limpia en F1.

## Fuentes técnicas

Referencias de V2.0 conservadas y nuevas fuentes operativas. Las versiones concretas de V2.0 son propuestas heredadas: esta revisión no revalidó cada parche, disponibilidad de imagen ni BOM; F1 debe hacerlo contra fuentes oficiales antes de fijar el stack.

- [Angular: compatibilidad de versiones](https://angular.dev/reference/versions) y [releases](https://angular.dev/reference/releases); [Angular 22.3.0](https://github.com/angular/angular/releases/tag/22.3.0).
- [Node.js 24.24.0 LTS](https://nodejs.org/en/blog/release/v24.24.0).
- [Spring Boot 4.2.0 GA](https://spring.io/blog/2026/11/19/spring-boot-4-2-0-available-now/), [requisitos](https://docs.spring.io/spring-boot/system-requirements.html), [dependencias administradas](https://docs.spring.io/spring-boot/appendix/dependency-versions/coordinates.html).
- [PostgreSQL: política de versiones](https://www.postgresql.org/support/versioning/).
- [Eclipse Temurin](https://adoptium.net/marketplace), [Maven 3.9.15](https://maven.apache.org/docs/3.9.15/release-notes.html), [Apache POI](https://poi.apache.org/download.html), [springdoc-openapi](https://github.com/springdoc/springdoc-openapi).
- [Tailwind CSS releases](https://github.com/tailwindlabs/tailwindcss/releases), [Playwright releases](https://github.com/microsoft/playwright/releases), [Caddy releases](https://github.com/caddyserver/caddy/releases), [Docker Engine](https://docs.docker.com/engine/).
- [Angular SSR](https://angular.dev/guide/ssr), [Spring Security](https://docs.spring.io/spring-security/reference/), [Context7](https://github.com/upstash/context7), [AGENTS.md](https://agents.md/).

- [Docker Compose en producción](https://docs.docker.com/compose/how-tos/production/) y [orden de arranque](https://docs.docker.com/compose/how-tos/startup-order/).
- [PostgreSQL 18: Dockerfile oficial](https://github.com/docker-library/postgres/blob/master/18/trixie/Dockerfile) y [Spring Boot: migraciones](https://docs.spring.io/spring-boot/how-to/data-initialization.html).

- [Spring Security: gestión de sesiones](https://docs.spring.io/spring-security/reference/servlet/authentication/session-management.html), [protección CSRF](https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html) y [OWASP: recuperación de contraseña](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) (referencias consultadas para las nuevas reglas de autenticación; validar implementación específica del stack en F1/F2).

## Nota de revisión

Esta versión actualiza V3.0 e incorpora compra invitada y cuentas de cliente opcionales desde V1, conservando la hoja de ruta ejecutable, aislamiento Docker por entornos, criterios de calidad, contratos y decisiones operativas. No se ha implementado ni probado aún la aplicación; las estimaciones y configuraciones propuestas deben confirmarse en F0/F1. Se retiraron los apartados, configuraciones por marca, reglas automáticas de publicación y puertas de fase asociados a restricciones comerciales o sanitarias específicas; se conservan las páginas legales generales y los campos informativos de producto. La omisión de esos apartados no constituye una evaluación de obligaciones externas. Se mantienen la compra por WhatsApp, Excel y respaldos del alcance original. La implementación de combos se programa en V2; la seguridad dinámica, el modelado y los contratos se diseñan desde V1. El stack es una propuesta documentada, no una instalación ya probada.

**Cambios V4.0:** no se exige registro para comprar; se añaden cuentas, perfil, direcciones opcionales e historial, correo transaccional y recuperación; se amplían fases F1, F2, F6, F7, F8 y F10 sin cambiar su numeración. La estimación aumenta de 288–440 a 336–514 h orientativas para F0–F10. Favoritos y vinculación de pedidos previos se dejan en V2, fidelización en V3. Se conserva la matriz de versiones heredada; no se afirma que se haya instalado o reverificado cada dependencia en esta actualización.
