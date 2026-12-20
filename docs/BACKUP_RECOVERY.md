# Respaldos y recuperación

Para quien administra el servidor. Los comandos se ejecutan en `/opt/saludplena`. La operación diaria y la puesta en marcha están en [OPERATIONS.md](OPERATIONS.md).

## Qué se guarda y dónde

| Copia | Cuándo | Cuánto se conserva |
| --- | --- | --- |
| Diaria, en el servidor | A la hora elegida en **Panel → Respaldos** (2:30 al inicio) | 7 días y el último de cada una de 4 semanas. Se cambia en el panel |
| A mano y anterior a una restauración | Con el botón o el comando | 30 días. Se cambia en el panel |
| Externa, cifrada | Cada 15 minutos se envían las que falten | Lo decide el destino: configura allí el vencimiento |

Para quitar uno antes de tiempo, usa **Eliminar** en **Panel → Respaldos** (permiso `backups.delete`). Se borra del servidor en unos segundos y no se puede deshacer. La copia externa no se toca, y queda en **Auditoría** quién lo hizo.

El respaldo más nuevo nunca se borra, ni el que se pidió restaurar. Cada `.zip` contiene la base, las fotos y los QR; **incluye datos de clientes**. No incluye `secrets/`, `.env` ni los certificados: guarda esos archivos aparte, en un gestor de contraseñas.

**Objetivos:** perder como máximo 24 horas de datos y volver en menos de 2 horas.

## Configurar la copia externa

1. En **otro equipo**, crea el par de claves: `docker run --rm --entrypoint age-keygen saludplena/ops:local > clave-respaldos.txt`. Si no tienes esa imagen, instala `age` y usa `age-keygen`.
2. Guarda `clave-respaldos.txt` en dos lugares seguros fuera del servidor. **Sin ella no se pueden abrir las copias.**
3. En el `.env` del servidor pon la clave pública (empieza con `age1`) y el comando de envío:

   ```bash
   BACKUP_AGE_RECIPIENT=age1...
   BACKUP_UPLOAD_COMMAND='rclone copy "$1" externo:saludplena'
   ```

4. Aplica con `docker compose -p saludplena-prod -f compose.yaml -f compose.prod.yaml -f release-prod.yaml up -d ops` y prueba con `bash scripts/backup.sh prod now`. En el panel, el respaldo debe decir «Con copia externa».

Una vez al mes prueba una copia externa: `bash scripts/restore.sh prod copia.zip.age --key clave-respaldos.txt --check`. No cambia el sitio. Borra la clave del servidor al terminar.

## Restaurar

```bash
bash scripts/restore.sh prod --requested                  # el que se pidió en el panel
bash scripts/restore.sh prod saludplena-….zip             # uno guardado en el servidor
bash scripts/restore.sh prod /ruta/copia.zip.age --key /ruta/clave-respaldos.txt
bash scripts/restore.sh prod ARCHIVO --check              # solo comprobar
bash scripts/restore.sh prod --undo                       # volver a los datos anteriores
```

1. El script comprueba las huellas, restaura en una base aparte y compara conteos, fotos y permisos. La tienda sigue funcionando.
2. Pide escribir `RESTAURAR`, respalda lo actual y cambia los datos. Durante ese cambio los visitantes ven la página de mantenimiento.
3. Revisa productos, fotos y pedidos. Todos tienen que iniciar sesión otra vez.
4. Cuando esté comprobado, libera el espacio: `bash scripts/backup.sh prod drop-previous`. Después ya no se puede usar `--undo`.

**Se pierde lo registrado después del respaldo.** Antes de restaurar, anota los pedidos y pagos recientes.

## En tu equipo

Mientras la tienda funciona solo en tu equipo, los respaldos están dentro de Docker: **si Docker se reinstala o se borra su almacenamiento, se pierden con todo lo demás.** Descárgalos.

