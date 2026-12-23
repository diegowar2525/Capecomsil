BEGIN;
SET LOCAL lock_timeout = '5s';
SELECT pg_advisory_xact_lock(72631,1);

CREATE TABLE recibo_mechita (
    id_recibo_mechita integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    numero varchar(100) NOT NULL CHECK (btrim(numero) <> ''),
    fecha date NOT NULL,
    id_usuario integer NOT NULL REFERENCES usuario,
    creado timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX recibo_mechita_ticket ON recibo_mechita(fecha, upper(btrim(numero)));

ALTER TABLE costo_resolucion
    ADD COLUMN id_recibo_mechita integer REFERENCES recibo_mechita,
    DROP CONSTRAINT resolucion_importe_documento,
    ADD CONSTRAINT resolucion_importe_documento CHECK (
        (importe_real=0 AND num_nonnulls(id_factura_proveedor,id_recibo_mechita)=0 AND nullif(btrim(motivo),'') IS NOT NULL)
        OR (importe_real>0 AND (num_nonnulls(id_factura_proveedor,id_recibo_mechita)=1
            OR (historico AND id_recibo_mechita IS NULL)))
    );
ALTER TABLE abastecimiento_combustible ADD COLUMN id_recibo_mechita integer UNIQUE REFERENCES recibo_mechita;
ALTER TABLE gasto ADD COLUMN id_recibo_mechita integer UNIQUE REFERENCES recibo_mechita;

-- Los importes proceden del documento operativo, sin crear un segundo gasto.
CREATE VIEW detalle_recibo_mechita AS
WITH lineas AS (
    SELECT r.id_recibo_mechita, coalesce(v.fecha_inicio,c.fecha) fecha_operativa,
        CASE WHEN r.id_viaje IS NULL THEN 'VIATICO' ELSE 'PEAJE' END concepto,
        r.id_resolucion origen, r.importe_real monto
    FROM costo_resolucion r LEFT JOIN viaje v USING(id_viaje)
    LEFT JOIN viatico_chofer c USING(id_viatico_chofer)
    WHERE r.estado='VIGENTE' AND r.id_recibo_mechita IS NOT NULL
    UNION ALL
    SELECT id_recibo_mechita,fecha_hora::date,'COMBUSTIBLE',id_abastecimiento_combustible,monto
    FROM abastecimiento_combustible WHERE estado='REGISTRADO' AND id_recibo_mechita IS NOT NULL
    UNION ALL
    SELECT id_recibo_mechita,fecha,'GASTO',id_gasto,monto FROM gasto
    WHERE estado='REGISTRADO' AND id_recibo_mechita IS NOT NULL
)
SELECT l.*,r.numero,r.fecha,r.id_usuario,cm.id_factura_proveedor
FROM lineas l JOIN recibo_mechita r USING(id_recibo_mechita)
LEFT JOIN consumo_mechita cm ON cm.vigente AND cm.periodo=date_trunc('month',l.fecha_operativa)::date;

CREATE TABLE alta_historica_trayecto (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_trayecto integer NOT NULL REFERENCES trayecto,
    id_usuario integer NOT NULL REFERENCES usuario,
    motivo text NOT NULL CHECK (btrim(motivo)<>''),
    concepto text NOT NULL CHECK (concepto IN ('peaje','viatico')),
    id_configuracion integer NOT NULL,
    importe numeric NOT NULL,
    desde timestamp NOT NULL,
    hasta timestamp,
    creado timestamptz NOT NULL DEFAULT now()
);
COMMIT;
