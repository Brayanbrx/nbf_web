package bo.saludplena.customers;

import java.util.UUID;

/**
 * Se borran los datos personales de una cuenta. Se publica dentro de la misma transacción: quien guarde otros
 * datos de la persona los borra al recibirlo, o lo impide con un error.
 */
public record CustomerErased(UUID customerId) {
}
