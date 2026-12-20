-- El pago también puede ser en efectivo (ADR-0013). Los movimientos anteriores se comprobaron en el banco.
ALTER TABLE payments
    ADD COLUMN method VARCHAR(4) NOT NULL DEFAULT 'BANK' CHECK (method IN ('BANK', 'CASH')),
    ADD CONSTRAINT payments_cash_reference_ck CHECK (method = 'BANK' OR bank_reference IS NULL);

ALTER TABLE order_settings
    ADD COLUMN cash_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    -- Condiciones para el cliente: en qué ciudades, dónde o en qué horario.
    ADD COLUMN cash_note    VARCHAR(300);

-- Solo se corrigen los textos de fábrica: los que ya se cambiaron en el panel quedan igual.
UPDATE store_texts SET version = version + 1, updated_at = now(), steps = (
    SELECT jsonb_agg(CASE WHEN item = '{"title": "Paga con QR", "text": "Te enviamos el código, verificamos el pago y coordinamos la entrega."}'::jsonb
        THEN '{"title": "Paga con QR o en efectivo", "text": "Cuando aceptas el total, eliges cómo pagar. Verificamos el pago y coordinamos la entrega."}'::jsonb
        ELSE item END ORDER BY position)
    FROM jsonb_array_elements(steps) WITH ORDINALITY AS list (item, position))
WHERE steps @> '[{"title": "Paga con QR", "text": "Te enviamos el código, verificamos el pago y coordinamos la entrega."}]';

UPDATE store_texts SET version = version + 1, updated_at = now(), questions = (
    SELECT jsonb_agg(CASE WHEN item = '{"title": "¿Cómo se paga?", "text": "Con un código QR desde la aplicación de tu banco. Verificamos cada pago y te avisamos cuando está confirmado."}'::jsonb
        THEN '{"title": "¿Cómo se paga?", "text": "Con un código QR desde la aplicación de tu banco, o en efectivo si lo acordamos por WhatsApp. Verificamos cada pago y te avisamos cuando está confirmado."}'::jsonb
        ELSE item END ORDER BY position)
    FROM jsonb_array_elements(questions) WITH ORDINALITY AS list (item, position))
WHERE questions @> '[{"title": "¿Cómo se paga?", "text": "Con un código QR desde la aplicación de tu banco. Verificamos cada pago y te avisamos cuando está confirmado."}]';

UPDATE content_pages SET body = replace(body, 'El pago se hace por QR después de que aceptas la cotización.',
    'El pago se hace por QR o en efectivo después de que aceptas la cotización.')
WHERE body LIKE '%El pago se hace por QR después de que aceptas la cotización.%';
