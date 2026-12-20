package bo.saludplena.security;

/** Tipos de identidad (ADR-0004). Nunca se mezclan: un CUSTOMER jamás recibe permisos RBAC. */
public enum PrincipalType {
    ADMIN,
    CUSTOMER
}
