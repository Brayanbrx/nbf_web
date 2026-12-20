package bo.saludplena.backups;

import static org.assertj.core.api.Assertions.assertThat;

import bo.saludplena.support.ApiClient;
import bo.saludplena.support.ApiClient.Result;
import bo.saludplena.support.ApiIntegrationTest;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** F9.02: el panel registra solicitudes. Crear y restaurar de verdad se prueba en scripts/restore-drill.sh. */
class BackupIT extends ApiIntegrationTest {

    private static final String BACKUPS = "/api/v1/admin/backups";
    private static final Path DIRECTORY = Path.of("target/backups");

    private ApiClient panel;

    @BeforeEach
    void clean() {
        jdbc.sql("DELETE FROM restore_requests").update();
        jdbc.sql("DELETE FROM backups").update();
        // Como queda después de restaurar, hasta que el servicio ops da señal.
        jdbc.sql("DELETE FROM backup_worker").update();
        panel = loggedInAdmin(createAdmin());
    }

    /** Lo que deja el servicio ops al terminar. */
    private UUID ready(String content) throws IOException {
        UUID id = UUID.randomUUID();
        String name = "saludplena-20270105-063000-" + id.toString().substring(0, 8) + ".zip";
        if (content != null) {
            Files.createDirectories(DIRECTORY);
            Files.writeString(DIRECTORY.resolve(name), content);
        }
        jdbc.sql("""
                INSERT INTO backups (id, origin, status, file_name, size_bytes, checksum)
                VALUES (?, 'SCHEDULED', 'READY', ?, 9, repeat('a', 64))
                """).params(id, name).update();
        return id;
    }

    private List<String> audited(UUID id) {
        return jdbc.sql("SELECT action FROM audit_logs WHERE resource_type = 'backup' AND resource_id = ? ORDER BY id")
                .param(id.toString()).query(String.class).list();
    }

    @Test
    void onlyOneBackupIsRequestedAtATime() {
        Result created = panel.post(BACKUPS, null).expect(202);
        assertThat(created.<String>json("$.status")).isEqualTo("REQUESTED");
        panel.post(BACKUPS, null).expect(409, "BACKUP_IN_PROGRESS");
        Result list = panel.get(BACKUPS).expect(200);
        assertThat(list.<List<String>>json("$.backups.items[*].id")).containsExactly(created.<String>json("$.id"));
        assertThat(list.<Boolean>json("$.workerOnline")).isFalse();
        assertThat(audited(UUID.fromString(created.json("$.id")))).containsExactly("backup.requested");

        jdbc.sql("INSERT INTO backup_worker (seen_at) VALUES (now())").update();
        assertThat(panel.get(BACKUPS).expect(200).<Boolean>json("$.workerOnline")).isTrue();
        loggedInAdmin(createUserWith("backups.read")).post(BACKUPS, null).expect(403, "FORBIDDEN");
    }

    @Test
    void downloadsNeedTheirPermissionAndAreAudited() throws IOException {
        UUID id = ready("contenido");
        String path = BACKUPS + "/" + id + "/download";
        loggedInAdmin(createUserWith("backups.read", "backups.create")).get(path).expect(403, "FORBIDDEN");
        assertThat(audited(id)).isEmpty();
        var response = panel.get(path).expect(200).response();
        assertThat(response.getContentAsString()).isEqualTo("contenido");
        assertThat(response.getHeader("Content-Disposition")).contains("attachment").contains("saludplena-20270105");
        assertThat(response.getHeader("Cache-Control")).contains("no-store");
        assertThat(audited(id)).containsExactly("backup.downloaded");

        panel.get(BACKUPS + "/" + ready(null) + "/download").expect(404, "BACKUP_FILE_MISSING");
        panel.get(BACKUPS + "/" + UUID.randomUUID() + "/download").expect(404);
    }

