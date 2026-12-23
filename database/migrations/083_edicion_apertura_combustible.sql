CREATE TABLE IF NOT EXISTS combustible_ajuste_recalculo (
    id_ajuste integer PRIMARY KEY REFERENCES combustible_ajuste(id_ajuste) ON DELETE CASCADE,
    movimientos_previos_del_dia numeric NOT NULL,
    saldo_anterior numeric
);

CREATE OR REPLACE VIEW combustible_movimiento AS
    SELECT c.id_vehiculo, c.fecha_inicio AS fecha, 'APERTURA'::text AS tipo,
        c.id_vehiculo AS referencia, c.saldo_inicial::numeric AS galones, 'Saldo inicial'::text AS descripcion
    FROM combustible_control c
    UNION ALL
    SELECT a.id_vehiculo, a.fecha_hora, 'ABASTECIMIENTO', a.id_abastecimiento_combustible,
        a.galones, 'Factura ' || COALESCE(a.numero_comprobante, '—')
    FROM abastecimiento_combustible a JOIN combustible_control c USING (id_vehiculo)
    WHERE a.estado = 'REGISTRADO' AND a.fecha_hora >= c.fecha_inicio
    UNION ALL
    SELECT v.id_vehiculo, v.fecha_inicio, 'CONSUMO ESTIMADO', v.id_viaje,
        -cv.galones_estimados, 'Viaje ' || v.id_viaje
    FROM viaje v JOIN costo_viaje cv USING (id_viaje) JOIN combustible_control c USING (id_vehiculo)
    WHERE (v.estado = 'REGISTRADO' OR v.conservar_costos)
        AND cv.tipo_costo = 'COMBUSTIBLE' AND v.fecha_inicio >= c.fecha_inicio
    UNION ALL
    SELECT a.id_vehiculo, a.fecha, 'AJUSTE', a.id_ajuste,
        a.nivel_real - COALESCE(r.saldo_anterior, a.saldo_anterior), a.motivo
    FROM combustible_ajuste a JOIN combustible_control c USING (id_vehiculo)
    LEFT JOIN combustible_ajuste_recalculo r USING (id_ajuste)
    WHERE a.fecha >= c.fecha_inicio;
