# Operación

Para quien administra la tienda y el servidor. Si algo falla, ve a la [guía de incidentes](BACKUP_RECOVERY.md#guía-de-incidentes).

## Cada día, en el panel

1. **Inicio:** solicitudes pendientes, cotizaciones enviadas y pedidos por cobrar.
2. **Pedidos:** confirma existencias, cotiza con el envío, comprueba en el banco cada abono antes de registrarlo y anota la entrega.
3. **Respaldos:** el último debe ser de hoy y decir «Con copia externa».

## Cada semana y cada mes

| Cuándo | Qué |
| --- | --- |
| Semana | Revisar los avisos recibidos y, en Auditoría, los cambios de precios, QR y roles |
| Semana | En Inicio, las búsquedas sin resultados: indican productos que conviene agregar o nombres que corregir |
| Mes | Desactivar en **Usuarios** a quien ya no trabaja |
| Mes | Probar una copia externa con `--check` |
| Mes | Aplicar actualizaciones del sistema operativo y publicar una versión con los parches que proponga Dependabot |

## Avisos

`scripts/watch.sh` corre cada 5 minutos fuera de la aplicación. Avisa una vez cuando algo falla, cada día mientras siga y cuando se resuelve: servicios caídos, 5 o más errores del servidor en 5 minutos, sitio o certificado con problemas, menos de 15 % de disco libre, respaldo fallido o de más de 26 horas, copia externa atrasada y restauración pedida.

Vive en el mismo servidor, así que **no puede avisar si el servidor entero se apaga**. Para eso configura un monitor externo gratuito que consulte `https://DOMINIO/api/v1/public/system/health`.

## Primera puesta en marcha

Necesitas: servidor Linux con Docker (4 GB de RAM y 40 GB de disco como mínimo orientativo), dominio en Cloudflare, proveedor SMTP, destino externo para las copias y las imágenes publicadas.

1. Crea el usuario `saludplena`, con permiso de usar Docker, y clona el repositorio en `/opt/saludplena` en la etiqueta que vas a desplegar.
2. Abre solo los puertos 22, 80 y 443. Docker publica puertos por encima de `ufw`: usa también el cortafuegos del proveedor.
3. `bash scripts/init-secrets.sh` crea secretos aleatorios. Copia la contraseña SMTP en `secrets/mail_password`. Guarda la carpeta en un gestor de contraseñas.
4. Copia `.env.example` a `.env` y completa la parte de producción, `ADMIN_EMAIL`, los avisos y la copia externa.
5. En Cloudflare apunta el dominio al servidor con **SSL/TLS → Full (strict)**. No actives la caché de HTML: las páginas de pedidos y de cuenta son privadas.
6. En el proveedor de correo agrega los registros SPF, DKIM y DMARC que indique y verifica el dominio.
7. `docker login ghcr.io` con un token que solo lea paquetes, y `bash scripts/deploy.sh prod release.yaml`.
8. Si ya cargaste la información en tu equipo, [restáurala aquí](BACKUP_RECOVERY.md#de-tu-equipo-al-servidor) y entra con tu usuario de siempre. Si empiezas de cero, entra al panel con `admin` y la contraseña de `secrets/bootstrap_admin_password`. Te pedirá otra.
9. Activa los temporizadores:

   ```bash
   sudo cp infrastructure/systemd/saludplena-* /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now saludplena-watch.timer saludplena-backup-copy.timer
   ```

10. Completa la [lista de salida](#lista-de-salida).

Staging es igual, con `staging` en lugar de `prod`, otro dominio, otros secretos y datos ficticios. Va en otro servidor: los dos usan los puertos 80 y 443. Nunca se indexa.

## Publicar y desplegar una versión

1. El responsable sube los cambios y espera la CI en verde.
2. El responsable sube la etiqueta: `git tag v1.0.0 && git push origin v1.0.0`. La acción **Publicar versión** analiza y publica las imágenes, y deja el archivo `release.yaml`. No despliega.
3. Copia `release.yaml` al servidor, actualiza allí el repositorio a esa etiqueta y ejecuta `bash scripts/deploy.sh staging release.yaml`. Prueba.
4. En producción: `bash scripts/deploy.sh prod release.yaml`. Respalda, migra, comprueba y vuelve solo si falla.
5. Para volver después: `bash scripts/deploy.sh prod --rollback`.

Durante el despliegue hay una pausa breve con la página de mantenimiento. Hazlo con pocas visitas.

## Datos personales

| Dato | Cuánto se conserva |
| --- | --- |
| Cuenta de cliente | Hasta que la persona pida la baja |
| Contacto y dirección en los pedidos | Igual; para invitados no hay borrado automático |
| Búsquedas y clics de WhatsApp | 13 meses, solo totales, sin datos de la persona |
| Sesiones, enlaces de correo y vistas previas de Excel | Se borran solos al vencer |
| Respaldos | Según el horario del panel y lo que configures en el destino externo |

**Baja de una cuenta:**

1. Comprueba que quien lo pide sea la persona: debe escribir desde el correo de la cuenta.
2. Termina o cancela sus pedidos en curso.
3. En **Clientes**, abre la cuenta, pulsa **Desactivar cuenta** y luego **Borrar datos personales**. Pide la contraseña de un administrador del sistema y no se puede deshacer.
4. Responde que los datos se borraron y que los respaldos antiguos vencen en las semanas siguientes.

Los pedidos conservan productos, importes, ciudad y fechas. Si restauras un respaldo anterior a una baja, repítela: en **Auditoría** busca `customer.erased` antes de restaurar.

La política de conservar 24 meses el contacto de los pedidos (D-38) sigue pendiente de validar con un asesor. Por eso no hay borrado automático.

## Lista de salida

- [ ] Textos legales revisados y publicados
- [ ] WhatsApp, ciudad y horario reales, probados desde un teléfono
- [ ] QR real cargado y escaneado con la aplicación del banco. La cuenta es la correcta
- [ ] Productos reales con foto y precio; ningún producto ni marca de prueba publicados
- [ ] Autorización para usar la marca y vender en línea (D-63)
- [ ] Registro, verificación y recuperación de cuenta probados con Gmail y Outlook; no llegan a spam
- [ ] Compra completa como invitado y con cuenta, en un teléfono
- [ ] Un respaldo con copia externa y su restauración probada con `--check`
- [ ] `bash scripts/watch.sh prod --print` responde «Todo bien.» y llegó un aviso de prueba
- [ ] `https://DOMINIO/robots.txt` permite indexar y `sitemap.xml` usa el dominio real
- [ ] Contraseña inicial cambiada y un segundo administrador creado
- [ ] Aprobación del responsable para abrir
