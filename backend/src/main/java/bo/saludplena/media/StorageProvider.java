package bo.saludplena.media;

import java.nio.file.Path;
import java.time.Instant;
import java.util.List;

/** Almacén de archivos. Hoy, un volumen local; después puede ser un servicio de objetos. */
interface StorageProvider {

    /** Guarda el original de un archivo en la zona privada. */
    void storeOriginal(String assetKey, String extension, Path source);

    byte[] readOriginal(String assetKey);

    /** Guarda una variante en la zona pública y devuelve su clave. */
    String storeVariant(String assetKey, String fileName, Path source);

    /** Borra el original y las variantes. No falla si ya no existen. */
    void delete(String assetKey);

    String publicUrl(String variantKey);

    /** Claves guardadas antes de la fecha indicada, para localizar restos sin registro en la base. */
    List<String> keysStoredBefore(Instant limit);
}
