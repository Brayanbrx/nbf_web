package bo.saludplena;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.fields;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.lang.ArchRule;
import org.junit.jupiter.api.Test;
import org.springframework.web.bind.annotation.RestController;

/** Reglas de arquitectura del plan que se pueden comprobar automáticamente. */
class ArchitectureTest {

    private static final JavaClasses CLASSES = new ClassFileImporter()
            .withImportOption(ImportOption.Predefined.DO_NOT_INCLUDE_TESTS)
            .importPackages("bo.saludplena");

    /** Dinero exacto: NUMERIC/BigDecimal. Se prohíbe float/double en todo el backend. */
    @Test
    void noFloatingPointFields() {
        ArchRule rule = fields().should().notHaveRawType(double.class)
                .andShould().notHaveRawType(Double.class)
                .andShould().notHaveRawType(float.class)
                .andShould().notHaveRawType(Float.class)
                .because("los importes usan BigDecimal; ver BUSINESS_RULES.md")
                .allowEmptyShould(true);
        rule.check(CLASSES);
    }

    /** Un módulo usa el servicio de otro, nunca sus repositorios (sus tablas). */
    @Test
    void repositoriesAreOnlyUsedInsideTheirModule() {
        for (String module : new String[] {
                "brands", "catalog", "bundles", "orders", "imports", "backups", "content", "users",
                "customers", "notifications", "security", "media", "audit", "integrations", "system", "analytics"}) {
            String pkg = "bo.saludplena." + module + "..";
            noClasses().that().resideOutsideOfPackage(pkg)
                    .should().dependOnClassesThat(com.tngtech.archunit.core.domain.JavaClass.Predicates
                            .simpleNameEndingWith("Repository").and(
                                    com.tngtech.archunit.core.domain.JavaClass.Predicates.resideInAPackage(pkg)))
                    .allowEmptyShould(true)
                    .check(CLASSES);
        }
    }

    /** Las reglas de negocio viven en servicios: un controlador no accede directo a repositorios. */
    @Test
    void controllersDoNotUseRepositories() {
        noClasses().that().areAnnotatedWith(RestController.class)
                .should().dependOnClassesThat().haveSimpleNameEndingWith("Repository")
                .allowEmptyShould(true)
                .check(CLASSES);
    }
}
