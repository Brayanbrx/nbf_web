package bo.saludplena.content;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

record HomeTheme(
        @NotNull @Pattern(regexp = HEX) String primaryColor,
        @NotNull @Pattern(regexp = HEX) String secondaryColor,
        @NotNull @Pattern(regexp = HEX) String accentColor,
        @NotNull @Pattern(regexp = HEX) String backgroundColor,
        @NotNull @Pattern(regexp = HEX) String textColor,
        @NotNull Font font, @NotNull Radius radius) {
    private static final String HEX = "#[0-9a-fA-F]{6}";

    enum Font { FIGTREE, SANS, SERIF, ROUNDED }
    enum Radius { NONE, SMALL, MEDIUM, LARGE }
}
