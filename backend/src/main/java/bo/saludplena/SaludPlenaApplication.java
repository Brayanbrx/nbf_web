package bo.saludplena;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.ConfigurableApplicationContext;

@SpringBootApplication
public class SaludPlenaApplication {

    public static void main(String[] args) {
        ConfigurableApplicationContext context = SpringApplication.run(SaludPlenaApplication.class, args);
        // Perfil "migrate" (job migration): Flyway migra al arrancar el contexto; luego el proceso termina.
        if (context.getEnvironment().matchesProfiles("migrate")) {
            System.exit(SpringApplication.exit(context));
        }
    }
}
