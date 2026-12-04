const pool = require('../config/database');

const findAll = async (filtros, client = pool) => {
    const result = await client.query(`WITH viajes_periodo AS (
        SELECT id_viaje,id_vehiculo,estado
        FROM viaje
        WHERE (estado='REGISTRADO' OR (estado='ANULADO' AND conservar_costos))
            AND fecha_inicio >= $1::date AND fecha_inicio < $2::date+1
            AND ($3::int IS NULL OR id_vehiculo=$3)
    ), entregas AS (
        SELECT v.id_viaje,v.id_vehiculo,d.id_terminal,d.id_gasolinera,d.galones,d.valor_transporte
        FROM viajes_periodo v JOIN detalle_viaje d USING(id_viaje)
        WHERE v.estado='REGISTRADO' AND ($4::int IS NULL OR d.id_terminal=$4)
    ), terminales AS (
        SELECT e.id_vehiculo,e.id_terminal,t.nombre terminal,sum(e.valor_transporte) ingresos
        FROM entregas e JOIN terminal t USING(id_terminal) GROUP BY e.id_vehiculo,e.id_terminal,t.nombre
    ), costos_viaje AS (
        SELECT v.id_viaje,v.id_vehiculo,v.estado,COALESCE(sum(c.valor),0) costo,
            NOT COALESCE(bool_or(c.tipo_costo='COMBUSTIBLE' AND c.valor IS NOT NULL),false) sin_estimacion
        FROM viajes_periodo v LEFT JOIN costo_viaje c USING(id_viaje)
        WHERE $4::int IS NULL
        GROUP BY v.id_viaje,v.id_vehiculo,v.estado
    ), costos AS (
        SELECT id_vehiculo,sum(costo) costo,
            COALESCE(sum(costo) FILTER (WHERE estado='ANULADO'),0) costo_anulados,
            count(*) FILTER (WHERE estado='ANULADO')::int anulados,
            count(*) FILTER (WHERE sin_estimacion)::int pendientes_estimacion,
            count(*) FILTER (WHERE estado='ANULADO' AND sin_estimacion)::int pendientes_anulados,
            count(*) FILTER (WHERE estado='REGISTRADO')::int viajes
        FROM costos_viaje GROUP BY id_vehiculo
    ), resumen AS (
        SELECT e.id_vehiculo,count(DISTINCT e.id_viaje)::int viajes,count(*)::int entregas,
            sum(e.galones) galones,sum(e.valor_transporte) ingresos,
            string_agg(DISTINCT g.nombre, ' · ' ORDER BY g.nombre) gasolineras
        FROM entregas e JOIN gasolinera g USING(id_gasolinera)
        GROUP BY e.id_vehiculo
    ), vehiculos AS (
        SELECT id_vehiculo FROM resumen UNION SELECT id_vehiculo FROM costos
    ), datos AS (
        SELECT v.id_vehiculo,ve.placa,
            CASE WHEN $4::int IS NULL THEN COALESCE(c.viajes,0) ELSE COALESCE(r.viajes,0) END viajes,
            COALESCE(r.entregas,0) entregas,COALESCE(r.galones,0) galones,
            COALESCE(r.ingresos,0) ingresos,r.gasolineras,
            c.costo costo_estimado,c.costo_anulados costo_anulados,c.anulados,c.pendientes_estimacion,c.pendientes_anulados,
            CASE WHEN $4::int IS NULL AND c.pendientes_estimacion=0 THEN COALESCE(r.ingresos,0)-c.costo END margen_estimado
        FROM vehiculos v JOIN vehiculo ve USING(id_vehiculo)
        LEFT JOIN resumen r USING(id_vehiculo) LEFT JOIN costos c USING(id_vehiculo)
    ) SELECT d.*,COALESCE(round(d.ingresos*100/NULLIF(sum(d.ingresos) OVER(),0),2),0) participacion,
        COALESCE((SELECT json_agg(t ORDER BY terminal) FROM terminales t WHERE t.id_vehiculo=d.id_vehiculo),'[]'::json) terminales,
        count(*) OVER()::int total_registros
    FROM datos d ORDER BY d.placa LIMIT $5 OFFSET $6`, [filtros.fecha_desde,filtros.fecha_hasta,filtros.id_vehiculo,
        filtros.id_terminal,filtros.limit,filtros.offset]);
    return result.rows;
};
module.exports = { findAll };
