-- F5: ajustes del sitio y páginas legales editables desde el panel.

CREATE TABLE site_settings (
    -- Una sola fila: los ajustes son de todo el sitio.
    id            SMALLINT     PRIMARY KEY CHECK (id = 1),
    site_name     VARCHAR(60)  NOT NULL CHECK (btrim(site_name) <> ''),
    -- Número internacional, solo dígitos, como lo pide wa.me.
    whatsapp      VARCHAR(15)  CHECK (whatsapp ~ '^[1-9][0-9]{7,14}$'),
    email         VARCHAR(254),
    city          VARCHAR(80),
    address       VARCHAR(200),
    opening_hours VARCHAR(300),
    about         VARCHAR(2000),
    facebook_url  VARCHAR(200) CHECK (facebook_url LIKE 'https://%'),
    instagram_url VARCHAR(200) CHECK (instagram_url LIKE 'https://%'),
    tiktok_url    VARCHAR(200) CHECK (tiktok_url LIKE 'https://%'),
    version       INTEGER      NOT NULL DEFAULT 0,
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
INSERT INTO site_settings (id, site_name) VALUES (1, 'Salud Plena Bolivia');

CREATE TABLE content_pages (
    slug       VARCHAR(40)  PRIMARY KEY,
    title      VARCHAR(120) NOT NULL CHECK (btrim(title) <> ''),
    -- Texto plano: «## » abre un apartado y «- » un punto de lista. Nunca HTML.
    body       TEXT         NOT NULL CHECK (length(body) <= 20000),
    published  BOOLEAN      NOT NULL DEFAULT FALSE,
    sort_order INTEGER      NOT NULL,
    version    INTEGER      NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Borradores: no se ven en la tienda hasta que el responsable los revise y los publique.
INSERT INTO content_pages (slug, title, sort_order, body) VALUES
('terminos', 'Términos y condiciones', 1, $txt$Estas condiciones se aplican a los pedidos hechos en este sitio.

## Quién vende
[completar: nombre o razón social, NIT y ciudad]

## Precios
Los precios están en bolivianos (Bs). El precio que vale es el que confirmamos en la cotización de tu pedido.

## Cómo se hace un pedido
Puedes comprar como invitado o con una cuenta. Al enviar tu pedido registramos una solicitud: todavía no es una compra. Confirmamos por WhatsApp la disponibilidad, el envío y el total, y tú decides si aceptas.

## Pago
El pago se hace por QR después de que aceptas la cotización. Lo verificamos a mano y te avisamos cuando está confirmado.

## Entrega
Acordamos contigo la ciudad, la forma de entrega y su costo antes de que pagues.

## Cambios y devoluciones
[completar: en qué casos se aceptan, en qué plazo y quién paga el envío]$txt$),
('privacidad', 'Política de privacidad', 2, $txt$Aquí explicamos qué datos usamos y para qué.

## Qué datos pedimos
- Para un pedido: tu nombre, tu teléfono y la ciudad de entrega.
- Si creas una cuenta, que es opcional: tu correo, una contraseña y las direcciones que quieras guardar.

## Para qué los usamos
Para atender tu pedido, coordinar la entrega y responderte. No vendemos tus datos.

## Con quién los compartimos
Coordinamos los pedidos por WhatsApp, que tiene su propia política de privacidad. Si hay un envío, damos a la empresa de transporte los datos necesarios para entregarlo.

## Cookies
Usamos solo las necesarias para que el sitio funcione, como mantener tu sesión abierta.

## Tus derechos
Puedes pedirnos ver, corregir o borrar tus datos escribiendo a [completar: correo o WhatsApp de contacto].$txt$),
('aviso-suplementos', 'Aviso sobre suplementos', 3, $txt$Los suplementos complementan una alimentación equilibrada. No son medicamentos.

## Antes de tomarlos
- Lee la etiqueta completa: ingredientes, modo de uso, advertencias y alérgenos.
- No superes la cantidad diaria recomendada.
- Consulta a un profesional de salud si estás embarazada o dando de lactar, si tienes una enfermedad o si tomas medicamentos.
- Mantenlos fuera del alcance de los niños.

## Lo que no hacen
No sirven para diagnosticar, tratar, curar ni prevenir enfermedades, y no reemplazan una consulta médica. Los resultados pueden variar de una persona a otra.$txt$);
