BEGIN;
SET LOCAL lock_timeout='8s';
SELECT pg_advisory_xact_lock(72631,1);

-- El usuario de una carga histórica se desconoce. No atribuirla al jefe.
ALTER TABLE recibo_mechita ADD COLUMN historico boolean NOT NULL DEFAULT false,
    ALTER COLUMN id_usuario DROP NOT NULL,
    ADD CHECK (historico OR id_usuario IS NOT NULL);

ALTER TABLE mantenimiento ADD COLUMN id_recibo_mechita integer UNIQUE REFERENCES recibo_mechita,
    ADD CHECK (id_recibo_mechita IS NULL OR (id_factura_proveedor IS NULL AND NOT pago_directo_automatico));

CREATE TABLE recibo_mechita_linea (
    clave text PRIMARY KEY,
    id_recibo_mechita integer NOT NULL REFERENCES recibo_mechita,
    importe_original numeric(14,2) NOT NULL CHECK (importe_original>0)
);

-- El comprobante puede tener otra fecha que la imputación de la remuneración.
CREATE TABLE respaldo_extra_mechita (
    fecha date NOT NULL, chofer text NOT NULL, importe numeric NOT NULL,
    numero text NOT NULL, fecha_ticket date NOT NULL, PRIMARY KEY(fecha,chofer)
);

-- Sólo se documentan coincidencias exactas de fecha operativa, chofer e importe.
INSERT INTO respaldo_extra_mechita VALUES
('2026-01-11','GUERRERO',30,'1648','2026-01-11'),
('2026-01-26','ESPINOZA',170,'1679','2026-01-26'),
('2026-02-21','PEREZ',30,'1727','2026-02-21'),
('2026-02-28','PEREZ',40,'1740','2026-02-28'),
('2026-03-01','GUERRERO',30,'1741','2026-03-01'),
('2026-03-08','PEREZ',25,'1757','2026-03-08'),
('2026-03-14','ESPINOZA',385,'1772','2026-03-14'),
('2026-05-17','GUERRERO',30,'1935','2026-05-17'),
('2026-05-31','GUERRERO',30,'1974','2026-05-31'),
('2026-06-06','AREVALO',60,'2000','2026-06-07'),
('2026-07-12','GUERRERO',30,'2063','2026-07-12'),
('2026-08-17','AREVALO',40,'2122','2026-08-16'),
('2026-08-23','PEREZ',40,'2136','2026-08-23'),
('2026-10-17','PEREZ',55,'2324','2026-10-17'),
('2026-10-30','PEREZ',40,'2378','2026-10-31'),
('2026-11-08','PEREZ',40,'2400','2026-11-08'),
('2026-11-21','PEREZ',40,'2430','2026-11-22'),
('2026-11-30','PEREZ',55,'2451','2026-11-29');

