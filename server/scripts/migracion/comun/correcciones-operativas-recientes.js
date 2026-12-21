const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const peajes = [
    ['1626', '2026-01-02', 'RAB3947', 'AREVALO', '1PETRILLO', 30, 'Referencia manual autorizada'],
    ['1630', '2026-01-04', 'JAA2001', 'VICUÑA', 'BBHY SILVAN 1', 12, 'Comprobante del día anterior al viaje']
];
const diarios = [
    ['1626', '2026-01-02', 'ESPINOZA', ['2026-01-02', 'RAB3947', 'AREVALO', '1PETRILLO']],
    ['1626', '2026-01-03', 'ESPINOZA', ['2026-01-03', 'RAB3947', 'AREVALO', '2PETRILLO']],
    ['1630', '2026-01-03', 'VICUÑA', ['2026-01-04', 'JAA2001', 'VICUÑA', 'BBHY SILVAN 1']]
];
const gastosViatico = [
    ['2117', '2026-08-14', 'GBN8495', 'ORTEGA', '2JIPIJAPA', 22],
    ['2133', '2026-08-21', 'JAA2001', 'VICUÑA', 'BABA SILVAN  2', 11.50],
    ['2432', '2026-11-22', 'GQL0920', 'ESPINOZA', '1PETRILLO', 36],
    [null, '2026-08-25', 'GBN8495', 'ORTEGA', '2JIPIJAPA', 12]
];

async function viajeReferencia(c, fecha, placa, chofer, destino) {
    const { rows: [viaje] } = await c.query(`SELECT v.id_viaje FROM viaje v
        JOIN vehiculo ve USING(id_vehiculo) JOIN chofer ch USING(id_chofer)
        WHERE v.fecha_inicio=$1 AND ve.placa=$2 AND ch.nombre=$3 AND v.estado='REGISTRADO'
        AND EXISTS (SELECT 1 FROM detalle_viaje d JOIN gasolinera g USING(id_gasolinera)
            WHERE d.id_viaje=v.id_viaje AND g.nombre=$4)
        ORDER BY v.id_viaje LIMIT 1`, [fecha, placa, chofer, destino]);
    assert(viaje, `${fecha} ${placa} ${destino}`);
    return viaje.id_viaje;
}

async function diarioReferencia(c, fecha, chofer) {
    const { rows } = await c.query('SELECT id_chofer FROM chofer WHERE nombre=$1', [chofer]);
    assert.equal(rows.length, 1, chofer);
    const valores = [rows[0].id_chofer, fecha];
    await c.query(`INSERT INTO viatico_chofer(id_chofer,fecha,total) VALUES($1,$2,12)
        ON CONFLICT(id_chofer,fecha) DO NOTHING`, valores);
    return (await c.query('SELECT id_viatico_chofer FROM viatico_chofer WHERE id_chofer=$1 AND fecha=$2', valores)).rows[0].id_viatico_chofer;
}

async function registrarCosto(c, { origen, numero, fecha, monto, viaje, diario, referencia, descripcion, observacion, vehiculo, proveedor }) {
    const anterior = await c.query('SELECT monto,id_viaje_referencia FROM costo_resolucion_legado WHERE origen=$1', [origen]);
    if (anterior.rowCount) {
        assert.equal(Number(anterior.rows[0].monto), monto, origen);
        if (referencia && anterior.rows[0].id_viaje_referencia === null) {
            await c.query(`UPDATE costo_resolucion_legado SET id_viaje_referencia=$2,
                observacion=concat_ws(' | ',observacion,$3::text) WHERE origen=$1`, [origen, referencia, observacion]);
        } else if (referencia) {
            assert.equal(anterior.rows[0].id_viaje_referencia, referencia, origen);
        }
        return 0;
    }
    const columna = viaje ? 'id_viaje' : 'id_viatico_chofer';
    const identificador = viaje ?? diario;
    const r = await c.query(`SELECT id_resolucion,id_factura_proveedor FROM costo_resolucion
        WHERE ${columna}=$1 AND estado='VIGENTE' FOR UPDATE`, [identificador]);
    assert(r.rowCount <= 1, origen);
    let id = r.rows[0]?.id_resolucion;
    if (id) {
        await c.query(`UPDATE costo_resolucion SET importe_real=importe_real+$2,
            motivo=concat_ws(' | ',motivo,$3::text) WHERE id_resolucion=$1`, [id, monto, observacion]);
    } else {
        id = (await c.query(`INSERT INTO costo_resolucion(${columna},importe_real,motivo,historico)
            VALUES($1,$2,$3,true) RETURNING id_resolucion`, [identificador, monto, observacion])).rows[0].id_resolucion;
    }
    await c.query(`INSERT INTO costo_resolucion_legado(id_resolucion,origen,fecha,monto,numero_comprobante,
        descripcion,observacion,id_vehiculo,id_proveedor,id_viaje_referencia,estado)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'REGISTRADO')`,
    [id, origen, fecha, monto, numero, descripcion, observacion, vehiculo, proveedor, referencia]);
    return 1;
}

