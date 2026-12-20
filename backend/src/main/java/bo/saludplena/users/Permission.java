package bo.saludplena.users;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

/** Permiso del catálogo. Solo las migraciones lo modifican. */
@Entity
@Immutable
@Table(name = "permissions")
class Permission {

    @Id
    private String code;
    private String module;
    private String description;
    @Column(name = "sort_order")
    private int sortOrder;

    protected Permission() {
    }

    String code() {
        return code;
    }

    String module() {
        return module;
    }

    String description() {
        return description;
    }
}