-- Una línea por aplicación, no una copia de su importe en otro gasto.
CREATE VIEW origen_recibo_mechita AS
WITH legado AS (
    SELECT l.*,f.fecha reconocimiento FROM costo_resolucion_legado l
    LEFT JOIN fecha_reconocimiento_costo_legado f USING(origen)
    WHERE l.estado='REGISTRADO'
), costos AS (
    SELECT r.*,coalesce(v.fecha_inicio,vc.fecha) dia,
        CASE WHEN r.id_viaje IS NULL THEN 'VIATICO' ELSE 'PEAJE' END tipo
    FROM costo_resolucion r LEFT JOIN viaje v USING(id_viaje)
    LEFT JOIN viatico_chofer vc USING(id_viatico_chofer)
    WHERE r.estado='VIGENTE' AND r.importe_real>0
), lineas AS (
    SELECT 'LEGADO:'||l.id_legado clave,coalesce(l.reconocimiento,r.dia) fecha_operativa,
        r.tipo concepto,r.id_resolucion origen,l.monto,l.numero_comprobante::text ticket,l.fecha fecha_ticket,
        NULL::integer directo
    FROM costos r JOIN legado l USING(id_resolucion)
    UNION ALL
    SELECT 'COSTO:'||r.id_resolucion,r.dia,r.tipo,r.id_resolucion,
        r.importe_real-coalesce(l.aplicado,0),NULL,r.dia,r.id_recibo_mechita
    FROM costos r LEFT JOIN (SELECT id_resolucion,sum(monto) aplicado FROM legado GROUP BY 1) l USING(id_resolucion)
    UNION ALL
    SELECT 'DIESEL:'||id_combustible_historico,fecha,'COMBUSTIBLE',id_combustible_historico,
        monto,numero_comprobante,fecha,NULL FROM combustible_desembolso_historico WHERE estado='REGISTRADO'
    UNION ALL
    SELECT 'CARGA:'||id_abastecimiento_combustible,fecha_hora::date,'COMBUSTIBLE',
        id_abastecimiento_combustible,monto,NULL,fecha_hora::date,id_recibo_mechita
    FROM abastecimiento_combustible WHERE estado='REGISTRADO'
    UNION ALL
    SELECT 'GASTO:'||g.id_gasto,g.fecha,'GASTO',g.id_gasto,g.monto,g.numero_comprobante,g.fecha,g.id_recibo_mechita
    FROM gasto g WHERE g.estado='REGISTRADO'
        AND NOT EXISTS(SELECT FROM gasto_documento_origen d WHERE d.id_gasto=g.id_gasto AND d.pago_directo)
        AND NOT EXISTS(SELECT FROM conciliacion_mechita_origen o WHERE o.id_gasto=g.id_gasto)
    UNION ALL
    SELECT 'EXTRA:'||r.id_remuneracion_chofer,r.fecha,'EXTRA',r.id_remuneracion_chofer,
        r.importe_adicional,e.numero,coalesce(e.fecha_ticket,r.fecha),NULL
    FROM remuneracion_chofer r JOIN chofer c USING(id_chofer)
    LEFT JOIN respaldo_extra_mechita e ON e.fecha=r.fecha AND e.chofer=upper(btrim(c.nombre))
        AND e.importe=r.importe_adicional AND r.adicional_historico=e.importe
    UNION ALL
    SELECT 'ANTICIPO:'||id_movimiento_financiero_historico,fecha,'ANTICIPO',id_movimiento_financiero_historico,
        monto,numero_comprobante,fecha,NULL FROM movimiento_financiero_historico
    WHERE concepto='ANTICIPO_SUELDO' AND numero_cheque IS NULL
    UNION ALL
    SELECT 'TALLER:'||p.clave,m.fecha_inicio,'MANTENIMIENTO',m.id_mantenimiento,p.monto,
        p.numero_comprobante,p.fecha,NULL FROM mantenimiento m JOIN mantenimiento_pago p USING(id_mantenimiento)
    WHERE m.estado='REGISTRADO' AND p.estado='REGISTRADO'
    UNION ALL
    SELECT 'MANT:'||m.id_mantenimiento,m.fecha_inicio,'MANTENIMIENTO',m.id_mantenimiento,
        m.monto-coalesce(p.aplicado,0),NULL,m.fecha_inicio,m.id_recibo_mechita FROM mantenimiento m
    LEFT JOIN (SELECT id_mantenimiento,sum(monto) aplicado FROM mantenimiento_pago WHERE estado='REGISTRADO' GROUP BY 1) p USING(id_mantenimiento)
    WHERE m.estado='REGISTRADO'
    UNION ALL
    SELECT 'FLETE:'||p.id_pago_proveedor,p.fecha_pago,'FLETE',p.id_pago_proveedor,p.monto,
        p.numero_comprobante,p.fecha_pago,NULL FROM pago_proveedor p JOIN conciliacion_mechita_origen o USING(id_pago_proveedor)
    WHERE p.estado='REGISTRADO'
    UNION ALL
    SELECT 'PRESTAMO:'||p.id_prestamo,p.fecha,'PRESTAMO',p.id_prestamo,p.monto,h.numero_comprobante,p.fecha,NULL
    FROM prestamo p JOIN conciliacion_mechita_origen o USING(id_prestamo)
    LEFT JOIN movimiento_financiero_historico h ON h.id_movimiento_financiero_historico=p.origen
    WHERE p.tipo='OTORGADO' AND p.fecha_anulacion IS NULL
)
SELECT clave,fecha_operativa,concepto,origen,monto,nullif(btrim(ticket),'') ticket,fecha_ticket,directo
FROM lineas WHERE monto<>0;

CREATE VIEW estado_recibo_mechita AS
SELECT o.*,r.id_recibo_mechita,r.numero,r.fecha,r.id_usuario,r.historico,
    l.importe_original IS NOT NULL AND l.importe_original<>o.monto importe_modificado
FROM origen_recibo_mechita o LEFT JOIN recibo_mechita_linea l USING(clave)
LEFT JOIN recibo_mechita r ON r.id_recibo_mechita=coalesce(o.directo,l.id_recibo_mechita);

CREATE OR REPLACE VIEW detalle_recibo_mechita AS
SELECT e.id_recibo_mechita,e.fecha_operativa,e.concepto,e.origen,e.monto::numeric(14,2) monto,e.numero,e.fecha,e.id_usuario,
    cm.id_factura_proveedor,e.clave,e.historico,e.importe_modificado
FROM estado_recibo_mechita e LEFT JOIN consumo_mechita cm ON cm.vigente AND cm.periodo=date_trunc('month',e.fecha_operativa)::date
WHERE e.id_recibo_mechita IS NOT NULL;

