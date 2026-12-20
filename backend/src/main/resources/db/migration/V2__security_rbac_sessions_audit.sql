-- F2.01: personal administrativo, RBAC, sesiones de servidor y auditoría.

CREATE TABLE roles (
    id          UUID         PRIMARY KEY,
    name        VARCHAR(80)  NOT NULL,
    description VARCHAR(300),
    protected   BOOLEAN      NOT NULL DEFAULT FALSE,
    enabled     BOOLEAN      NOT NULL DEFAULT TRUE,
    version     INTEGER      NOT NULL DEFAULT 0,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    -- El rol protegido no puede quedar deshabilitado.
    CONSTRAINT roles_protected_enabled_ck CHECK (NOT protected OR enabled)
);
CREATE UNIQUE INDEX roles_name_uk ON roles (lower(name));
-- Solo existe un rol protegido.
CREATE UNIQUE INDEX roles_single_protected_uk ON roles (protected) WHERE protected;

-- Catálogo controlado por el código: añadir un permiso exige una migración y un endpoint que lo use.
CREATE TABLE permissions (
    code        VARCHAR(64)  PRIMARY KEY,
    module      VARCHAR(40)  NOT NULL,
    description VARCHAR(200) NOT NULL,
    sort_order  INTEGER      NOT NULL
);

CREATE TABLE role_permissions (
    role_id         UUID        NOT NULL REFERENCES roles (id) ON DELETE CASCADE,
    permission_code VARCHAR(64) NOT NULL REFERENCES permissions (code) ON DELETE RESTRICT,
    PRIMARY KEY (role_id, permission_code)
);
CREATE INDEX role_permissions_permission_ix ON role_permissions (permission_code);

CREATE TABLE users (
    id                       UUID         PRIMARY KEY,
    username                 VARCHAR(50)  NOT NULL,
    email                    VARCHAR(254) NOT NULL,
    full_name                VARCHAR(120) NOT NULL,
    password_hash            VARCHAR(255) NOT NULL,
    role_id                  UUID         NOT NULL REFERENCES roles (id) ON DELETE RESTRICT,
    enabled                  BOOLEAN      NOT NULL DEFAULT TRUE,
    must_change_password     BOOLEAN      NOT NULL DEFAULT TRUE,
    temp_password_expires_at TIMESTAMPTZ,
    auth_version             INTEGER      NOT NULL DEFAULT 0,
    last_login_at            TIMESTAMPTZ,
    version                  INTEGER      NOT NULL DEFAULT 0,
    created_at               TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at               TIMESTAMPTZ  NOT NULL DEFAULT now(),
    -- Se guardan normalizados; un usuario nunca contiene '@', así el login no es ambiguo.
    CONSTRAINT users_username_ck CHECK (username ~ '^[a-z0-9][a-z0-9._-]{2,49}$'),
    CONSTRAINT users_email_ck CHECK (email = lower(email))
);
CREATE UNIQUE INDEX users_username_uk ON users (username);
CREATE UNIQUE INDEX users_email_uk ON users (email);
CREATE INDEX users_role_ix ON users (role_id);

-- Auditoría: solo se agrega. Sin contraseñas, tokens ni datos personales de clientes.
CREATE TABLE audit_logs (
    id            BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    occurred_at   TIMESTAMPTZ  NOT NULL DEFAULT now(),
    actor_type    VARCHAR(10)  NOT NULL CHECK (actor_type IN ('ADMIN', 'CUSTOMER', 'GUEST', 'SYSTEM')),
    actor_id      UUID,
    -- Nombre de usuario del panel al momento de la operación; NULL en clientes (dato personal).
    actor_label   VARCHAR(50),
    action        VARCHAR(80)  NOT NULL,
    resource_type VARCHAR(40)  NOT NULL,
    resource_id   VARCHAR(64),
    changes       JSONB        NOT NULL DEFAULT '{}'::jsonb,
    request_id    VARCHAR(64)
);
CREATE INDEX audit_logs_occurred_ix ON audit_logs (occurred_at DESC, id DESC);
CREATE INDEX audit_logs_resource_ix ON audit_logs (resource_type, resource_id);
CREATE INDEX audit_logs_actor_ix ON audit_logs (actor_type, actor_id);

-- Esquema oficial de Spring Session JDBC 4.2.0 (schema-postgresql.sql).
CREATE TABLE spring_session (
    primary_id            CHAR(36) NOT NULL,
    session_id            CHAR(36) NOT NULL,
    creation_time         BIGINT   NOT NULL,
    last_access_time      BIGINT   NOT NULL,
    max_inactive_interval INT      NOT NULL,
    expiry_time           BIGINT   NOT NULL,
    principal_name        VARCHAR(100),
    CONSTRAINT spring_session_pk PRIMARY KEY (primary_id)
);
CREATE UNIQUE INDEX spring_session_ix1 ON spring_session (session_id);
CREATE INDEX spring_session_ix2 ON spring_session (expiry_time);
CREATE INDEX spring_session_ix3 ON spring_session (principal_name);

CREATE TABLE spring_session_attributes (
    session_primary_id CHAR(36)     NOT NULL,
    attribute_name     VARCHAR(200) NOT NULL,
    attribute_bytes    BYTEA        NOT NULL,
    CONSTRAINT spring_session_attributes_pk PRIMARY KEY (session_primary_id, attribute_name),
    CONSTRAINT spring_session_attributes_fk FOREIGN KEY (session_primary_id)
        REFERENCES spring_session (primary_id) ON DELETE CASCADE
);

