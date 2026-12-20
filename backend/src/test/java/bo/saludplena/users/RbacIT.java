package bo.saludplena.users;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiIntegrationTest;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;

/** Roles dinámicos, revocación inmediata, escalamiento y último administrador (REQ-SEC-03 a 08). */
class RbacIT extends ApiIntegrationTest {

    private static final String USERS = "/api/v1/admin/users";
    private static final String ROLES = "/api/v1/admin/roles";

    private static Map<String, Object> newUser(UUID roleId) {
        String username = "n" + UUID.randomUUID().toString().substring(0, 8);
        Map<String, Object> body = new HashMap<>();
        body.put("username", username);
        body.put("email", username + "@saludplena.test");
        body.put("fullName", "Usuario nuevo");
        body.put("roleId", roleId);
        return body;
    }

    @Test
    void roleCreatedFromThePanelGrantsOnlyItsPermissions() {
        ApiClient admin = loggedInAdmin(createAdmin());
        String roleId = admin.post(ROLES, Map.of("name", "Gestor " + UUID.randomUUID(), "description", "",
                "permissions", List.of("users.read"))).expect(201).json("$.id");
        ApiClient.Result created = admin.post(USERS, newUser(UUID.fromString(roleId))).expect(201);
        String temporary = created.json("$.temporaryPassword");

        ApiClient user = browser();
        user.post("/api/v1/auth/login", Map.of("username", created.json("$.user.username"), "password", temporary))
                .expect(200);
        user.put("/api/v1/auth/password", Map.of("currentPassword", temporary, "newPassword", PASSWORD)).expect(204);

        user.get(USERS).expect(200);
        user.get(ROLES).expect(403, "FORBIDDEN");
        user.post(USERS, newUser(UUID.fromString(roleId))).expect(403, "FORBIDDEN");
    }

    @Test
    void changesTakeEffectOnTheNextRequest() {
        ApiClient admin = loggedInAdmin(createAdmin());
        UUID role = createRole("users.read", "roles.read");
        TestUser target = createUser(role);
        ApiClient client = loggedInAdmin(target);
        client.get(USERS).expect(200);

        admin.put(ROLES + "/" + role + "/permissions",
                Map.of("permissions", List.of("roles.read"), "version", version("roles", role))).expect(200);
        client.get(USERS).expect(403);
        client.get(ROLES).expect(200);

        admin.put(USERS + "/" + target.id() + "/role",
                Map.of("roleId", createRole("users.read"), "version", version("users", target.id()))).expect(200);
        client.get(USERS).expect(200);
        client.get(ROLES).expect(403);

        admin.post(USERS + "/" + target.id() + "/revoke-sessions", null).expect(204);
        client.get(USERS).expect(401);

        ApiClient again = loggedInAdmin(target);
        admin.patch(USERS + "/" + target.id() + "/status",
                Map.of("enabled", false, "version", version("users", target.id()))).expect(200);
        again.get(USERS).expect(401);
    }

    @Test
    void disablingARoleRemovesAccess() {
        ApiClient admin = loggedInAdmin(createAdmin());
        UUID role = createRole("users.read");
        ApiClient client = loggedInAdmin(createUser(role));
        String name = admin.get(ROLES + "/" + role).json("$.name");
        admin.put(ROLES + "/" + role, Map.of("name", name, "enabled", false, "version", version("roles", role)))
                .expect(200);
        client.get(USERS).expect(401);
    }

    @Test
    void operatorsCannotEscalatePrivileges() {
        TestUser operator = createUserWith("users.read", "users.create", "users.update", "users.assign_role",
                "users.disable", "users.reset_password", "roles.read", "roles.create", "roles.update", "roles.delete",
                "roles.assign_permissions");
        ApiClient client = loggedInAdmin(operator);
        UUID stronger = createRole("backups.restore");
        UUID own = createRole("users.read");
        TestUser admin = createAdmin();
        TestUser strongUser = createUser(stronger);

        // Conceder permisos que no tiene, al crear o al editar un rol
        client.post(ROLES, Map.of("name", "Escalado " + UUID.randomUUID(), "permissions", List.of("settings.qr.update")))
                .expect(403, "PERMISSION_ESCALATION");
        client.put(ROLES + "/" + own + "/permissions",
                Map.of("permissions", List.of("users.read", "settings.qr.update"), "version", 0))
                .expect(403, "PERMISSION_ESCALATION");
        // Asignar un rol más fuerte o el protegido, también a un usuario nuevo
        client.post(USERS, newUser(stronger)).expect(403, "PERMISSION_ESCALATION");
        client.post(USERS, newUser(PROTECTED_ROLE)).expect(403, "PROTECTED_ROLE");
        TestUser weak = createUser(own);
        client.put(USERS + "/" + weak.id() + "/role", Map.of("roleId", PROTECTED_ROLE, "version", 0))
                .expect(403, "PROTECTED_ROLE");
        // Tomar el control de alguien con más permisos
        client.post(USERS + "/" + admin.id() + "/reset-password", null).expect(403, "PROTECTED_ROLE");
        client.post(USERS + "/" + strongUser.id() + "/reset-password", null).expect(403, "PERMISSION_ESCALATION");
        client.patch(USERS + "/" + strongUser.id() + "/status", Map.of("enabled", false, "version", 0))
                .expect(403, "PERMISSION_ESCALATION");
        client.put(USERS + "/" + admin.id(), Map.of("fullName", "X", "email", "x@saludplena.test", "version", 0))
                .expect(403, "PROTECTED_ROLE");
        // Cambiarse el rol a sí mismo
        client.put(USERS + "/" + operator.id() + "/role", Map.of("roleId", own, "version", 0))
                .expect(409, "SELF_CHANGE_NOT_ALLOWED");
        // Permiso inventado
        client.post(ROLES, Map.of("name", "Raro " + UUID.randomUUID(), "permissions", List.of("todo.poder")))
                .expect(400, "VALIDATION_ERROR");
    }

