package bo.saludplena.notifications;

import org.springframework.boot.test.context.TestComponent;

/** Ejecuta el trabajador del outbox cuando la prueba lo pide. */
@TestComponent
public class OutboxTestDriver {

    private final OutboxWorker worker;

    OutboxTestDriver(OutboxWorker worker) {
        this.worker = worker;
    }

    public void run() {
        worker.processPending();
    }
}