    /** El archivo lo borra ops: aquí solo queda anotado. Se comprueba en scripts/restore-drill.sh. */
    @Test
    void deletingIsRequestedButNeverForTheNewestOrTheOneBeingRestored() throws IOException {
        UUID old = ready("contenido");
        UUID restoring = ready("contenido");
        UUID newest = ready("contenido");
        jdbc.sql("UPDATE backups SET requested_at = now() - interval '2 days' WHERE id = ?").param(old).update();
        jdbc.sql("UPDATE backups SET requested_at = now() - interval '1 day' WHERE id = ?").param(restoring).update();
        String path = BACKUPS + "/" + old;
        loggedInAdmin(createUserWith("backups.read", "backups.create", "backups.restore")).delete(path)
                .expect(403, "FORBIDDEN");

        assertThat(panel.get(BACKUPS).expect(200).<String>json("$.newestId")).isEqualTo(newest.toString());
        panel.delete(BACKUPS + "/" + newest).expect(409, "BACKUP_IS_NEWEST");
        panel.post(BACKUPS + "/" + restoring + "/restore-requests", Map.of("currentPassword", PASSWORD)).expect(201);
        panel.delete(BACKUPS + "/" + restoring).expect(409, "BACKUP_IN_RESTORE");
        assertThat(audited(newest)).isEmpty();

        loggedInAdmin(createUserWith("backups.delete")).delete(path).expect(202);
        assertThat(panel.get(BACKUPS).expect(200).<List<String>>json("$.backups.items[*].status"))
                .containsExactly("READY", "READY", "DELETING");
        assertThat(audited(old)).containsExactly("backup.delete_requested");
        panel.delete(path).expect(404);
        panel.get(path + "/download").expect(404);
        panel.post(path + "/restore-requests", Map.of("currentPassword", PASSWORD)).expect(404);
        panel.delete(BACKUPS + "/" + UUID.randomUUID()).expect(404);
    }

    @Test
    void theScheduleIsEditableWithinLimits() {
        Result current = panel.get(BACKUPS + "/schedule").expect(200);
        Map<String, Object> body = new HashMap<>(Map.of("dailyEnabled", true, "dailyAt", "03:15", "keepDaily", 10,
                "keepWeekly", 6, "keepDays", 45, "version", current.<Integer>json("$.version")));
        loggedInAdmin(createUserWith("backups.read", "backups.create")).put(BACKUPS + "/schedule", body).expect(403);
        Result changed = panel.put(BACKUPS + "/schedule", body).expect(200);
        assertThat(changed.<String>json("$.dailyAt")).startsWith("03:15");
        assertThat(changed.<Integer>json("$.keepWeekly")).isEqualTo(6);
        panel.put(BACKUPS + "/schedule", body).expect(409, "STALE_VERSION");
        body.put("version", changed.<Integer>json("$.version"));
        body.put("keepDaily", 0);
        panel.put(BACKUPS + "/schedule", body).expect(400);
    }

    @Test
    void restoringIsOnlyRequestedByASystemAdministratorWithTheirPassword() throws IOException {
        UUID id = ready("contenido");
        String path = BACKUPS + "/" + id + "/restore-requests";
        loggedInAdmin(createUserWith("backups.read", "backups.restore")).post(path, Map.of("currentPassword", PASSWORD))
                .expect(403, "PROTECTED_ROLE");
        panel.post(path, Map.of()).expect(403, "REAUTHENTICATION_REQUIRED");
        panel.post(path, Map.of("currentPassword", "otra clave cualquiera")).expect(400);
        assertThat(panel.get(BACKUPS).expect(200).<Object>json("$.restoreRequest")).isNull();

        String request = panel.post(path, Map.of("currentPassword", PASSWORD)).expect(201).json("$.id");
        panel.post(path, Map.of("currentPassword", PASSWORD)).expect(409, "RESTORE_ALREADY_REQUESTED");
        assertThat(panel.get(BACKUPS).expect(200).<String>json("$.restoreRequest.id")).isEqualTo(request);
        panel.delete(BACKUPS + "/restore-requests/" + request).expect(204);
        panel.delete(BACKUPS + "/restore-requests/" + request).expect(404);
        assertThat(audited(id)).containsExactly("backup.restore_requested", "backup.restore_cancelled");
        panel.post(BACKUPS + "/" + UUID.randomUUID() + "/restore-requests", Map.of("currentPassword", PASSWORD))
                .expect(404);
    }
}
