package bo.saludplena.users;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/** Persona con acceso al panel. Tiene un solo rol; no hay permisos individuales en V1. */
@Entity
@Table(name = "users")
class User {

    /** La contraseña temporal que entrega el panel deja de servir pasado este plazo. */
    static final Duration TEMPORARY_PASSWORD_TTL = Duration.ofHours(24);

    @Id
    private UUID id;
    @Column(updatable = false)
    private String username;
    private String email;
    @Column(name = "full_name")
    private String fullName;
    @Column(name = "password_hash")
    private String passwordHash;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "role_id")
    private Role role;
    private boolean enabled;
    @Column(name = "must_change_password")
    private boolean mustChangePassword;
    @Column(name = "temp_password_expires_at")
    private Instant temporaryPasswordExpiresAt;
    @Column(name = "auth_version")
    private int authVersion;
    @Column(name = "last_login_at")
    private Instant lastLoginAt;
    @Version
    private Integer version;
    @Column(name = "created_at", updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at")
    private Instant updatedAt;

    protected User() {
    }

    User(String username, String email, String fullName, Role role) {
        this.id = UUID.randomUUID();
        this.username = username;
        this.email = email;
        this.fullName = fullName;
        this.role = role;
        this.enabled = true;
        this.createdAt = Instant.now();
        this.updatedAt = createdAt;
    }

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    /** Contraseña temporal: obliga a cambiarla y cierra las sesiones abiertas. */
    void setTemporaryPassword(String hash, Instant expiresAt) {
        passwordHash = hash;
        mustChangePassword = true;
        temporaryPasswordExpiresAt = expiresAt;
        revokeSessions();
    }

    void changePassword(String hash) {
        passwordHash = hash;
        mustChangePassword = false;
        temporaryPasswordExpiresAt = null;
        revokeSessions();
    }

    void revokeSessions() {
        authVersion++;
    }

    void edit(String newFullName, String newEmail) {
        fullName = newFullName;
        email = newEmail;
    }

    void assignRole(Role newRole) {
        role = newRole;
    }

    void setEnabled(boolean value) {
        enabled = value;
        if (!value) {
            revokeSessions();
        }
    }

    /** Puede iniciar y mantener sesión: usuario y rol activos. */
    boolean canAccess() {
        return enabled && role.enabled();
    }

    boolean temporaryPasswordExpired() {
        return temporaryPasswordExpiresAt != null && temporaryPasswordExpiresAt.isBefore(Instant.now());
    }

    UUID id() {
        return id;
    }

    String username() {
        return username;
    }

    String email() {
        return email;
    }

    String fullName() {
        return fullName;
    }

    String passwordHash() {
        return passwordHash;
    }

    Role role() {
        return role;
    }

    boolean enabled() {
        return enabled;
    }

    boolean mustChangePassword() {
        return mustChangePassword;
    }

    int authVersion() {
        return authVersion;
    }

    Instant lastLoginAt() {
        return lastLoginAt;
    }

    int version() {
        return version;
    }
}