async function aplicarCostosRecientes(c) {
    let resoluciones = 0;
    for (const [numero, fecha, placa, chofer, destino, monto, observacion] of peajes) {
        const viaje = await viajeReferencia(c, fecha, placa, chofer, destino);
        resoluciones += await registrarCosto(c, { origen: `CIERRE:PEAJE:${numero}`, numero,
            fecha: numero === '1630' ? '2026-01-03' : fecha, monto, viaje, descripcion: 'Peaje histórico', observacion });
    }
    for (const [numero, fecha, chofer, identidadViaje] of diarios) {
        const diario = await diarioReferencia(c, fecha, chofer);
        const referencia = await viajeReferencia(c, ...identidadViaje);
        resoluciones += await registrarCosto(c, { origen: `CIERRE:VIATICO:${numero}:${fecha}`, numero, fecha, monto: 12,
            diario, referencia, descripcion: 'Viático histórico',
            observacion: 'Importe confirmado por comprobante. Viaje de referencia manual. Chofer y fecha según el comprobante.' });
    }
    for (const [numero, fecha, placa, chofer, destino, monto] of gastosViatico) {
        const gasto = await c.query(`SELECT * FROM gasto WHERE fecha=$1 AND numero_comprobante IS NOT DISTINCT FROM $2::text
            AND monto=$3 AND descripcion ~* '^vi[aá]tico' AND estado='REGISTRADO' FOR UPDATE`, [fecha, numero, monto]);
        if (!gasto.rowCount) {
            assert.equal((await c.query('SELECT 1 FROM costo_resolucion_legado WHERE origen=$1',
                [`CIERRE:VIATICO-GASTO:${numero ?? fecha}`])).rowCount, 1);
            continue;
        }
        assert.equal(gasto.rowCount, 1);
        const g = gasto.rows[0];
        const referencia = await viajeReferencia(c, fecha, placa, chofer, destino);
        const diario = await diarioReferencia(c, fecha, chofer);
        const nota = numero ? 'Viaje de referencia manual; no acredita el destino ni el beneficiario original.'
            : 'Viático provisional; sin comprobante ni pago verificado.';
        resoluciones += await registrarCosto(c, { origen: `CIERRE:VIATICO-GASTO:${numero ?? fecha}`, numero, fecha, monto,
            diario, referencia, descripcion: g.descripcion, observacion: [g.observacion, nota].filter(Boolean).join(' | '),
            vehiculo: g.id_vehiculo, proveedor: g.id_proveedor });
        await c.query(`UPDATE gasto SET estado='ANULADO',fecha_anulacion=timezone('America/Guayaquil',current_timestamp),
            motivo_anulacion=$2 WHERE id_gasto=$1`, [g.id_gasto, `Reclasificado como viático operativo. Viaje de referencia ${referencia}.`]);
    }
    const flete = await c.query(`INSERT INTO gasto(fecha,monto,descripcion,numero_comprobante,observacion)
        SELECT DATE '2026-01-19',120,'Pago de flete','1661',
            'Pago a Genaro Aguirre por 6.000 galones de ECO a Río Verde. Factura 8857; GASTO MECHITA, fila 56.'
        WHERE NOT EXISTS (SELECT 1 FROM gasto WHERE numero_comprobante='1661' AND estado='REGISTRADO')`);
    const sql = fs.readFileSync(path.resolve(__dirname, '../../../../database/migrations/076_categorias_gasto.sql'), 'utf8');
    const clasificacion = sql.substring(sql.indexOf('UPDATE gasto g SET'));
    assert(clasificacion.startsWith('UPDATE gasto g SET'));
    const categorias = await c.query(clasificacion);
    return { resoluciones, flete: flete.rowCount, categorias: categorias.rowCount };
}

async function reactivarVigenciasNoviembre(c) {
    const configuraciones = [
        ['configuracion_combustible', [], ['consumo_galones_km', 'precio_por_galon']],
        ['configuracion_remuneracion', [], ['importe_diario', 'adicional_dia_especial']],
        ['configuracion_viatico', [], ['importe_diario']],
        ['configuracion_peaje_trayecto', ['id_trayecto'], ['importe']],
        ['configuracion_viatico_trayecto', ['id_trayecto'], ['importe']],
        ['modalidad_tarifa_gasolinera', ['id_gasolinera'], ['modalidad']],
        ['tarifa', ['id_gasolinera', 'id_terminal'], ['valor_por_galon', 'estado']],
        ['tarifa_capacidad', ['id_gasolinera', 'capacidad_galones'], ['valor_por_galon', 'estado']]
    ];
    const cambios = {};
    for (const [tabla, ambito, valores] of configuraciones) {
        const columnas = [...ambito, ...valores];
        const coincide = columnas.map(campo => `n.${campo} IS NOT DISTINCT FROM a.${campo}`).join(' AND ');
        const vigenteEnNoviembre = `a.vigente_desde<TIMESTAMP '2026-12-01'
            AND (a.vigente_hasta IS NULL OR a.vigente_hasta>=TIMESTAMP '2026-12-01')
            ${tabla.startsWith('tarifa') ? 'AND a.estado' : ''}`;
        const pendientes = `SELECT ${columnas.map(campo => 'a.' + campo).join(',')} FROM ${tabla} a
            WHERE ${vigenteEnNoviembre} AND NOT EXISTS (SELECT 1 FROM ${tabla} n
                WHERE ${coincide} AND n.vigente_hasta IS NULL
                    AND n.vigente_desde<=timezone('America/Guayaquil',clock_timestamp()))`;
        const { rowCount } = await c.query(`INSERT INTO ${tabla}(${columnas.join(',')}) ${pendientes}`);
        assert.equal((await c.query(pendientes)).rowCount, 0, tabla);
        cambios[tabla] = rowCount;
    }
    return cambios;
}

module.exports = { aplicarCostosRecientes, reactivarVigenciasNoviembre };
