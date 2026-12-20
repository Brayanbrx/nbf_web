package bo.saludplena.shared;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Tareas periódicas del monolito (outbox de correo, limpieza de contadores y tokens). */
@Configuration(proxyBeanMethods = false)
@EnableScheduling
class SchedulingConfig {
}
