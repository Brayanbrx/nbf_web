# ADR-0011 — Respaldos, restauración y despliegue

**Estado:** Aceptada (2026-12-19) · **Fecha:** 2026-12-19

## Contexto

Un solo servidor guarda la base y las fotos. Hay que poder recuperarlas en otro, sin que una falla del backend permita borrar respaldos o tomar el control del servidor. El plan pedía que el panel solicite y que una persona autorizada ejecute.

## Decisión

- **Un servicio aparte, `ops`, crea los respaldos.** No publica puertos, no sale a internet y no recibe el socket de Docker. Lee las fotos y escribe en `backup_data`.
- **El backend solo registra solicitudes y descarga.** Monta `backup_data` en lectura y la base le impide modificar la lista de respaldos.
- **Restaurar se hace en el servidor** con `scripts/restore.sh`. El panel solo puede pedirlo, con la contraseña de un administrador del sistema. El servicio `restore`, el único con la clave del superusuario, existe mientras dura la orden.
- **Se restaura en una base aparte y se comprueba antes de cambiar nada.** Después se intercambian los nombres de las dos bases. La anterior se conserva y `--undo` vuelve a ella.
- **El respaldo es un `.zip`** con la base (`pg_dump`), las fotos que la base menciona, un manifiesto y las huellas SHA-256. No lleva secretos, sesiones ni correos pendientes.
- **La copia externa se cifra con una clave pública.** La privada no está en el servidor, así que quien lo controle no puede leer las copias enviadas.
- **Se despliega por digest** con un archivo que genera la CI. `scripts/deploy.sh` respalda, migra, comprueba y, si falla, vuelve a las imágenes anteriores. Nunca revierte la base.

## Diferencia con el plan

El plan ponía el horario en un temporizador del servidor. Aquí lo decide `ops` con el horario del panel, para poder cambiarlo sin entrar al servidor. El servidor conserva dos temporizadores: la copia externa y los avisos.

## Consecuencias

- **Cada migración debe funcionar también con la versión anterior del backend.** Se añade primero y se quita en una versión posterior.
- Sin la clave privada de `age`, las copias externas no se pueden abrir.
- Subir un respaldo desde el navegador no está disponible: se copia al servidor y se pasa su ruta a `restore.sh`.
- Los datos borrados a pedido de una persona siguen en los respaldos hasta que vencen.

## Ampliación del 2026-12-20: eliminar desde el panel

El responsable pidió poder eliminar respaldos en el panel. Se mantiene el reparto: el backend solo anota el pedido (la base le permite escribir `delete_requested_at` y `delete_requested_by`, nada más) y `ops` borra el archivo. `ops` nunca borra el más nuevo ni el que se pidió restaurar.

Cambia el riesgo: quien controle el backend o una cuenta con `backups.delete` puede hacer borrar los respaldos anteriores al último. La copia externa queda fuera de su alcance.

## Alternativas descartadas

- **Dar a la aplicación acceso a Docker o al superusuario:** una falla en la web daría el control del servidor.
- **Restaurar encima de la base en uso:** un archivo dañado dejaría la tienda sin datos.
- **Revertir migraciones al volver de versión:** perdería lo registrado desde el despliegue.
