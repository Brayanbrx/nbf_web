package bo.saludplena.shared.slug;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import jakarta.validation.ReportAsSingleViolation;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Parte legible de una URL pública: minúsculas, números y guiones simples. */
@NotNull
@Size(min = 2, max = 80)
@Pattern(regexp = "[a-z0-9]+(-[a-z0-9]+)*")
@ReportAsSingleViolation
@Constraint(validatedBy = {})
@Target({ElementType.FIELD, ElementType.PARAMETER})
@Retention(RetentionPolicy.RUNTIME)
public @interface Slug {

    String message() default "Usa de 2 a 80 letras minúsculas sin tilde, números y guiones.";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