CREATE TABLE reclasificacion_abastecimiento_mechita (
    id_abastecimiento_combustible integer PRIMARY KEY REFERENCES abastecimiento_combustible,
    id_factura_proveedor integer UNIQUE NOT NULL REFERENCES factura_proveedor,
    id_recibo_mechita integer UNIQUE NOT NULL REFERENCES recibo_mechita,
    creado timestamptz NOT NULL DEFAULT now()
);

-- Datos de producción y ensayo. Impedir que un pago nuevo se convierta por coincidencia parcial.
DO $$
DECLARE doc record; recibo integer;
BEGIN
    FOR doc IN
        SELECT a.id_abastecimiento_combustible carga,f.id_factura_proveedor factura,
               a.numero_comprobante ticket,a.fecha_hora::date dia
        FROM abastecimiento_combustible a JOIN abastecimiento_factura af USING(id_abastecimiento_combustible)
        JOIN factura_proveedor f USING(id_factura_proveedor) JOIN proveedor p ON p.id_proveedor=f.id_proveedor
        WHERE a.estado='REGISTRADO' AND f.estado='REGISTRADA' AND upper(btrim(p.nombre))='MECHITA'
          AND a.id_proveedor=f.id_proveedor AND a.numero_comprobante=f.numero_factura
          AND a.fecha_hora::date='2026-12-01'
          AND (a.numero_comprobante,a.monto) IN (('37370',188.71),('37371',76.58))
          AND f.total=a.monto AND f.fecha_emision=a.fecha_hora::date AND f.importe_final_sin_desglose
          AND f.importe_pagado_previo=0 AND f.importe_ajuste_cierre=0 AND NOT a.pago_directo_historico
          AND a.id_recibo_mechita IS NULL
          AND NOT EXISTS(SELECT FROM pago_proveedor WHERE id_factura_proveedor=f.id_factura_proveedor)
          AND NOT EXISTS(SELECT FROM costo_resolucion WHERE id_factura_proveedor=f.id_factura_proveedor)
          AND NOT EXISTS(SELECT FROM mantenimiento WHERE id_factura_proveedor=f.id_factura_proveedor)
          AND NOT EXISTS(SELECT FROM consumo_mechita WHERE id_factura_proveedor=f.id_factura_proveedor)
          AND NOT EXISTS(SELECT FROM prestamo_mechita WHERE id_factura_proveedor=f.id_factura_proveedor)
          AND NOT EXISTS(SELECT FROM gasto_documento_origen WHERE id_factura_proveedor=f.id_factura_proveedor)
          AND (SELECT count(*) FROM detalle_factura_proveedor WHERE id_factura_proveedor=f.id_factura_proveedor)=1
          AND EXISTS(SELECT FROM detalle_factura_proveedor WHERE id_factura_proveedor=f.id_factura_proveedor
             AND tipo_concepto='SERVICIO' AND descripcion='Abastecimiento de combustible')
        FOR UPDATE OF a,f
    LOOP
        INSERT INTO recibo_mechita(numero,fecha,historico) VALUES(doc.ticket,doc.dia,true)
            RETURNING id_recibo_mechita INTO recibo;
        INSERT INTO reclasificacion_abastecimiento_mechita VALUES(doc.carga,doc.factura,recibo);
        DELETE FROM abastecimiento_factura WHERE id_abastecimiento_combustible=doc.carga AND id_factura_proveedor=doc.factura;
        UPDATE abastecimiento_combustible SET id_recibo_mechita=recibo WHERE id_abastecimiento_combustible=doc.carga;
        UPDATE factura_proveedor SET estado='ANULADA',fecha_anulacion=timezone('America/Guayaquil',now()),
            motivo_anulacion='Reclasificación interna como recibo de Mechita. Se conserva la carga.'
        WHERE id_factura_proveedor=doc.factura;
    END LOOP;
END $$;

CREATE TEMP TABLE respaldo_092 ON COMMIT DROP AS
SELECT * FROM origen_recibo_mechita WHERE directo IS NULL AND ticket IS NOT NULL
    AND length(ticket)<=100 AND monto>0;
INSERT INTO recibo_mechita(numero,fecha,historico)
SELECT min(ticket),fecha_ticket,true FROM respaldo_092 GROUP BY fecha_ticket,upper(ticket)
ON CONFLICT DO NOTHING;
INSERT INTO recibo_mechita_linea(clave,id_recibo_mechita,importe_original)
SELECT o.clave,r.id_recibo_mechita,o.monto FROM respaldo_092 o
JOIN recibo_mechita r ON r.fecha=o.fecha_ticket AND upper(btrim(r.numero))=upper(o.ticket) AND r.historico;

DO $$
BEGIN
    IF EXISTS(SELECT FROM origen_recibo_mechita WHERE monto<0) THEN
        RAISE EXCEPTION 'Hay importes aplicados en exceso. Revise los comprobantes antes de migrar';
    END IF;
END $$;
COMMIT;
