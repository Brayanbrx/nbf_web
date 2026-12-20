package bo.saludplena.brands;

/** Contraste WCAG 2.x y distancia perceptual CIEDE2000 entre colores {@code #rrggbb}. */
final class ColorMath {

    private ColorMath() {
    }

    /** Razón de contraste, de 1 (iguales) a 21 (blanco y negro). */
    static double contrast(String first, String second) {
        double a = luminance(first);
        double b = luminance(second);
        return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    }

    static double deltaE2000(String first, String second) {
        return deltaE2000(lab(first), lab(second));
    }

    /** Sharma, Wu y Dalal (2005). Recibe colores en CIELAB. */
    static double deltaE2000(double[] lab1, double[] lab2) {
        double c1 = Math.hypot(lab1[1], lab1[2]);
        double c2 = Math.hypot(lab2[1], lab2[2]);
        double meanC7 = Math.pow((c1 + c2) / 2, 7);
        double g = 0.5 * (1 - Math.sqrt(meanC7 / (meanC7 + Math.pow(25, 7))));
        double a1 = lab1[1] * (1 + g);
        double a2 = lab2[1] * (1 + g);
        double c1p = Math.hypot(a1, lab1[2]);
        double c2p = Math.hypot(a2, lab2[2]);
        double h1 = hue(a1, lab1[2]);
        double h2 = hue(a2, lab2[2]);

        double deltaL = lab2[0] - lab1[0];
        double deltaC = c2p - c1p;
        double deltaHue = 0;
        double meanHue = h1 + h2;
        if (c1p * c2p != 0) {
            deltaHue = h2 - h1;
            if (deltaHue > 180) {
                deltaHue -= 360;
            } else if (deltaHue < -180) {
                deltaHue += 360;
            }
            if (Math.abs(h1 - h2) <= 180) {
                meanHue = (h1 + h2) / 2;
            } else {
                meanHue = (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2;
            }
        }
        double deltaH = 2 * Math.sqrt(c1p * c2p) * Math.sin(Math.toRadians(deltaHue / 2));

        double meanL = (lab1[0] + lab2[0]) / 2;
        double meanC = (c1p + c2p) / 2;
        double t = 1 - 0.17 * Math.cos(Math.toRadians(meanHue - 30)) + 0.24 * Math.cos(Math.toRadians(2 * meanHue))
                + 0.32 * Math.cos(Math.toRadians(3 * meanHue + 6))
                - 0.20 * Math.cos(Math.toRadians(4 * meanHue - 63));
        double l50 = Math.pow(meanL - 50, 2);
        double sl = 1 + 0.015 * l50 / Math.sqrt(20 + l50);
        double sc = 1 + 0.045 * meanC;
        double sh = 1 + 0.015 * meanC * t;
        double c7 = Math.pow(meanC, 7);
        double rt = -2 * Math.sqrt(c7 / (c7 + Math.pow(25, 7)))
                * Math.sin(Math.toRadians(60 * Math.exp(-Math.pow((meanHue - 275) / 25, 2))));
        return Math.sqrt(Math.pow(deltaL / sl, 2) + Math.pow(deltaC / sc, 2) + Math.pow(deltaH / sh, 2)
                + rt * (deltaC / sc) * (deltaH / sh));
    }

    private static double hue(double a, double b) {
        if (a == 0 && b == 0) {
            return 0;
        }
        double degrees = Math.toDegrees(Math.atan2(b, a));
        return degrees < 0 ? degrees + 360 : degrees;
    }

    private static double luminance(String hex) {
        double[] rgb = linear(hex);
        return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    }

    private static double[] linear(String hex) {
        double[] rgb = new double[3];
        for (int i = 0; i < 3; i++) {
            double value = Integer.parseInt(hex.substring(1 + i * 2, 3 + i * 2), 16) / 255.0;
            rgb[i] = value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
        }
        return rgb;
    }

    /** sRGB → CIELAB con iluminante D65. */
    private static double[] lab(String hex) {
        double[] c = linear(hex);
        double x = f((0.4124564 * c[0] + 0.3575761 * c[1] + 0.1804375 * c[2]) / 0.95047);
        double y = f(0.2126729 * c[0] + 0.7151522 * c[1] + 0.0721750 * c[2]);
        double z = f((0.0193339 * c[0] + 0.1191920 * c[1] + 0.9503041 * c[2]) / 1.08883);
        return new double[] {116 * y - 16, 500 * (x - y), 200 * (y - z)};
    }

    private static double f(double t) {
        return t > 216.0 / 24389 ? Math.cbrt(t) : (24389.0 / 27 * t + 16) / 116;
    }
}