    @Test
    void grantingSystemAdministratorRequiresReauthentication() {
        ApiClient admin = loggedInAdmin(createAdmin());
        Map<String, Object> body = newUser(PROTECTED_ROLE);
        admin.post(USERS, body).expect(403, "REAUTHENTICATION_REQUIRED");
        body.put("currentPassword", "incorrecta");
        admin.post(USERS, body).expect(400, "VALIDATION_ERROR");
        body.put("currentPassword", PASSWORD);
        admin.post(USERS, body).expect(201);
    }

    @Test
    void protectedRoleCannotBeChanged() {
        ApiClient admin = loggedInAdmin(createAdmin());
        String path = ROLES + "/" + PROTECTED_ROLE;
        admin.put(path, Map.of("name", "Otro", "enabled", true, "version", 0)).expect(403, "PROTECTED_ROLE");
        admin.put(path + "/permissions", Map.of("permissions", List.of(), "version", 0)).expect(403, "PROTECTED_ROLE");
        admin.delete(path).expect(403, "PROTECTED_ROLE");
    }

    @Test
    void roleWithUsersCannotBeDeleted() {
        ApiClient admin = loggedInAdmin(createAdmin());
        UUID used = createRole("users.read");
        createUser(used);
        UUID unused = createRole("users.read");
        admin.delete(ROLES + "/" + used).expect(409, "ROLE_IN_USE");
        admin.delete(ROLES + "/" + unused).expect(204);
        admin.get(ROLES + "/" + unused).expect(404, "NOT_FOUND");
    }

    /** Dos administradores se desactivan mutuamente a la vez: como mucho uno lo consigue. */
    @Test
    void lastAdministratorSurvivesConcurrentRequests() throws Exception {
        for (int round = 0; round < 5; round++) {
            TestUser first = createAdmin();
            TestUser second = createAdmin();
            ApiClient firstClient = loggedInAdmin(first);
            ApiClient secondClient = loggedInAdmin(second);
            jdbc.sql("UPDATE users SET enabled = FALSE WHERE role_id = ? AND id NOT IN (?, ?)")
                    .params(PROTECTED_ROLE, first.id(), second.id()).update();

            int firstVersion = version("users", first.id());
            int secondVersion = version("users", second.id());
            Callable<Integer> a = () -> firstClient.patch(USERS + "/" + second.id() + "/status",
                    Map.of("enabled", false, "version", secondVersion)).response().getStatus();
            Callable<Integer> b = () -> secondClient.patch(USERS + "/" + first.id() + "/status",
                    Map.of("enabled", false, "version", firstVersion)).response().getStatus();
            try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
                List<Integer> statuses = pool.invokeAll(List.of(a, b)).stream().map(f -> {
                    try {
                        return f.get();
                    } catch (Exception ex) {
                        throw new IllegalStateException(ex);
                    }
                }).toList();
                assertThat(statuses).contains(200);
            }
            long active = jdbc.sql("SELECT count(*) FROM users WHERE role_id = ? AND enabled")
                    .param(PROTECTED_ROLE).query(Long.class).single();
            assertThat(active).isEqualTo(1);
        }
    }

    @Test
    void staleVersionsAndDuplicatesAreConflicts() {
        ApiClient admin = loggedInAdmin(createAdmin());
        TestUser target = createUserWith("users.read");
        Map<String, Object> body = Map.of("fullName", "Nombre nuevo",
                "email", target.username() + "@saludplena.test", "version", 0);
        admin.put(USERS + "/" + target.id(), body).expect(200);
        admin.put(USERS + "/" + target.id(), body).expect(409, "STALE_VERSION");

        Map<String, Object> duplicate = newUser(createRole("users.read"));
        duplicate.put("username", target.username().toUpperCase());
        admin.post(USERS, duplicate).expect(409, "USERNAME_TAKEN");
    }

    @Test
    void sensitiveChangesAreAuditedWithActorAndWithoutSecrets() {
        TestUser operator = createAdmin();
        ApiClient admin = loggedInAdmin(operator);
        UUID role = createRole("users.read");
        ApiClient.Result change = admin.put(ROLES + "/" + role + "/permissions",
                Map.of("permissions", List.of("roles.read"), "version", 0)).expect(200);
        TestUser target = createUser(role);
        String temporary = admin.post(USERS + "/" + target.id() + "/reset-password", null)
                .expect(200).json("$.temporaryPassword");

        ApiClient.Result audit = admin.get("/api/v1/admin/audit?action=role.permissions_changed&size=1").expect(200);
        assertThat(audit.<String>json("$.items[0].actorLabel")).isEqualTo(operator.username());
        assertThat(audit.<String>json("$.items[0].resourceId")).isEqualTo(role.toString());
        assertThat(audit.<String>json("$.items[0].requestId")).isEqualTo(change.response().getHeader("X-Request-Id"));
        assertThat(audit.<List<String>>json("$.items[0].changes.added")).containsExactly("roles.read");
        assertThat(audit.<List<String>>json("$.items[0].changes.removed")).containsExactly("users.read");
        assertThat(jdbc.sql("SELECT count(*) FROM audit_logs WHERE changes::text LIKE ?")
                .param("%" + temporary + "%").query(Long.class).single()).isZero();
    }
}
