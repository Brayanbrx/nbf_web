package bo.saludplena.media;

import bo.saludplena.media.ImageProcessor.Derivative;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class MediaRepository {

    record NewAsset(UUID id, String storageKey, MediaPurpose purpose, String originalName, String mimeType,
            int width, int height, long sizeBytes, String checksum) {
    }

    record Stored(String storageKey, String mimeType) {
    }

    private static final String COLUMNS =
            "id, purpose, original_name, width, height, size_bytes, created_at, storage_key";

    private final JdbcClient jdbc;
    private final StorageProvider storage;

    MediaRepository(JdbcClient jdbc, StorageProvider storage) {
        this.jdbc = jdbc;
        this.storage = storage;
    }

    void insert(NewAsset asset) {
        jdbc.sql("""
                INSERT INTO media_assets
                    (id, storage_key, purpose, original_name, mime_type, width, height, size_bytes, checksum)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """)
                .params(asset.id(), asset.storageKey(), asset.purpose().name(), asset.originalName(),
                        asset.mimeType(), asset.width(), asset.height(), asset.sizeBytes(), asset.checksum())
                .update();
    }

    void insertVariant(UUID assetId, Derivative variant, String storageKey, long sizeBytes) {
        jdbc.sql("""
                INSERT INTO media_variants (id, asset_id, format, width, height, storage_key, size_bytes)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """)
                .params(UUID.randomUUID(), assetId, variant.format().name(), variant.width(), variant.height(),
                        storageKey, sizeBytes)
                .update();
    }

    Optional<MediaAsset> findByChecksum(String checksum, MediaPurpose purpose) {
        return withImages(jdbc.sql("SELECT " + COLUMNS + " FROM media_assets WHERE checksum = ? AND purpose = ?")
                .params(checksum, purpose.name()).query(MediaRepository::row).list()).stream().findFirst();
    }

    List<MediaAsset> findAll(Collection<UUID> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        return withImages(jdbc.sql("SELECT " + COLUMNS + " FROM media_assets WHERE id IN (:ids)")
                .param("ids", ids).query(MediaRepository::row).list());
    }

    Optional<Stored> findStored(UUID id, MediaPurpose purpose) {
        return jdbc.sql("SELECT storage_key, mime_type FROM media_assets WHERE id = ? AND purpose = ?")
                .params(id, purpose.name())
                .query((rs, row) -> new Stored(rs.getString("storage_key"), rs.getString("mime_type")))
                .optional();
    }

    List<MediaAsset> page(MediaPurpose purpose, int page, int size) {
        return withImages(jdbc.sql("SELECT " + COLUMNS + """
                 FROM media_assets
                WHERE (CAST(:purpose AS VARCHAR) IS NULL OR purpose = :purpose)
                ORDER BY created_at DESC, id LIMIT :size OFFSET :offset
                """)
                .param("purpose", purpose == null ? null : purpose.name())
                .param("size", size)
                .param("offset", (long) page * size)
                .query(MediaRepository::row).list());
    }

    long count(MediaPurpose purpose) {
        return jdbc.sql("""
                SELECT count(*) FROM media_assets WHERE (CAST(:purpose AS VARCHAR) IS NULL OR purpose = :purpose)
                """)
                .param("purpose", purpose == null ? null : purpose.name())
                .query(Long.class).single();
    }

    /** Falla por clave foránea si alguna entidad todavía usa la imagen. */
    void delete(UUID id) {
        jdbc.sql("DELETE FROM media_assets WHERE id = ?").param(id).update();
    }

    boolean existsByStorageKey(String storageKey) {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM media_assets WHERE storage_key = ?)")
                .param(storageKey).query(Boolean.class).single();
    }

    private List<MediaAsset> withImages(List<MediaAsset> assets) {
        if (assets.isEmpty()) {
            return assets;
        }
        Map<UUID, List<MediaImage.Source>> sources = new HashMap<>();
        jdbc.sql("""
                SELECT asset_id, format, width, height, storage_key FROM media_variants
                WHERE asset_id IN (:ids) ORDER BY format, width
                """)
                .param("ids", assets.stream().map(MediaAsset::id).toList())
                .query(rs -> {
                    sources.computeIfAbsent(rs.getObject("asset_id", UUID.class), id -> new ArrayList<>())
                            .add(new MediaImage.Source(ImageFormat.valueOf(rs.getString("format")).mimeType(),
                                    rs.getInt("width"), rs.getInt("height"),
                                    storage.publicUrl(rs.getString("storage_key"))));
                });
        return assets.stream().map(asset -> {
            List<MediaImage.Source> own = sources.get(asset.id());
            if (own == null) {
                return asset;
            }
            MediaImage.Source largest = own.stream()
                    .max(java.util.Comparator.comparingInt(MediaImage.Source::width)).orElseThrow();
            return new MediaAsset(asset.id(), asset.purpose(), asset.originalName(), asset.width(), asset.height(),
                    asset.sizeBytes(), asset.createdAt(),
                    new MediaImage(largest.width(), largest.height(), List.copyOf(own)), asset.storageKey());
        }).toList();
    }

    private static MediaAsset row(ResultSet rs, int index) throws SQLException {
        return new MediaAsset(rs.getObject("id", UUID.class), MediaPurpose.valueOf(rs.getString("purpose")),
                rs.getString("original_name"), rs.getInt("width"), rs.getInt("height"), rs.getLong("size_bytes"),
                rs.getObject("created_at", OffsetDateTime.class).toInstant(), null, rs.getString("storage_key"));
    }
}