-- Catálogo de permisos del plan (combos se agrega en V2 del producto). Semilla idempotente.
INSERT INTO permissions (code, module, description, sort_order) VALUES
    ('brands.read',              'Marcas',               'Ver marcas',                                   100),
    ('brands.create',            'Marcas',               'Crear marcas',                                 101),
    ('brands.update',            'Marcas',               'Editar marcas',                                102),
    ('brands.publish',           'Marcas',               'Publicar marcas',                              103),
    ('brands.archive',           'Marcas',               'Archivar marcas',                              104),
    ('brands.pricing.update',    'Marcas',               'Cambiar moneda y tipo de cambio de una marca', 105),
    ('products.read',            'Productos',            'Ver productos',                                200),
    ('products.create',          'Productos',            'Crear productos',                              201),
    ('products.update',          'Productos',            'Editar productos',                             202),
    ('products.publish',         'Productos',            'Publicar productos',                           203),
    ('products.archive',         'Productos',            'Archivar productos',                           204),
    ('products.price.update',    'Productos',            'Cambiar precios',                              205),
    ('categories.read',          'Categorías',           'Ver categorías',                               300),
    ('categories.manage',        'Categorías',           'Crear y editar categorías',                    301),
    ('wellness.read',            'Bienestar',            'Ver objetivos de bienestar',                   310),
    ('wellness.manage',          'Bienestar',            'Crear y editar objetivos de bienestar',        311),
    ('media.read',               'Imágenes',             'Ver imágenes',                                 400),
    ('media.upload',             'Imágenes',             'Subir imágenes',                               401),
    ('media.delete',             'Imágenes',             'Eliminar imágenes',                            402),
    ('catalog.import.preview',   'Excel',                'Previsualizar importaciones',                  500),
    ('catalog.import.confirm',   'Excel',                'Confirmar importaciones',                      501),
    ('catalog.export',           'Excel',                'Exportar el catálogo',                         502),
    ('orders.read',              'Pedidos',              'Ver pedidos',                                  600),
    ('orders.confirm',           'Pedidos',              'Confirmar cotizaciones',                       601),
    ('orders.cancel',            'Pedidos',              'Cancelar pedidos',                             602),
    ('orders.expire',            'Pedidos',              'Vencer pedidos',                               603),
    ('orders.ship',              'Pedidos',              'Marcar pedidos enviados',                      604),
    ('orders.deliver',           'Pedidos',              'Marcar pedidos entregados',                    605),
    ('payments.read',            'Pagos',                'Ver pagos',                                    700),
    ('payments.verify',          'Pagos',                'Verificar pagos',                              701),
    ('payments.refund',          'Pagos',                'Registrar devoluciones',                       702),
    ('content.read',             'Contenido y ajustes',  'Ver contenido',                                800),
    ('content.update',           'Contenido y ajustes',  'Editar contenido',                             801),
    ('settings.read',            'Contenido y ajustes',  'Ver ajustes',                                  802),
    ('settings.update',          'Contenido y ajustes',  'Editar ajustes',                               803),
    ('settings.qr.update',       'Contenido y ajustes',  'Cambiar el QR de cobro',                       804),
    ('customers.read',           'Clientes',             'Ver clientes',                                 900),
    ('customers.disable',        'Clientes',             'Desactivar clientes',                          901),
    ('users.read',               'Usuarios',             'Ver usuarios del panel',                      1000),
    ('users.create',             'Usuarios',             'Crear usuarios del panel',                    1001),
    ('users.update',             'Usuarios',             'Editar usuarios del panel',                   1002),
    ('users.disable',            'Usuarios',             'Activar y desactivar usuarios del panel',     1003),
    ('users.reset_password',     'Usuarios',             'Restablecer contraseñas del panel',           1004),
    ('users.assign_role',        'Usuarios',             'Asignar roles a usuarios',                    1005),
    ('roles.read',               'Roles',                'Ver roles',                                   1100),
    ('roles.create',             'Roles',                'Crear roles',                                 1101),
    ('roles.update',             'Roles',                'Editar roles',                                1102),
    ('roles.delete',             'Roles',                'Eliminar roles sin usuarios',                 1103),
    ('roles.assign_permissions', 'Roles',                'Cambiar los permisos de un rol',              1104),
    ('permissions.read',         'Roles',                'Ver el catálogo de permisos',                 1105),
    ('audit.read',               'Auditoría',            'Consultar la auditoría',                      1200),
    ('backups.read',             'Respaldos',            'Ver respaldos',                               1300),
    ('backups.create',           'Respaldos',            'Crear respaldos',                             1301),
    ('backups.download',         'Respaldos',            'Descargar respaldos',                         1302),
    ('backups.schedule',         'Respaldos',            'Programar respaldos',                         1303),
    ('backups.restore',          'Respaldos',            'Solicitar restauraciones',                    1304),
    ('analytics.read',           'Analítica',            'Ver analítica',                               1400)
ON CONFLICT (code) DO NOTHING;

-- Único rol sembrado (D-30). Sus permisos no se listan: el backend le concede todo el catálogo.
INSERT INTO roles (id, name, description, protected, enabled)
VALUES ('00000000-0000-4000-8000-000000000001', 'Administrador del sistema',
        'Acceso completo. Rol protegido: no se puede editar ni eliminar.', TRUE, TRUE);

-- El usuario runtime agrega y lee auditoría, pero no la altera; y no modifica el catálogo de permisos.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'saludplena_app') THEN
        REVOKE UPDATE, DELETE ON audit_logs FROM saludplena_app;
        REVOKE INSERT, UPDATE, DELETE ON permissions FROM saludplena_app;
    END IF;
END
$$;
