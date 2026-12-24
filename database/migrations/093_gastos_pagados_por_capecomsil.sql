BEGIN;

-- Los gastos anteriores conservan su tratamiento de conciliación.
ALTER TABLE gasto ADD COLUMN pagado_por text NOT NULL DEFAULT 'MECHITA'
    CHECK (pagado_por IN ('MECHITA','CAPECOMSIL')),
    ADD CHECK (pagado_por = 'MECHITA' OR id_recibo_mechita IS NULL);

CREATE OR REPLACE VIEW origen_recibo_mechita AS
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
    FROM gasto g WHERE g.estado='REGISTRADO' AND g.pagado_por='MECHITA'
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

COMMIT;