1. **Guardar:** en [Respaldos](https://localhost:8443/admin/respaldos) pulsa **Crear respaldo** y después **Descargar**. Hazlo cada vez que cargues información. Guarda el archivo en otro disco o en la nube, sin cambiarle el nombre y sin compartirlo: incluye datos de clientes.
2. **Recuperar:** con la tienda en marcha, en Git Bash y desde la carpeta del proyecto:

   ```bash
   bash scripts/restore.sh dev /c/Users/TU_USUARIO/Downloads/saludplena-….zip
   ```

   Tarda unos dos minutos. Para comprobar un archivo sin cambiar nada, añade `--check`.

Guarda aparte la carpeta `secrets/`. No hace falta para abrir un respaldo, pero sí para volver a arrancar con los volúmenes que ya existen.

### Guardar una copia probada en tu equipo

Con Docker y desarrollo en marcha, ejecuta en Git Bash desde la raíz del proyecto:

```bash
bash scripts/restore-drill.sh dev --save
```

El comando crea un respaldo nuevo y ensaya su restauración en un proyecto vacío de Docker. Comprueba marcas, fichas, fotos, precios, categorías, combos, textos, QR y configuración contra el origen. También prueba el rechazo de archivos dañados y la vuelta a los datos anteriores del proyecto de prueba. Evita editar el catálogo durante el ensayo para que la comparación use los mismos datos.

Solo si termina con «Simulacro correcto» conserva en `backups/` el mismo ZIP verificado. Esta carpeta queda fuera de Git y de los volúmenes de Docker, pero está en el mismo disco del proyecto. El ZIP contiene datos privados y se guarda sin cifrar. Conserva otra copia en almacenamiento privado y cifrado. La prueba de cifrado usa una carpeta temporal local y no envía archivos a terceros.

En [Respaldos](https://localhost:8443/admin/respaldos), abre **Datos del archivo** para consultar el nombre, la versión de la base y el SHA-256. Conserva el nombre del ZIP. Solo restaura copias de origen conocido.

## De tu equipo al servidor

Lo que cargues en tu equipo no se vuelve a cargar. El respaldo se abre en el servidor aunque sus claves sean otras; `scripts/release-drill.sh` lo comprueba.

| Viaja en el respaldo | Se configura en el servidor |
| --- | --- |
| Marcas, productos, combos, categorías, fotos y precios | Dominio y certificado |
| Ajustes, textos, páginas legales, plazos y QR de cobro | Correo (SMTP) |
| Usuarios del panel **con su contraseña**, roles y auditoría | `secrets/` y `.env` |
| Clientes y pedidos, también los de prueba | Copia externa y avisos |

1. En tu equipo, archiva o quita lo que sea de prueba y comprueba el WhatsApp y el QR.
2. Crea un respaldo y descárgalo.
3. Prepara el servidor con los pasos 1 a 7 de la [primera puesta en marcha](OPERATIONS.md#primera-puesta-en-marcha), con la **misma versión o una más nueva** que la de tu equipo.
4. Copia el archivo y restáuralo:

   ```bash
   scp saludplena-….zip saludplena@SERVIDOR:/tmp/
   bash scripts/restore.sh prod /tmp/saludplena-….zip      # en el servidor
   rm /tmp/saludplena-….zip
   ```

5. Entra al panel con **el usuario y la contraseña de tu equipo**; la de `secrets/bootstrap_admin_password` deja de servir. Si tu contraseña local era sencilla, cámbiala antes de abrir.
6. Sigue con los pasos 9 y 10 y la [lista de salida](OPERATIONS.md#lista-de-salida).

**Hazlo antes de abrir la tienda.** Restaurar reemplaza todo: los pedidos que ya hubiera en el servidor se perderían.

## Pasar a otro servidor

1. Prepara el servidor nuevo con los pasos de [OPERATIONS.md](OPERATIONS.md#primera-puesta-en-marcha), con la **misma versión o una más nueva** que la del respaldo.
2. En el viejo: `docker compose -p saludplena-prod -f compose.yaml -f compose.prod.yaml -f release-prod.yaml stop gateway` para que no entren pedidos, y después `bash scripts/backup.sh prod now`.
3. Copia el `.zip` (descárgalo del panel antes de detener el gateway, o usa la copia externa) y restáuralo en el nuevo.
4. Comprueba el sitio, cambia el DNS y conserva el servidor viejo detenido unos días.

## Guía de incidentes

Para ver qué pasa: `bash scripts/watch.sh prod --print`. En los comandos siguientes, `dc` es `docker compose -p saludplena-prod -f compose.yaml -f compose.prod.yaml -f release-prod.yaml`.

| Incidente | Qué hacer |
| --- | --- |
| **La base no arranca** | `dc logs --tail 50 db`. Si falta espacio, ver la fila siguiente. Si hay datos dañados, no borres el volumen: copia `pg_data` y restaura el último respaldo en un servidor o proyecto nuevo |
| **Disco lleno** | `df -h` y `docker system df`. Borra imágenes de versiones viejas con `docker image prune -a`, la base anterior con `backup.sh prod drop-previous` y, si hace falta, elimina respaldos o baja los días que se conservan en el panel. **Nunca** `down -v` ni `prune --volumes` |
| **La tienda no responde y el panel sí** | `dc restart storefront`. Si se repite, `dc logs storefront` y vuelve a la versión anterior |
| **Una versión nueva falla** | `bash scripts/deploy.sh prod --rollback` |
| **Datos borrados o cambiados por error** | Mira primero **Auditoría**. Si afecta a pocos productos, corrígelos a mano. Si no, restaura |
| **El respaldo falla** | El motivo está en **Panel → Respaldos**; el detalle, en `dc logs ops` |
| **La copia externa no llega** | `bash scripts/backup.sh prod copy` muestra el error. Suele ser la credencial de `rclone` o espacio en el destino |
| **El QR de cobro no es el correcto** | Cámbialo en **Ajustes → Pedidos y QR**. El panel lista los pedidos que todavía muestran el anterior: envíales otra cotización. Revisa en Auditoría quién lo cambió |
| **Certificado por vencer** | Caddy lo renueva solo. Si avisa, `dc logs gateway` y comprueba que el dominio apunte a este servidor y que el puerto 80 esté abierto |
| **El dominio venció** | Renuévalo con el registrador. El sitio vuelve solo al actualizarse el DNS |
| **El correo no sale** | Las compras siguen funcionando. Revisa el proveedor, `MAIL_*` y `secrets/mail_password`; los pendientes se reintentan |
| **Se perdió el servidor** | Servidor nuevo, secretos guardados aparte, misma versión y `restore.sh` con la última copia externa |
| **Sospecha de acceso indebido** | Detén el gateway, conserva los logs, cambia todos los secretos y las contraseñas del panel, revisa Auditoría y restaura solo si hay cambios |

### Cambiar un secreto

| Secreto | Pasos |
| --- | --- |
| `db_app_password`, `db_migrator_password`, `db_superuser_password` | `dc exec db psql -U postgres`, `\password saludplena_app` (o el usuario que toque), escribe el valor nuevo en el archivo y `dc up -d --force-recreate` |
| `app_encryption_key` | Cambia el archivo y recrea el backend. Se descartan los correos que aún no salieron |
| `mail_password` | Cámbialo en el proveedor y en el archivo, y recrea el backend |
| Clave de respaldos | Crea otro par, cambia `BACKUP_AGE_RECIPIENT` y recrea `ops`. Conserva la clave vieja mientras existan copias cifradas con ella |

## Registros y secretos

- Cada servicio guarda hasta 3 archivos de 10 MB. Los de la aplicación no contienen contraseñas, cookies, tokens ni datos de los pedidos. El gateway registra direcciones IP y páginas visitadas.
- No pegues `.env`, `secrets/` ni un respaldo en chats o tickets.
- Los respaldos descargados quedan anotados en **Auditoría**, con quién lo hizo.

## Límites conocidos

- **Un solo servidor es un único punto de falla.** Si se cae, la tienda no está disponible hasta recuperarlo.
- Los tiempos medidos en [F09.md](phases/F09.md) son con pocos datos. Repite `scripts/restore-drill.sh` cuando el catálogo crezca.
