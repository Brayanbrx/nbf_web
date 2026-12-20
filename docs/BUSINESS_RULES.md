# Reglas de negocio

Reglas vinculantes extraídas del [Plan v4.0](../Plan%20Salud%20Plena%20v4.0.md) y de las decisiones de F0 ([F00.md](phases/F00.md)). Si una regla cambia, se actualiza aquí y en una ADR. No duplica el plan: remite a sus secciones.

## Principios

1. **Un solo comercio, varias marcas.** No es multitenant ni marketplace: una operación, una base, un carrito, un flujo de pedidos.
2. **Comprar no exige cuenta.** Invitado por defecto; la cuenta es opcional y comparte el mismo núcleo de pedidos (ADR-0005).
3. **La web registra, WhatsApp cierra.** Abrir WhatsApp o mostrar el QR no cambia el estado de un pedido. El pago se verifica a mano.

## Dinero y precios

- Moneda de venta: **BOB (Bs)**. Persistencia `NUMERIC(12,2)`, Java `BigDecimal`, API como string decimal. Prohibido `double`/`float` (prueba automática).
- La API es la única fuente de verdad de precios, subtotales, envío y total; nunca acepta importes calculados por el cliente.
- **Precio base por marca y tipo de cambio** (ADR-0007, D-18): cada producto guarda su precio en la moneda de su marca; el servidor calcula `price = round(base_price × exchange_rate, 2, HALF_UP)`. El tipo de cambio se edita por marca en el panel, con vista previa, confirmación, auditoría y aviso si varía más del 20 %.
- **Solo precio público** en la tienda (D-19). Sin precios por tipo de cliente, puntos ni precios de inscripción en V1.
- Los pedidos guardan snapshots de precios y nombres; cambiar precios o tipo de cambio nunca altera pedidos registrados ni cotizaciones aceptadas o pagadas.

## Personal y cuentas

- Un usuario del panel tiene **un rol**; los permisos salen del rol. Los roles se crean en el panel; los permisos posibles los define el sistema.
- El rol «Administrador del sistema» está protegido y siempre queda al menos un administrador activo. Un rol con usuarios no se elimina.
- Las contraseñas temporales del personal se muestran una sola vez, valen 24 h y obligan a elegir otra al entrar.
- La cuenta de cliente es voluntaria y se activa al confirmar el correo. Ni el registro ni la recuperación revelan si un correo ya tiene cuenta.
- Cada cliente guarda hasta 20 direcciones, con una predeterminada como máximo.

## Marcas

- Estados: borrador, publicada y archivada. Solo las publicadas se ven en la tienda. Para archivar una marca, antes hay que retirarla.
- Publicar exige descripción y logo. Los avisos de contraste o de parecido con el azul de Salud Plena se muestran antes, pero no lo impiden.
- La moneda de los precios se elige al crear la marca y no cambia en V1. El tipo de cambio exige su propio permiso y deja historial.
- Una dirección que ya fue pública sigue llevando a su marca y no la puede usar otra.

- La página de una marca muestra las secciones del panel en su orden. Si falta la portada, la historia o los productos, se completan con su nombre, su descripción y sus productos más nuevos.
- Los videos de una marca son de YouTube y se guardan como enlace. El reproductor se carga solo cuando el visitante lo pulsa. Un producto protagonista muestra su precio vigente y se oculta si deja de estar publicado.
- Con una sola marca publicada, «Marcas» abre directamente su página.

## Ajustes y páginas legales

- **Página de inicio** admite hasta 20 secciones, con al menos una visible. La portada, los objetivos, las marcas, los destacados, las novedades, los combos y los pasos de compra se pueden mover, ocultar o quitar. Cada uno aparece como máximo una vez. Los bloques sin artículos publicados se omiten. Si no queda contenido se ofrece un enlace al catálogo.
- La portada comparte título, texto y versión con «Ajustes → Textos». Guardar en una pantalla invalida una edición anterior abierta en la otra. Ocultar la portada conserva su texto en el panel y lo retira del sitio público.

