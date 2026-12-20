package bo.saludplena;

import bo.saludplena.shared.MigrationJob;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class SaludPlenaApplication {

    public static void main(String[] args) {
        if (MigrationJob.isRequested(args)) {
            MigrationJob.run(args);
            return;
        }
        SpringApplication.run(SaludPlenaApplication.class, args);
    }
}
