package bo.saludplena.catalog;

/** Independiente de la publicación: un producto publicado puede estar agotado. */
public enum Availability {
    AVAILABLE,
    /** Se puede pedir; el vendedor confirma si lo consigue. */
    ON_REQUEST,
    OUT_OF_STOCK
}