- El nombre del sitio, el contacto y las redes se cambian en el panel (permiso `settings.update`) y se aplican al momento. Lo que está vacío no se muestra.
- **Ajustes → Textos:** título y texto de la portada, presentación de «Cómo comprar», de 1 a 8 pasos y hasta 30 preguntas frecuentes. Sin preguntas, esa parte no aparece.
- Términos, privacidad y aviso sobre suplementos se entregan como borradores. Solo aparecen en la tienda cuando el responsable los revisa y los publica (permiso `content.update`).

## Categorías y objetivos de bienestar

- Son comunes a todas las marcas. Las categorías admiten tres niveles y ninguna puede quedar dentro de sí misma.
- No se borran: se desactivan. Una categoría con subcategorías activas no se puede desactivar hasta moverlas.

## Imágenes

- JPG, PNG o WebP de hasta 15 MB y 40 megapíxeles. Se publican versiones sin datos de cámara ni ubicación; el original queda privado.
- El QR de cobro nunca tiene versión pública. Una imagen en uso no se puede eliminar.

## Catálogo

- Publicar un producto exige categoría activa, precio y al menos una foto. Se ve en la tienda cuando su marca también está publicada.
- Un producto no cambia de marca. Su primera foto es la principal; admite hasta 10.
- El precio se escribe en la moneda de la marca y exige su propio permiso, `products.price.update`. La API rechaza un precio en bolivianos enviado por el panel.
- Una categoría con productos sin archivar no se puede desactivar hasta moverlos.
- Destacados: hasta 12 por marca, en el orden elegido. La portada alterna los de todas las marcas, hasta 8. Relacionados: misma categoría u objetivo.
- La página de un producto admite una frase destacada y hasta 15 secciones. Las preguntas frecuentes son una sola sección y van siempre al final. Los videos siguen la misma regla que en las marcas.
- Publicación (`DRAFT`, `PUBLISHED`, `ARCHIVED`) independiente de disponibilidad (`AVAILABLE`, `ON_REQUEST`, `OUT_OF_STOCK`).
- `OUT_OF_STOCK` bloquea el pedido de ese producto; `ON_REQUEST` permite solicitar confirmación.
- Los productos no se borran: se archivan y se pueden recuperar.
- Identidad: `UNIQUE(brand_id, sku)` y slug global único; cambiar slug crea redirección 301. El SKU se guarda en mayúsculas.

## Combos

- Un combo reúne hasta 20 productos de una o varias marcas, con su cantidad. No lleva otros combos dentro y no pertenece a una marca.
- **Precio:** la suma de sus productos, que se actualiza sola, o un precio fijo en bolivianos, que no sigue al tipo de cambio. Cambiarlo exige `bundles.price.update`.
- Publicar exige al menos un producto, que todos estén a la venta en la tienda y al menos una foto.
- Si un producto o su marca dejan de estar publicados, el combo se oculta hasta que vuelvan. Si un producto se agota, el combo se ve como agotado y no se puede pedir.
- El pedido guarda lo que llevaba el combo y su precio. Editarlo después no cambia lo vendido, y el vendedor cotiza con el precio del pedido.
- No se borran: se archivan. Cambiar la dirección deja una redirección 301.

## Pedidos (resumen; detalle en el plan, sección "Carrito, pedidos, WhatsApp y QR")

