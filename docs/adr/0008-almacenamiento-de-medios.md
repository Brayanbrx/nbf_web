# ADR-0008 — Almacenamiento y tratamiento de imágenes

**Estado:** Aceptada (implementada en F3) · **Fecha:** 2026-12-19

## Contexto

El panel recibe logos, banners, fotos de productos y, más adelante, el QR de cobro. Los originales pueden llevar datos de la cámara o la ubicación, y el QR no debe ser público. La tienda necesita versiones ligeras. V1 funciona en un solo servidor.

## Decisión

- **Volumen local `media_data`** detrás de la interfaz `StorageProvider`:
  - `private/<clave>/original.<ext>`: el archivo tal como se subió. Solo lo ve el backend.
  - `public/<clave>/<ancho>.<formato>`: variantes. El gateway monta únicamente esta carpeta, en modo lectura.
- **Claves aleatorias** de 128 bits. El nombre original se guarda como texto para reconocer la imagen en el panel y nunca forma parte de una ruta.
- **Las variantes no cambian nunca:** reemplazar una imagen crea otra clave. Por eso se sirven con `Cache-Control: immutable`.
- **libvips en un proceso aparte**, sin shell, con límites de tiempo, memoria y CPU, y de uno en uno. Solo acepta JPG, PNG y WebP, reconocidos por su contenido.
- **Formularios con archivos:** el backend solo los acepta en `POST /api/v1/admin/media`. En cualquier otra ruta responde 415 sin leer el cuerpo, y la subida comprueba CSRF y sesión antes de guardar nada en disco.
- **Orden de escritura:** primero todos los archivos y después la base, en una transacción. La base nunca apunta a una imagen que no existe. Una tarea diaria borra los archivos de más de 24 h sin registro.
- **Borrado:** las claves foráneas impiden eliminar una imagen en uso.
- Cada imagen se sube con un uso (`LOGO`, `FAVICON`, `BANNER_DESKTOP`, `BANNER_MOBILE`, `PRODUCT`, `QR`), que fija su tamaño mínimo y sus variantes. `QR` no genera variantes y exige el permiso `settings.qr.update`.

## Consecuencias

- El volumen forma parte del respaldo, junto con la base (F9). Respaldar uno sin el otro deja imágenes rotas.
- Pasar a un almacén de objetos exige otra implementación de `StorageProvider` y copiar los archivos.
- Con varias réplicas del backend haría falta un almacén compartido.
- Las subidas se procesan en la misma petición. Si se suben muchas a la vez, esperan su turno hasta 30 s y después reciben un aviso para reintentar.

## Alternativas descartadas

- **Guardar las imágenes en PostgreSQL:** encarece los respaldos y obliga a servirlas desde el backend.
- **S3 o similar desde el inicio:** un servicio y un coste más, sin necesidad en V1.
- **SVG para logos:** el plan admite «SVG saneado o PNG/WebP». Sanear SVG bien exige una dependencia nueva y deja más superficie de ataque.
- **Procesar imágenes dentro de la JVM:** Java no trae AVIF, y un archivo malicioso podría agotar la memoria del backend.
