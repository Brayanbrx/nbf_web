package bo.saludplena.customers;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;

/** Cuenta voluntaria de cliente. No tiene rol ni permisos del panel. */
@Entity
@Table(name = "customers")
class Customer {

    @Id
    private UUID id;
    private String name;
    @Column(updatable = false)
    private String email;
    @Column(name = "password_hash")
    private String passwordHash;
    private String phone;
    @Enumerated(EnumType.STRING)
    private CustomerStatus status;
    @Column(name = "email_verified_at")
    private Instant emailVerifiedAt;
    @Column(name = "auth_version")
    private int authVersion;
    @Version
    private Integer version;
    @Column(name = "created_at", updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at")
    private Instant updatedAt;

    protected Customer() {
    }

    Customer(String name, String email, String passwordHash) {
        this.id = UUID.randomUUID();
        this.name = name;
        this.email = email;
        this.passwordHash = passwordHash;
        this.status = CustomerStatus.PENDING_VERIFICATION;
        this.createdAt = Instant.now();
        this.updatedAt = createdAt;
    }

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    /**
     * Repetir el registro antes de verificar reemplaza los datos: si otra persona usó antes este correo,
     * su contraseña deja de valer.
     */
    void replacePendingRegistration(String newName, String newPasswordHash) {
        name = newName;
        passwordHash = newPasswordHash;
        authVersion++;
    }

    void verifyEmail() {
        if (status == CustomerStatus.PENDING_VERIFICATION) {
            status = CustomerStatus.ACTIVE;
            emailVerifiedAt = Instant.now();
        }
    }

    /** Invalida todas las sesiones abiertas. */
    void changePassword(String newPasswordHash) {
        passwordHash = newPasswordHash;
        authVersion++;
    }

    void editProfile(String newName, String newPhone) {
        name = newName;
        phone = newPhone;
    }

    /** Reactivar nunca sustituye la verificación del correo ni recupera sesiones anteriores. */
    void setEnabled(boolean enabled) {
        status = !enabled ? CustomerStatus.DISABLED
                : emailVerifiedAt == null ? CustomerStatus.PENDING_VERIFICATION : CustomerStatus.ACTIVE;
        authVersion++;
    }

    int version() {
        return version;
    }

    Instant createdAt() {
        return createdAt;
    }

    UUID id() {
        return id;
    }

    String name() {
        return name;
    }

    String email() {
        return email;
    }

    String passwordHash() {
        return passwordHash;
    }

    String phone() {
        return phone;
    }

    CustomerStatus status() {
        return status;
    }

    int authVersion() {
        return authVersion;
    }
}
