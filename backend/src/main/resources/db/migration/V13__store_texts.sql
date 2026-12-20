-- Textos de la portada y de «Cómo comprar», que antes estaban en el código de la tienda.

CREATE TABLE store_texts (
    -- Una sola fila, como site_settings.
    id         SMALLINT     PRIMARY KEY CHECK (id = 1),
    hero_title VARCHAR(80)  NOT NULL CHECK (btrim(hero_title) <> ''),
    hero_text  VARCHAR(300) NOT NULL CHECK (btrim(hero_text) <> ''),
    buy_intro  VARCHAR(300) NOT NULL CHECK (btrim(buy_intro) <> ''),
    -- Listas de {"title", "text"} en el orden en que se muestran.
    steps      JSONB        NOT NULL CHECK (jsonb_typeof(steps) = 'array'),
    questions  JSONB        NOT NULL CHECK (jsonb_typeof(questions) = 'array'),
    version    INTEGER      NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

INSERT INTO store_texts (id, hero_title, hero_text, buy_intro, steps, questions) VALUES (1,
'Tu bienestar, en las marcas que elijas',
'Compara suplementos y cuidado personal con precios en bolivianos. Haces tu pedido sin crear una cuenta y lo coordinamos por WhatsApp.',
'Eliges en la tienda y lo coordinamos por WhatsApp. Pagas recién cuando sabes el total.',
$json$[
 {"title": "Elige tus productos", "text": "Busca por marca, por categoría o por lo que necesitas, y agrégalos al carrito."},
 {"title": "Envía tu pedido", "text": "Solo necesitamos saber tu ciudad. No hace falta crear una cuenta."},
 {"title": "Confirma por WhatsApp", "text": "Te decimos si hay existencias, cuánto cuesta el envío y el total. Tú decides si aceptas."},
 {"title": "Paga con QR", "text": "Te enviamos el código, verificamos el pago y coordinamos la entrega."}
]$json$,
$json$[
 {"title": "¿Tengo que crear una cuenta?", "text": "No. Puedes pedir como invitado. La cuenta es opcional y sirve para guardar tus direcciones y ver tus pedidos."},
 {"title": "¿Los precios incluyen el envío?", "text": "No. El costo depende de tu ciudad y de la forma de entrega. Te lo decimos por WhatsApp antes de que pagues."},
 {"title": "¿Enviar el pedido me obliga a comprar?", "text": "No. Es una solicitud: primero confirmamos existencias y total, y solo pagas si estás de acuerdo."},
 {"title": "¿Qué significa «A pedido»?", "text": "Que no lo tenemos ahora, pero podemos conseguirlo. Te decimos cuánto tarda antes de que confirmes."},
 {"title": "¿Cómo se paga?", "text": "Con un código QR desde la aplicación de tu banco. Verificamos cada pago y te avisamos cuando está confirmado."}
]$json$);
