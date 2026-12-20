package bo.saludplena.media;

/** El archivo no es una imagen utilizable. El mensaje se muestra a quien lo subió. */
class InvalidImageException extends RuntimeException {

    InvalidImageException(String message) {
        super(message);
    }
}
