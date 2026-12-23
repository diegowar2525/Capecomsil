BEGIN;
CREATE TABLE categoria_compra (
    id_categoria_compra integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo text UNIQUE,
    nombre varchar(100) NOT NULL CHECK (btrim(nombre)<>''),
    estado boolean NOT NULL DEFAULT true
);
CREATE UNIQUE INDEX categoria_compra_nombre ON categoria_compra(lower(btrim(nombre)));
INSERT INTO categoria_compra(codigo,nombre) VALUES
('GENERAL','Compra general'),('COMBUSTIBLE','Combustible'),('SUELDOS','Sueldos'),
('IESS','Aportes al IESS'),('QUIROGRAFARIO','Préstamo quirografario'),
('LUBRICANTES','Lubricantes'),('REPUESTOS','Repuestos'),('SERVICIOS','Servicios'),
('MANTENIMIENTO','Mantenimiento'),('OTROS','Otros');
ALTER TABLE factura_proveedor
    ADD COLUMN id_categoria_compra integer REFERENCES categoria_compra,
    ADD COLUMN descripcion_compra text,
    ADD COLUMN periodo_sueldos date CHECK (extract(day FROM periodo_sueldos)=1);
CREATE TABLE descripcion_factura_historica (
    id_factura_proveedor integer PRIMARY KEY REFERENCES factura_proveedor,
    texto text NOT NULL CHECK (btrim(texto)<>'')
);
DROP TRIGGER IF EXISTS mantenimiento_catalogar_tipo_heredado ON mantenimiento;
UPDATE tipo_trabajo_mantenimiento SET estado=false WHERE upper(trim(nombre)) IN
('ARREGLO','COMPRA','COMPRAS','FLETE','BILLY SILVA','GASOLINA','CAMBIO','REPUESTO','REPARO','REPARACION','REVISION','VULCANIZADORA');
INSERT INTO tipo_trabajo_mantenimiento(nombre) VALUES
('Cambio de aceite'),('Cambio de filtros'),('Reparación de motor'),('Reparación de frenos'),
('Vulcanización'),('Alineación y balanceo'),('Reparación eléctrica'),('Cambio de neumáticos'),('Otros')
ON CONFLICT DO NOTHING;

CREATE TABLE prestamo (
    id_prestamo integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    origen integer UNIQUE REFERENCES movimiento_financiero_historico,
    tipo text NOT NULL CHECK(tipo IN ('RECIBIDO','OTORGADO')),
    persona text NOT NULL CHECK(btrim(persona)<>''),
    fecha date NOT NULL,
    monto numeric(14,2) NOT NULL CHECK(monto>0 AND monto<>'NaN'),
    medio text NOT NULL CHECK(medio IN ('EFECTIVO','TRANSFERENCIA','CHEQUE') OR (origen IS NOT NULL AND medio='SIN CONFIRMAR')),
    numero_cheque text,
    descripcion text,
    CHECK((medio='CHEQUE')=(numero_cheque IS NOT NULL))
);
CREATE TABLE devolucion_prestamo (
    id_devolucion integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_prestamo integer NOT NULL REFERENCES prestamo,
    fecha date NOT NULL,
    monto numeric(14,2) NOT NULL CHECK(monto>0 AND monto<>'NaN'),
    medio text NOT NULL CHECK(medio IN ('EFECTIVO','TRANSFERENCIA','CHEQUE')),
    numero_cheque text,
    descripcion text,
    CHECK((medio='CHEQUE')=(numero_cheque IS NOT NULL))
);
CREATE INDEX devolucion_por_prestamo ON devolucion_prestamo(id_prestamo);
CREATE FUNCTION importar_prestamo_historico() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.concepto IN ('PRESTAMO','PRESTAMO_RECIBIDO') THEN
        INSERT INTO prestamo(origen,tipo,persona,fecha,monto,medio,numero_cheque,descripcion)
        VALUES(NEW.id_movimiento_financiero_historico,CASE WHEN NEW.concepto='PRESTAMO' THEN 'OTORGADO' ELSE 'RECIBIDO' END,
            NEW.beneficiario,NEW.fecha,NEW.monto,CASE WHEN NEW.numero_cheque IS NULL THEN 'SIN CONFIRMAR' ELSE 'CHEQUE' END,
            NEW.numero_cheque,NEW.observacion);
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER importar_prestamos AFTER INSERT ON movimiento_financiero_historico
    FOR EACH ROW EXECUTE FUNCTION importar_prestamo_historico();
INSERT INTO prestamo(origen,tipo,persona,fecha,monto,medio,numero_cheque,descripcion)
SELECT id_movimiento_financiero_historico,CASE WHEN concepto='PRESTAMO' THEN 'OTORGADO' ELSE 'RECIBIDO' END,
    beneficiario,fecha,monto,CASE WHEN numero_cheque IS NULL THEN 'SIN CONFIRMAR' ELSE 'CHEQUE' END,numero_cheque,observacion
FROM movimiento_financiero_historico WHERE concepto IN ('PRESTAMO','PRESTAMO_RECIBIDO');
CREATE VIEW flujo_prestamo AS
SELECT id_prestamo,persona,fecha,numero_cheque,tipo='RECIBIDO' entrada,monto,'Préstamo' movimiento FROM prestamo
UNION ALL
SELECT p.id_prestamo,p.persona,d.fecha,d.numero_cheque,p.tipo='OTORGADO',d.monto,'Devolución'
FROM devolucion_prestamo d JOIN prestamo p USING(id_prestamo);
COMMIT;
