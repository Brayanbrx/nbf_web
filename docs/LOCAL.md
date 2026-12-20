# Preparar una marca sin desplegar

La [tienda](https://localhost:8443/) y el [panel](https://localhost:8443/admin/) funcionan en este equipo. Si Docker se reinició, ejecuta `.\scripts\dev-up.ps1` en PowerShell desde el proyecto. El correo de prueba llega a [Mailpit](https://localhost:8443/mailpit/).

## Antes de cargar datos

1. Guarda una copia del estado actual desde [Respaldos](https://localhost:8443/admin/respaldos). Descárgala y conserva su nombre.
2. Revisa las marcas de demostración y el combo que las utiliza. Archiva lo que no deba verse cuando termines de probar. Archivar conserva el registro y el respaldo lo seguirá incluyendo.
3. Abre la ficha de la marca existente antes de crear otra. Si ya existe como borrador, completa esa ficha. Mientras siga en borrador, su enlace público devuelve 404.

## Qué se edita desde el panel

| Sección | Datos |
| --- | --- |
| [Sitio](https://localhost:8443/admin/ajustes/sitio) | Nombre, presentación, WhatsApp, correo público, ciudad, dirección, horario y redes. El nombre también se usa en los correos de cuenta y en las instrucciones del Excel |
| [Página de inicio](https://localhost:8443/admin/pagina-de-inicio) | Colores, letra, esquinas y secciones de la tienda. Para cambiar las imágenes principales, abre «Portada». Usa «Vista previa» antes de «Guardar página» |
| [Textos](https://localhost:8443/admin/ajustes/textos) | Título y texto de portada, introducción y pasos de compra, preguntas frecuentes |
| [Pedidos y pagos](https://localhost:8443/admin/ajustes/pedidos) | Plazos, límites, datos obligatorios, pago en efectivo y QR de cobro. Verifica la cuenta de destino antes de cobrar |
| [Marcas](https://localhost:8443/admin/marcas) | Datos, logo, apariencia, secciones, destacados y tipo de cambio. Revisa la moneda al crear la marca, porque después queda fija |
| [Categorías](https://localhost:8443/admin/categorias) y [objetivos](https://localhost:8443/admin/objetivos) | Clasificación compartida entre marcas. Crea las opciones antes de importar |
| [Productos](https://localhost:8443/admin/productos) | Fichas, disponibilidad, precios y fotos. En la pestaña Página: frase destacada, secciones, videos y preguntas frecuentes. [Excel](https://localhost:8443/admin/productos/excel) identifica por marca y código. Comprueba la vista previa y los errores antes de confirmar. Las [fotos ZIP](https://localhost:8443/admin/productos/fotos) se cargan aparte |
| [Combos](https://localhost:8443/admin/combos) | Componentes, cantidades, precio y fotos |
| [Páginas legales](https://localhost:8443/admin/paginas) | Contenido y publicación de cada página |
| [Respaldos](https://localhost:8443/admin/respaldos) | Creación, descarga, eliminación, horario, conservación y solicitud de restauración |

Los permisos del rol determinan qué opciones aparecen. La identidad institucional, el código de la interfaz, la moneda de cobro en bolivianos y las reglas de seguridad forman parte de la aplicación. Dominio, certificados, credenciales, envío de correo y destino de copia externa se configuran en cada instalación.

## Verificar y trasladar

1. Revisa los datos de contacto, las imágenes, el total en Bs y el QR. Comprueba en una ventana nueva la [tienda](https://localhost:8443/), el [catálogo](https://localhost:8443/productos) y los [combos](https://localhost:8443/combos). Las cotizaciones previas conservan su precio y QR.
2. Al terminar la carga, genera una copia nueva. Para obtener un ZIP ensayado en una instalación vacía, usa [la comprobación local](BACKUP_RECOVERY.md#guardar-una-copia-probada-en-tu-equipo). La exportación de Excel solo contiene datos del catálogo.
3. Cuando se autorice el despliegue, sigue [el traslado al servidor](BACKUP_RECOVERY.md#de-tu-equipo-al-servidor) antes de abrir pedidos. La restauración sustituye los datos del destino. Viajan las cuentas, credenciales de acceso del panel, clientes y pedidos de prueba. Los secretos de infraestructura, las sesiones y las importaciones pendientes quedan fuera.
4. Comprueba los productos y sus imágenes con las credenciales de tu equipo. Conserva la instalación local y la copia hasta verificar el destino.