- Estados: `PENDING_CONFIRMATION → PENDING_ACCEPTANCE → CONFIRMED → PAID → SHIPPED → DELIVERED`, más `CANCELLED`, `EXPIRED`, `REFUNDED`. Cualquier otra transición es 409.
- El QR solo se entrega tras aceptar la cotización vigente (`CONFIRMED`), mientras dure el plazo de pago, y solo lo sirve el backend con autorización.
- **Solicitud:** la ciudad es siempre obligatoria, porque de ella depende el envío. El nombre y el teléfono se pueden exigir desde los ajustes. Como invitado, el pedido nunca se asocia a una cuenta, aunque haya una sesión abierta. Con cuenta, la identidad sale de la sesión.
- **Precios:** salen siempre del servidor. Si algo cambió desde que la persona lo vio, no se registra nada: se explica cada cambio y se pide confirmar.
- **Copia:** el pedido guarda nombre, SKU, marca, precio y dirección tal como eran. Esas líneas no se pueden modificar.
- **Vigencia del enlace:** al atender el pedido solo se prorroga un enlace activo. Si ya venció, el vendedor puede emitir otro. La cuenta conserva el historial, la aceptación y el acceso al QR según el estado del pedido.
- Un mismo envío crea un solo pedido, aunque se repita. Token privado de 256 bits guardado como hash ([ADR-0009](adr/0009-enlace-privado-del-pedido.md)).
- **Ajustes → Pedidos y pagos** (`settings.update`): plazos de la solicitud (72 h), de la cotización (24 h) y del pago (48 h), vigencia del enlace (7 días), unidades por producto (99), productos por pedido (30), datos obligatorios, y si se acepta efectivo y con qué condiciones. Un cambio no altera los plazos que ya corren.
- Una tarea vence cada 5 minutos las solicitudes y cotizaciones fuera de plazo. Un pedido aceptado no vence solo ([ADR-0010](adr/0010-cotizacion-y-pago.md)).
- **Cotización:** cada propuesta es una revisión que no se modifica. Cambiar un total ya aceptado exige un motivo y volver a pedir la aceptación.
- **Pago:** quien tiene `payments.verify` registra el pago después de ver el abono en el banco o de recibir el efectivo, por el total exacto y una sola vez, e indica el medio. El efectivo no lleva número de operación ([ADR-0013](adr/0013-pago-en-efectivo.md)). La captura que envía el cliente no es una prueba de pago.
- **Devolución** (`payments.refund`): completa, con motivo, desde pagado, enviado o entregado. Registra lo que ya se devolvió; no mueve dinero.
- **Entrega:** un pedido pagado puede pasar directo a entregado si se retira en persona.
- **QR de cobro:** uno para todas las marcas. Cambiarlo exige `settings.qr.update` y la contraseña. Sin QR no se puede cotizar. Cada cotización conserva el suyo.
- «Volver a comprar» pone en el carrito lo que sigue disponible, con los precios de hoy. No crea ningún pedido.
- Si la API falla, se ofrece consultar por WhatsApp sin referencia y el carrito se conserva.

## Primera marca

ForeverGreen (D-10): moneda base USD, tipo de cambio inicial 9,80; solo presentaciones de 1 sobre con precio público (D-60). Está publicada en la instalación local. Ver [catalog/forevergreen](catalog/forevergreen/README.md).

## Importación de productos y fotos

- Marca y código identifican al producto. Importar crea borradores y actualiza; nunca publica, archiva ni elimina.
- Una celda vacía conserva el dato. La marca, la categoría y los objetivos deben existir.
- El precio base va en la moneda de la marca. El archivo no puede cambiar el tipo de cambio. Solo se guarda el precio en bolivianos que se mostró en la vista previa.
- Lo que otra persona cambió después de la vista previa no se sobrescribe: la fila se rechaza con su motivo.
- Cambiar precios o productos estrella desde Excel exige los mismos permisos que en el panel.
- En el ZIP de fotos, `CÓDIGO.jpg` es la principal y `CÓDIGO-2.jpg` la segunda; reemplazan la que ocupa ese lugar.

## Respaldos y datos personales

- Se crea un respaldo diario a la hora elegida en el panel. Al inicio se conservan 7 días, 4 semanas y 30 días de los creados a mano; se cambia en **Respaldos**.
- Un respaldo se puede eliminar en el panel con el permiso `backups.delete`. El más nuevo y el que se pidió restaurar no se pueden eliminar.
- Restaurar reemplaza todo por lo que había en el respaldo. Se pide en el panel y lo ejecuta quien administra el servidor.
- **Baja de una cuenta:** borra nombre, correo, teléfono y direcciones, también en sus pedidos. Los pedidos conservan productos, importes, ciudad y fechas. Exige la cuenta desactivada y ningún pedido en curso. No se puede deshacer y el correo queda libre.
- Conservar 24 meses el contacto de los pedidos (D-38) está pendiente de validar; no hay borrado automático.
