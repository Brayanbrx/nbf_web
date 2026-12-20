package bo.saludplena.support;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.Random;
import javax.imageio.ImageIO;

/** Imágenes de prueba generadas en el momento: ningún archivo real de marcas en los fixtures. */
public final class TestImages {

    /** Texto que las pruebas buscan en las variantes para comprobar que el EXIF desaparece. */
    public static final String EXIF_MARKER = "CAMARA-PRIVADA-DE-PRUEBA";

    private TestImages() {
    }

    /** Cada llamada da un archivo distinto: el contenido es aleatorio. */
    public static byte[] jpeg(int width, int height) {
        return encode(paint(width, height, BufferedImage.TYPE_INT_RGB), "jpg");
    }

    public static byte[] png(int width, int height) {
        return encode(paint(width, height, BufferedImage.TYPE_INT_ARGB), "png");
    }

    /** PNG de un bit: ocupa muy poco aunque declare muchísimos píxeles. */
    public static byte[] hugeBlankPng(int width, int height) {
        return encode(new BufferedImage(width, height, BufferedImage.TYPE_BYTE_BINARY), "png");
    }

    /** JPEG con EXIF: orientación 6 (girar 90°) y una cámara que no debe publicarse. */
    public static byte[] sidewaysJpegWithExif(int width, int height) {
        byte[] jpeg = jpeg(width, height);
        byte[] model = (EXIF_MARKER + "\0").getBytes(StandardCharsets.US_ASCII);
        ByteArrayOutputStream tiff = new ByteArrayOutputStream();
        tiff.writeBytes(new byte[] {'M', 'M', 0, 42, 0, 0, 0, 8, 0, 2});
        tiff.writeBytes(new byte[] {0x01, 0x10, 0, 2, 0, 0, 0, (byte) model.length, 0, 0, 0, 38});
        tiff.writeBytes(new byte[] {0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0});
        tiff.writeBytes(new byte[] {0, 0, 0, 0});
        tiff.writeBytes(model);
        int length = 2 + 6 + tiff.size();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(jpeg, 0, 2);
        out.writeBytes(new byte[] {(byte) 0xff, (byte) 0xe1, (byte) (length >> 8), (byte) length});
        out.writeBytes(new byte[] {'E', 'x', 'i', 'f', 0, 0});
        out.writeBytes(tiff.toByteArray());
        out.write(jpeg, 2, jpeg.length - 2);
        return out.toByteArray();
    }

    private static BufferedImage paint(int width, int height, int type) {
        BufferedImage image = new BufferedImage(width, height, type);
        Graphics2D g = image.createGraphics();
        Random random = new Random();
        for (int i = 0; i < 60; i++) {
            g.setColor(new Color(random.nextInt(0xffffff)));
            g.fillOval(random.nextInt(width), random.nextInt(height), width / 5, height / 5);
        }
        g.dispose();
        return image;
    }

    private static byte[] encode(BufferedImage image, String format) {
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(image, format, out);
            return out.toByteArray();
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        }
    }
}
