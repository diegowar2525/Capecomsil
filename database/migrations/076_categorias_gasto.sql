CREATE TABLE categoria_gasto (
    id_categoria_gasto integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre varchar(100) NOT NULL CHECK (btrim(nombre) <> ''),
    estado boolean NOT NULL DEFAULT true
);

CREATE UNIQUE INDEX uq_categoria_gasto_nombre
    ON categoria_gasto (lower(regexp_replace(btrim(nombre), '\s+', ' ', 'g')));

ALTER TABLE gasto ADD COLUMN id_categoria_gasto integer REFERENCES categoria_gasto(id_categoria_gasto);
CREATE INDEX ix_gasto_id_categoria_gasto ON gasto(id_categoria_gasto);

ALTER TABLE costo_resolucion_legado ADD COLUMN id_viaje_referencia integer REFERENCES viaje(id_viaje);

INSERT INTO categoria_gasto(nombre) VALUES ('Pagos'), ('Compras');

UPDATE gasto g SET id_categoria_gasto=c.id_categoria_gasto
FROM categoria_gasto c
WHERE g.id_categoria_gasto IS NULL AND c.nombre=CASE
    WHEN btrim(g.descripcion) ~* '^(pago(s)? |[0-9]+ pagos |abono |dep[oó]sito |matr[ií]cula anual|certificado |ajuste arreglo)' THEN 'Pagos'
    WHEN btrim(g.descripcion) ~* '^(compras? |[0-9]+ (par de (botas|guantes)|rache|cuadernos|cocadas|caneca|filtro|pantal[oó]n|acoples|mascarilla|cauchos)|cable(s)? de |siete cables |guantes de |botas de |uniforme de |para (uniforme|varilla) |disco s[oó]lido |tubo de silic[oó]n)' THEN 'Compras'
END;
