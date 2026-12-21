const assert = require('node:assert/strict');
const { crear } = require('./viajes');
const { lock } = require('../../../src/utils/transaction.lock');
const liquidacion = require('../../../src/models/liquidacion.model');
const detalleLiquidacion = require('../../../src/models/detalle_liquidacion.model');
const detalleViaje = require('../../../src/models/detalle_viaje.model');

const correccionSanJacinto = 'CIERRE:254:TRANSP!226';

// Los planes históricos identifican las entregas de CADME con el producto del Excel.
const viajesIdentificados = `
    WITH identidades AS (SELECT v.id_viaje, jsonb_build_array(v.fecha_inicio::text,ve.placa,ch.nombre,v.estado,
        coalesce(jsonb_agg(jsonb_build_array(g.nombre,
            CASE WHEN g.nombre='CADME CORP' AND p.nombre='INDUSTRIAL' THEN 'DIESEL' ELSE p.nombre END,
            d.galones::text,d.valor_transporte::text)
            ORDER BY g.nombre,CASE WHEN g.nombre='CADME CORP' AND p.nombre='INDUSTRIAL' THEN 'DIESEL' ELSE p.nombre END,
                d.galones,d.valor_transporte)
            FILTER (WHERE d.id_detalle_viaje IS NOT NULL AND restituida.id_destino IS NULL),'[]'::jsonb)) identidad
    FROM viaje v JOIN vehiculo ve USING(id_vehiculo) JOIN chofer ch USING(id_chofer)
    LEFT JOIN detalle_viaje d USING(id_viaje) LEFT JOIN gasolinera g USING(id_gasolinera)
    LEFT JOIN producto_transportado p USING(id_producto_transportado)
    LEFT JOIN migracion_mensual_origen restituida ON restituida.periodo='2026-09'
        AND restituida.clave='${correccionSanJacinto}' AND restituida.tabla='detalle_viaje'
        AND restituida.id_destino=d.id_detalle_viaje
    GROUP BY v.id_viaje,ve.placa,ch.nombre)
    SELECT i.id_viaje,(i.identidad || to_jsonb(row_number() OVER (
        PARTITION BY i.identidad ORDER BY coalesce(
            (SELECT min(clave) FROM importacion_origen o WHERE o.tabla='viaje' AND o.id_destino=i.id_viaje),
            (SELECT min(clave) FROM migracion_mensual_origen o WHERE o.tabla='viaje' AND o.id_destino=i.id_viaje)
        ) NULLS LAST,i.id_viaje)))::text identidad
    FROM identidades i`;

async function unica(c, sql, valores = []) {
    const { rows } = await c.query(sql, valores);
    assert.equal(rows.length, 1, `Identidad ausente o ambigua: ${JSON.stringify(valores)}`);
    return rows[0];
}

async function transaccion(c, trabajo) {
    await c.query('BEGIN');
    try {
        await lock(c);
        await c.query("SET LOCAL capecomsil.carga_historica='on'");
        const resultado = await trabajo();
        await c.query('SET CONSTRAINTS ALL IMMEDIATE');
        await c.query('COMMIT');
        return resultado;
    } catch (error) {
        await c.query('ROLLBACK');
        throw error;
    }
}

async function corregirViaje(c, decision) {
    const { periodo, clave, fecha, placa, chofer, terminal, gasolinera, producto, kilometros, galones, transporte } = decision;
    const existe = await c.query('SELECT id_destino FROM migracion_mensual_origen WHERE periodo=$1 AND clave=$2', [periodo, clave]);
    if (existe.rowCount) return { repetido: true, id: existe.rows[0].id_destino };
    const referencias = new Map();
    for (const [tabla, campo, valor] of [
        ['vehiculo', 'placa', placa], ['chofer', 'nombre', chofer], ['terminal', 'nombre', terminal],
        ['gasolinera', 'nombre', gasolinera], ['producto_transportado', 'nombre', producto]
    ]) {
        const { id } = await unica(c, `SELECT id_${tabla} id FROM ${tabla} WHERE ${campo}=$1`, [valor]);
        referencias.set(tabla, { tabla, id });
    }
    const { id } = await unica(c, `SELECT id_trayecto id FROM trayecto WHERE id_terminal_origen=$1
        AND id_gasolinera_destino=$2 AND kilometros=$3 AND estado`,
    [referencias.get('terminal').id, referencias.get('gasolinera').id, kilometros]);
    referencias.set('trayecto', { tabla: 'trayecto', id });
    const resultado = await crear(c, { clave, datos: {
        fecha_inicio: fecha, estado: 'REGISTRADO', vehiculo: { ref: 'vehiculo' }, chofer: { ref: 'chofer' },
        detalles: [{ terminal: { ref: 'terminal' }, gasolinera: { ref: 'gasolinera' },
            producto: { ref: 'producto_transportado' }, galones }],
        tramos: [{ ref: 'trayecto' }], transporte_esperado: transporte
    } }, referencias, periodo, { generarCostos: false });
    await c.query('UPDATE tramo_viaje SET observacion=$2 WHERE id_viaje=$1', [resultado.id, decision.evidencia]);
    for (const [origen, nombre, idRegistro] of [
        [clave, 'viaje', resultado.id],
        [clave + '/detalle/1', 'detalle_viaje', referencias.get(clave + '/detalle/1').id]
    ]) {
        await c.query(`INSERT INTO migracion_mensual_origen SELECT $1,$2,$3,id_${nombre},
            md5(to_jsonb(t)::text) FROM ${nombre} t WHERE id_${nombre}=$4`, [periodo, origen, nombre, idRegistro]);
    }
    return resultado;
}

async function indiceViajes(c) {
    const mapa = new Map();
    for (const { identidad, id_viaje } of (await c.query(viajesIdentificados)).rows) {
        const ids = mapa.get(identidad) ?? [];
        ids.push(id_viaje);
        mapa.set(identidad, ids);
    }
    return identidad => {
        const ids = mapa.get(identidad);
        assert.equal(ids?.length, 1, `Viaje ausente o ambiguo: ${identidad}`);
        return ids[0];
    };
}

async function cerrarCostos(c, candidatos) {
    const viaje = await indiceViajes(c);
    const reporte = { creados: 0, existentes: 0, pendientes: [] };
    for (const decision of candidatos) {
        const peaje = decision.concepto === 'PEAJE';
        const columna = peaje ? 'id_viaje' : 'id_viatico_chofer';
        const id = peaje ? viaje(decision.viaje) : (await unica(c, `SELECT id_viatico_chofer id
            FROM viatico_chofer JOIN chofer USING(id_chofer) WHERE fecha=$1 AND nombre=$2`,
        [decision.fecha, decision.chofer])).id;
        const { rows: [previa] } = await c.query(`SELECT importe_real,EXISTS(SELECT 1 FROM costo_resolucion_legado l
            WHERE l.id_resolucion=r.id_resolucion AND l.origen LIKE 'CIERRE-VP:PORTABLE:%') reclasificada FROM costo_resolucion r
            WHERE ${columna}=$1 AND estado='VIGENTE'`, [id]);
        if (previa) {
            if (Number(previa.importe_real) === 0 || previa.reclasificada) reporte.existentes++;
            else reporte.pendientes.push({ ...decision, motivo: 'La base de ensayo ya contiene un abono vigente.' });
            continue;
        }
        await c.query(`INSERT INTO costo_resolucion (${columna},estimado,importe_real,motivo,historico)
            VALUES ($1,$2,0,'Cierre histórico autorizado sin desembolso documentado',true)`, [id, decision.estimado]);
        reporte.creados++;
    }
    return reporte;
}

async function reclasificarViaticos(c, decisiones) {
    let creadas = 0;
    for (const { comprobante, chofer, fechas, total } of decisiones) {
        const { rowCount: yaAplicadas } = await c.query(`SELECT 1 FROM costo_resolucion_legado
            WHERE origen LIKE $1`, [`CIERRE-VP:PORTABLE:${comprobante}:%`]);
        if (yaAplicadas) {
            assert.equal(yaAplicadas, fechas.length);
            continue;
        }
        const gasto = await unica(c, `SELECT id_gasto,fecha::text,observacion,monto FROM gasto
            WHERE numero_comprobante=$1 AND descripcion LIKE 'Viático histórico de Petrillo%' AND estado='REGISTRADO'`,
        [comprobante]);
        assert.equal(gasto.monto, total);
        assert.equal(Number(total), fechas.length * 15);
        for (const fecha of fechas) {
            const viatico = await unica(c, `SELECT vc.id_viatico_chofer,vc.total FROM viatico_chofer vc JOIN chofer ch USING(id_chofer)
                WHERE ch.nombre=$1 AND vc.fecha=$2`, [chofer, fecha]);
            const vehiculo = await unica(c, `SELECT DISTINCT v.id_vehiculo FROM viaje v
                JOIN chofer ch USING(id_chofer) JOIN detalle_viaje d USING(id_viaje) JOIN gasolinera g USING(id_gasolinera)
                WHERE ch.nombre=$1 AND v.fecha_inicio=$2 AND g.nombre ILIKE '%PETRILLO%'`, [chofer, fecha]);
            await c.query(`UPDATE costo_resolucion SET estado='ANULADA',fecha_anulacion=clock_timestamp(),
                motivo_anulacion='Reapertura por reclasificación de desembolso histórico'
                WHERE id_viatico_chofer=$1 AND estado='VIGENTE' AND importe_real=0 AND historico`, [viatico.id_viatico_chofer]);
            const resolucion = await unica(c, `INSERT INTO costo_resolucion(id_viatico_chofer,estimado,importe_real,motivo,historico)
                VALUES($1,$2,15,'Asignación histórica aproximada a viaje documentado de Petrillo.',true) RETURNING id_resolucion`,
            [viatico.id_viatico_chofer, viatico.total]);
            await c.query(`INSERT INTO costo_resolucion_legado
                (id_resolucion,origen,fecha,monto,id_vehiculo,numero_comprobante,descripcion,observacion,estado)
                VALUES($1,$2,$3,15,$4,$5,'Viático de Petrillo reclasificado desde gasto histórico',$6,'REGISTRADO')`,
            [resolucion.id_resolucion, `CIERRE-VP:PORTABLE:${comprobante}:${fecha}`, gasto.fecha, vehiculo.id_vehiculo, comprobante, gasto.observacion]);
            creadas++;
        }
        await c.query("DELETE FROM migracion_mensual_origen WHERE tabla='gasto' AND id_destino=$1", [gasto.id_gasto]);
        await c.query('DELETE FROM gasto WHERE id_gasto=$1', [gasto.id_gasto]);
    }
    const { rowCount: provisional } = await c.query("SELECT 1 FROM gasto WHERE descripcion='Viático provisional de Ortega, 25 de agosto'");
    if (!provisional) {
        const viatico = await unica(c, `SELECT vc.id_viatico_chofer,vc.total FROM viatico_chofer vc
            JOIN chofer ch USING(id_chofer) WHERE ch.nombre='ORTEGA' AND vc.fecha='2026-08-25'`);
        assert.equal(viatico.total, '12.00');
        const gasto = await unica(c, `INSERT INTO gasto(fecha,monto,descripcion,observacion)
            VALUES('2026-08-25',12,'Viático provisional de Ortega, 25 de agosto',
            'Importe estimado del viático histórico; sin comprobante identificado ni pago verificado. Reclasificación autorizada a gastos adicionales.')
            RETURNING id_gasto`);
        await c.query(`INSERT INTO costo_resolucion(id_viatico_chofer,estimado,importe_real,motivo,historico)
            VALUES($1,12,0,$2,true)`, [viatico.id_viatico_chofer,
            `Importe estimado registrado únicamente en gasto adicional provisional ${gasto.id_gasto}.`]);
    }
    // Conservar el vínculo documental también si el cierre ya se aplicó en el ensayo.
    await c.query(`INSERT INTO migracion_mensual_origen(periodo,clave,tabla,id_destino,huella)
        SELECT '2026-08',l.origen,'costo_resolucion',r.id_resolucion,md5(to_jsonb(r)::text)
        FROM costo_resolucion_legado l JOIN costo_resolucion r USING(id_resolucion)
        WHERE l.origen LIKE 'CIERRE-VP:PORTABLE:%'
        UNION ALL
        SELECT '2026-08',l.origen||':evidencia','costo_resolucion_legado',l.id_legado,md5(to_jsonb(l)::text)
        FROM costo_resolucion_legado l WHERE l.origen LIKE 'CIERRE-VP:PORTABLE:%'
        UNION ALL
        SELECT '2026-08','CIERRE-VP-ADICIONAL:ORTEGA','gasto',g.id_gasto,md5(to_jsonb(g)::text)
        FROM gasto g WHERE g.descripcion='Viático provisional de Ortega, 25 de agosto'
        UNION ALL
        SELECT '2026-08','CIERRE-VP-ADICIONAL:ORTEGA:cierre','costo_resolucion',r.id_resolucion,md5(to_jsonb(r)::text)
        FROM costo_resolucion r JOIN viatico_chofer vc USING(id_viatico_chofer) JOIN chofer ch USING(id_chofer)
        WHERE ch.nombre='ORTEGA' AND vc.fecha='2026-08-25' AND r.estado='VIGENTE'
            AND r.motivo LIKE 'Importe estimado registrado únicamente en gasto adicional provisional %'
        ON CONFLICT(periodo,clave) DO NOTHING`);
    return creadas;
}

async function guardarPeriodoFactura(c, idFactura, cliente, datos) {
    const servicioSinViajes = cliente.trim().toUpperCase() === 'TERPEL COMERCIAL'
        && ['PROAÑO-RIOBAMBA', 'VILLEGAS-TRONCAL'].includes(datos.gasolinera_documento.trim().toUpperCase());
    await c.query(`INSERT INTO factura_periodo_fuente
        (id_factura,mes_servicio,gasolinera_documento,respaldo,servicio_sin_viajes)
        VALUES($1,$2,$3,$4,$5) ON CONFLICT(id_factura) DO UPDATE SET servicio_sin_viajes=true
        WHERE EXCLUDED.servicio_sin_viajes AND NOT factura_periodo_fuente.servicio_sin_viajes
            AND factura_periodo_fuente.mes_servicio=EXCLUDED.mes_servicio
            AND factura_periodo_fuente.gasolinera_documento=EXCLUDED.gasolinera_documento`,
    [idFactura, datos.mes_servicio, datos.gasolinera_documento, datos.respaldo, servicioSinViajes]);
}

function incorporarFacturasConfirmadas(plan) {
    const factura = numero => {
        const datos = plan.periodos.find(f => f.numero === numero);
        assert(datos, numero);
        return datos;
    };
    const [rocio, agosto, noviembre] = [165, 196, 236].map(clave => {
        const fila = plan.liquidaciones.find(l => l.clave === clave);
        assert(fila, clave);
        return fila;
    });
    const ajuste = agosto.entregas.filter(e => JSON.parse(e.viaje)[0] === '2026-08-29' && e.transporte === '72.00');
    assert.equal(ajuste.length, 1);
    plan.liquidaciones.push({ ...agosto, clave: 264, entregas: ajuste, transporte: '72.00', total: '72.00', estado: 'CONFIRMADA' });
    agosto.entregas = agosto.entregas.filter(e => !ajuste.includes(e));
    Object.assign(agosto, { transporte: '504.00', total: '504.00', estado: 'CONFIRMADA' });
    rocio.estado = noviembre.estado = 'CONFIRMADA';

    const respaldo = 'Factura 179: diferencia facturada por 2.500 galones sin despacho identificado.';
    const grupo = 'ROCIO-2026-05-179';
    plan.grupos.push({ id_grupo: grupo, diferencia_neta: '40.00', respaldo });
    plan.gruposFacturas.push({ ...factura('179'), grupo });
    plan.gruposLiquidaciones.push({ liquidacion: 165, grupo });
    for (const [numero, liquidacion] of [['217', 196], ['256', 264], ['256', 236]]) {
        plan.vinculos.push({ ...factura(numero), liquidacion, cliente_documento: 'FASTGAS S.A.S',
            respaldo: `Conciliación confirmada con factura física ${numero}.` });
    }
    factura('207').neto = '18.00';
    const septiembre = plan.liquidaciones.find(l => l.estacion === 'SAN JACINTO'
        && l.desde === '2026-09-01' && l.hasta === '2026-09-30');
    assert(septiembre, 'Falta la liquidación de San Jacinto de septiembre');
    assert.equal(septiembre.total, '54.00');
    const entrega = septiembre.entregas.find(e => JSON.parse(e.viaje)[0] === '2026-09-22' && e.producto === 'DIESEL');
    assert(entrega, 'Falta el viaje del 22 de septiembre en la liquidación');
    septiembre.entregas.push({ ...entrega, producto: 'EXTRA' });
    Object.assign(septiembre, { transporte: '72.00', total: '72.00', estado: 'CONFIRMADA' });
    plan.vinculos.push({ ...factura('254'), liquidacion: septiembre.clave, cliente_documento: 'FASTGAS S.A.S.',
        respaldo: 'NOVIEMBRE-2026.xlsm actualizado, FACTURACION!147. SEPTIEMBRE-2026.xlsm, TRANSP!148,174,225,226. Fila 226 reincorporada por instrucción del usuario.' });
}

async function recuperarEntregaSanJacinto(c) {
    const base = await unica(c, `SELECT d.id_viaje,d.id_tarifa,d.id_terminal,p.id_producto_transportado
        FROM detalle_viaje d JOIN viaje v USING(id_viaje) JOIN vehiculo ve USING(id_vehiculo)
        JOIN chofer ch USING(id_chofer) JOIN gasolinera g USING(id_gasolinera)
        JOIN terminal t USING(id_terminal) JOIN producto_transportado diesel USING(id_producto_transportado)
        CROSS JOIN producto_transportado p
        WHERE v.fecha_inicio=DATE '2026-09-22' AND v.estado='REGISTRADO' AND ve.placa='GNE0711'
            AND ch.nombre='GUERRERO' AND t.nombre='LA TRONCAL' AND g.nombre='SAN JACINTO'
            AND diesel.nombre='DIESEL' AND p.nombre='EXTRA' AND d.galones=1000 AND d.tarifa_aplicada=0.018`);
    const valores = [base.id_viaje, base.id_producto_transportado, base.id_tarifa, base.id_terminal];
    const { rows } = await c.query(`SELECT id_detalle_viaje FROM detalle_viaje
        WHERE id_viaje=$1 AND id_producto_transportado=$2 AND id_tarifa=$3 AND id_terminal=$4
            AND galones=1000 AND tarifa_aplicada=0.018 AND valor_transporte=18`, valores);
    assert(rows.length <= 1, 'Entrega 226 ambigua');
    const entrega = rows[0] ?? await detalleViaje.create(c, base.id_viaje,
        { id_terminal: base.id_terminal, id_producto_transportado: base.id_producto_transportado, galones: 1000 },
        { id_tarifa: base.id_tarifa, valor_por_galon: '0.0180' });
    await c.query(`INSERT INTO migracion_mensual_origen(periodo,clave,tabla,id_destino,huella)
        SELECT '2026-09',$1,'detalle_viaje',d.id_detalle_viaje,md5(to_jsonb(d)::text)
        FROM detalle_viaje d WHERE d.id_detalle_viaje=$2 ON CONFLICT(periodo,clave) DO NOTHING`,
    [correccionSanJacinto, entrega.id_detalle_viaje]);
    const guardada = await unica(c, `SELECT id_destino FROM migracion_mensual_origen o
        JOIN detalle_viaje d ON d.id_detalle_viaje=o.id_destino AND o.huella=md5(to_jsonb(d)::text)
        WHERE o.periodo='2026-09' AND o.clave=$1 AND o.tabla='detalle_viaje'`, [correccionSanJacinto]);
    assert.equal(guardada.id_destino, entrega.id_detalle_viaje);
    return { id: entrega.id_detalle_viaje, creada: !rows.length };
}

async function corregirFactura207(c) {
    const { rows } = await c.query(`SELECT f.id_factura,f.numero_factura,f.subtotal,f.valor_neto,p.monto,p.fecha_pago::text
        FROM factura f JOIN empresa e USING(id_empresa) JOIN pago p USING(id_factura)
        WHERE f.numero_factura IN ('207','210') AND f.historico AND f.estado='REGISTRADA'
            AND e.nombre='DENNYS VILLA CRESPO' AND f.fecha_emision=DATE '2026-08-24'
            AND f.retencion=0 AND f.importe_pagado_previo=0 AND f.importe_ajuste_cierre=0
            AND p.numero_comprobante='#571360' AND p.estado='REGISTRADO' ORDER BY f.numero_factura`);
    assert.deepEqual(rows.map(f => [f.numero_factura, f.monto]), [['207', '18.00'], ['210', '1050.00']]);
    const [primera, segunda] = rows;
    assert.equal(primera.fecha_pago, segunda.fecha_pago);
    assert.equal(segunda.valor_neto, '1050.00');
    const { cantidad } = await unica(c, `SELECT count(*)::int cantidad FROM pago
        WHERE id_factura=ANY($1::int[]) AND estado='REGISTRADO'`, [rows.map(f => f.id_factura)]);
    assert.equal(cantidad, 2);
    if (primera.valor_neto === '18.00') return;
    assert.equal(primera.subtotal, '1068.00');
    assert.equal(primera.valor_neto, '1068.00');
    await c.query('ALTER TABLE factura DISABLE TRIGGER factura_cliente_guard');
    await c.query(`UPDATE factura SET subtotal=18,valor_neto=18,
        observacion=concat_ws(' | ',NULLIF(observacion,''),'Recibo conjunto #571360. Factura 207: $18,00; factura 210: $1.050,00.')
        WHERE id_factura=$1`, [primera.id_factura]);
    await c.query('ALTER TABLE factura ENABLE TRIGGER factura_cliente_guard');
}

async function guardarAjustesFacturasConfirmadas(c) {
    const factura = async (numero, valor) => (await unica(c, `SELECT id_factura FROM factura
        WHERE numero_factura=$1 AND valor_neto=$2 AND estado='REGISTRADA'`, [numero, valor])).id_factura;
    const ajuste = await factura('210', '1050.00');
    await c.query(`UPDATE factura_periodo_fuente SET mes_servicio='2026-06-01',ajuste_transporte_desde='2026-01-01',
        respaldo=concat(respaldo,' | Factura física y recibo: ajuste de transporte enero–junio de 2026.')
        WHERE id_factura=$1 AND ajuste_transporte_desde IS NULL`, [ajuste]);
    const id = await factura('256', '234.00');
    const { rows } = await c.query(`SELECT l.id_liquidacion,l.periodo_inicio::text mes,l.total_liquidacion::text importe
        FROM factura_liquidacion_historica f JOIN liquidacion l USING(id_liquidacion)
        WHERE f.id_factura=$1 ORDER BY l.periodo_inicio`, [id]);
    assert.deepEqual(rows.map(r => [r.mes, r.importe]), [['2026-08-01', '72.00'], ['2026-11-01', '162.00']]);
    const renglones = rows.map(({ id_liquidacion, mes, importe }, i) => ({
        id_liquidacion, importe, mes_desde: mes, mes_hasta: mes, tarifa: '0.018', terminal: 'La Troncal',
        galones: i ? '9000' : '4000', concepto: i ? 'Transporte de noviembre a San Jacinto' : 'Ajuste de transporte: diésel del 29/08/2026',
        respaldo: i ? 'Factura física 256; NOVIEMBRE-2026.xlsm TRANSP!127,140,207.' : 'Factura física 256; AGOSTO -2026.xlsm TRANSP!302.'
    }));
    const valores = [id, JSON.stringify(renglones)];
    if ((await c.query('SELECT 1 FROM factura WHERE id_factura=$1 AND renglones IS DISTINCT FROM $2::jsonb', valores)).rowCount) {
        // La factura histórica se conserva y solo se añade su desglose documental.
        await c.query('ALTER TABLE factura DISABLE TRIGGER factura_cliente_guard');
        await c.query('UPDATE factura SET renglones=$2::jsonb WHERE id_factura=$1', valores);
        await c.query('ALTER TABLE factura ENABLE TRIGGER factura_cliente_guard');
    }
}

async function conciliarLiquidaciones(c, plan) {
    const viaje = await indiceViajes(c);
    const idEntrega = (idViaje, estacion, producto, galones, transporte) =>
        JSON.stringify([idViaje, estacion, producto, galones, transporte]);
    const porIdentidad = new Map();
    for (const fila of (await c.query(`SELECT d.id_detalle_viaje,d.id_viaje,g.nombre estacion,
        CASE WHEN g.nombre='CADME CORP' AND p.nombre='INDUSTRIAL' THEN 'DIESEL' ELSE p.nombre END producto,
        d.galones::text galones,d.valor_transporte::text transporte FROM detalle_viaje d
        JOIN gasolinera g USING(id_gasolinera) JOIN producto_transportado p USING(id_producto_transportado)
        ORDER BY d.id_detalle_viaje`)).rows) {
        const clave = idEntrega(fila.id_viaje, fila.estacion, fila.producto, fila.galones, fila.transporte);
        const ids = porIdentidad.get(clave) ?? [];
        ids.push(fila.id_detalle_viaje);
        porIdentidad.set(clave, ids);
    }
    const { rows: existentes } = await c.query(`SELECT l.id_liquidacion,g.nombre estacion,l.periodo_inicio::text desde,
        l.periodo_fin::text hasta,l.estado,l.valor_transporte::text transporte,
        l.retencion::text retencion,l.total_liquidacion::text total,l.observacion,
        ARRAY(SELECT id_detalle_viaje FROM detalle_liquidacion d WHERE d.id_liquidacion=l.id_liquidacion ORDER BY 1) entregas
        FROM liquidacion l JOIN gasolinera g USING(id_gasolinera)`);
    const ids = new Map();
    const usados = new Set();
    const planes = [];
    const faltantes = [];
    for (const decision of plan.liquidaciones) {
        const entregas = [];
        for (const detalle of decision.entregas) {
            const clave = idEntrega(viaje(detalle.viaje), decision.estacion, detalle.producto, detalle.galones, detalle.transporte);
            const id = porIdentidad.get(clave)?.[detalle.ordinal - 1];
            assert(id, `Entrega no identificada: ${clave} · ${detalle.ordinal}`);
            entregas.push(id);
        }
        entregas.sort((a, b) => a - b);
        const mismoPeriodo = existentes.filter(l => !usados.has(l.id_liquidacion) &&
            l.estacion === decision.estacion && l.desde === decision.desde && l.hasta === decision.hasta);
        const iguales = mismoPeriodo.filter(l => JSON.stringify(l.entregas) === JSON.stringify(entregas));
        const borradores = mismoPeriodo.filter(l => l.estado === 'BORRADOR');
        assert(iguales.length <= 1, `Liquidación ambigua: ${decision.clave}`);
        const conEntregasComunes = mismoPeriodo.filter(l => l.estado === decision.estado &&
            l.entregas.some(entrega => entregas.includes(entrega)));
        const previa = iguales[0] ?? (conEntregasComunes.length === 1 ? conEntregasComunes[0] :
            borradores.length === 1 ? borradores[0] : null);
        if (previa) usados.add(previa.id_liquidacion);
        const igual = previa && JSON.stringify(previa.entregas) === JSON.stringify(entregas) &&
            ['estado', 'transporte', 'retencion', 'total', 'observacion'].every(campo => previa[campo] === decision[campo]);
        planes.push({ decision, previa, entregas, igual });
    }
    const sinDecision = existentes.filter(l => !usados.has(l.id_liquidacion));
    assert(!sinDecision.some(l => l.estado !== 'BORRADOR'), JSON.stringify(sinDecision.map(({ entregas, ...l }) => l)));
    for (const l of sinDecision) {
        if (l.estado !== 'BORRADOR' || await liquidacion.tieneFactura(c, l.id_liquidacion)) {
            faltantes.push({ estacion: l.estacion, desde: l.desde, motivo: 'Liquidación previa protegida sin equivalencia inequívoca' });
            continue;
        }
        await c.query('DELETE FROM detalle_liquidacion WHERE id_liquidacion=$1', [l.id_liquidacion]);
        await liquidacion.remove(c, l.id_liquidacion);
    }
    const cambiables = planes.filter(({ previa, igual }) => previa?.estado === 'BORRADOR' && !igual);
    for (const { previa } of cambiables) await c.query('DELETE FROM detalle_liquidacion WHERE id_liquidacion=$1', [previa.id_liquidacion]);
    const corregidas = planes.filter(({ previa, entregas }) => previa?.estado === 'CONFIRMADA' &&
        JSON.stringify(previa.entregas) !== JSON.stringify(entregas));
    if (corregidas.length) {
        await c.query('ALTER TABLE detalle_liquidacion DISABLE TRIGGER detalle_liquidacion_validar');
        for (const { previa } of corregidas) {
            assert(!await liquidacion.tieneFactura(c, previa.id_liquidacion), 'La corrección afectaría una factura vigente');
            await c.query('DELETE FROM detalle_liquidacion WHERE id_liquidacion=$1', [previa.id_liquidacion]);
        }
        for (const { previa, decision, entregas } of corregidas) {
            const { rowCount } = await c.query(`INSERT INTO detalle_liquidacion
                (id_liquidacion,id_detalle_viaje,galones,tarifa_aplicada,valor_transporte)
                SELECT $1,d.id_detalle_viaje,d.galones,d.tarifa_aplicada,d.valor_transporte
                FROM detalle_viaje d JOIN viaje v USING(id_viaje) JOIN gasolinera g USING(id_gasolinera)
                WHERE d.id_detalle_viaje=ANY($2::int[]) AND v.estado='REGISTRADO'
                AND g.nombre=$3 AND v.fecha_inicio BETWEEN $4 AND $5
                AND NOT EXISTS(SELECT 1 FROM detalle_liquidacion x WHERE x.id_detalle_viaje=d.id_detalle_viaje)`,
            [previa.id_liquidacion, entregas, decision.estacion, decision.desde, decision.hasta]);
            assert.equal(rowCount, entregas.length);
            await c.query('ALTER TABLE liquidacion DISABLE TRIGGER liquidacion_proteger');
            await liquidacion.recalcularTotales(c, previa.id_liquidacion);
            await c.query('ALTER TABLE liquidacion ENABLE TRIGGER liquidacion_proteger');
        }
        await c.query('ALTER TABLE detalle_liquidacion ENABLE TRIGGER detalle_liquidacion_validar');
    }
    for (const { decision, previa, entregas, igual } of planes) {
        let id = previa?.id_liquidacion;
        if (igual) {
            ids.set(decision.clave, id);
            continue;
        }
        if (!previa || previa.estado === 'BORRADOR') {
            const estacion = await unica(c, 'SELECT id_gasolinera FROM gasolinera WHERE nombre=$1', [decision.estacion]);
            const recargos = decision.recargos.map(({ viaje: referencia, ...r }) => ({ ...r, id_viaje: referencia ? viaje(referencia) : null }));
            const datos = { ...estacion, periodo_inicio: decision.desde, periodo_fin: decision.hasta, observacion: decision.observacion, recargos };
            if (id) await liquidacion.update(c, id, datos);
            else id = (await liquidacion.create(c, datos)).id_liquidacion;
            for (const entrega of entregas) await detalleLiquidacion.create(c, id, entrega);
            await liquidacion.recalcularTotales(c, id);
            // La tasa de retención que se aplicó al documento es histórica y puede diferir del catálogo actual.
            await c.query(`UPDATE liquidacion SET tasa_retencion=$2,retencion=$3,
                total_liquidacion=valor_transporte-$3::numeric+recargo WHERE id_liquidacion=$1`,
            [id, decision.tasa, decision.retencion]);
            if (decision.estado === 'CONFIRMADA') {
                let version = (await unica(c, 'SELECT version FROM liquidacion WHERE id_liquidacion=$1', [id])).version;
                let anterior = 'BORRADOR';
                for (const siguiente of ['PREPARADA', 'CONFIRMADA']) {
                    await liquidacion.cambiarEstado(c, id, siguiente);
                    await liquidacion.registrarTransicion(c, id, anterior, siguiente, null, ++version);
                    anterior = siguiente;
                }
            }
        } else {
            const ajuste = [id, decision.tasa, decision.retencion, decision.transporte, decision.total];
            const discrepancia = await c.query(`SELECT 1 FROM liquidacion WHERE id_liquidacion=$1
                AND valor_transporte=$4 AND valor_transporte-$3::numeric+recargo=$5
                AND (tasa_retencion IS DISTINCT FROM $2::numeric OR retencion IS DISTINCT FROM $3::numeric)`, ajuste);
            if (discrepancia.rowCount) {
                await c.query('ALTER TABLE liquidacion DISABLE TRIGGER liquidacion_proteger');
                await c.query(`UPDATE liquidacion SET tasa_retencion=$2,retencion=$3,total_liquidacion=$5
                    WHERE id_liquidacion=$1 AND valor_transporte=$4`, ajuste);
                await c.query('ALTER TABLE liquidacion ENABLE TRIGGER liquidacion_proteger');
            }
        }
        const l = await unica(c, 'SELECT estado,valor_transporte::text transporte,retencion::text,total_liquidacion::text total FROM liquidacion WHERE id_liquidacion=$1', [id]);
        for (const campo of ['estado', 'transporte', 'retencion', 'total']) {
            assert.equal(l[campo], decision[campo], `Liquidación ${decision.clave} · ${decision.estacion} · ${decision.desde} · ${campo}`);
        }
        ids.set(decision.clave, id);
    }
    const factura = async ({ numero, cliente, emision, neto }) => (await unica(c, `SELECT id_factura FROM factura f
        JOIN empresa e USING(id_empresa) WHERE f.numero_factura=$1 AND f.fecha_emision=$2 AND f.valor_neto=$3
        AND (e.nombre=$4 OR ($4='SINDICATO CHOFERES' AND e.ruc='0790046439001')
            OR ($4='GRANCENTRAL S.A.S' AND e.nombre='CENTRAL'))`, [numero, emision, neto, cliente])).id_factura;
    for (const f of plan.periodos) {
        await guardarPeriodoFactura(c, await factura(f), f.cliente, f.datos);
    }
    for (const f of plan.vinculos) {
        await c.query(`INSERT INTO factura_liquidacion_historica(id_factura,id_liquidacion,cliente_documento,respaldo)
            VALUES($1,$2,$3,$4) ON CONFLICT(id_factura,id_liquidacion) DO NOTHING`,
        [await factura(f), ids.get(f.liquidacion), f.cliente_documento, f.respaldo]);
    }
    for (const g of plan.grupos) {
        await c.query('INSERT INTO conciliacion_historica_grupo VALUES($1,$2,$3) ON CONFLICT DO NOTHING',
            [g.id_grupo, g.diferencia_neta, g.respaldo]);
    }
    for (const f of plan.gruposFacturas) {
        await c.query('INSERT INTO conciliacion_historica_grupo_factura VALUES($1,$2) ON CONFLICT DO NOTHING', [await factura(f), f.grupo]);
    }
    for (const l of plan.gruposLiquidaciones) {
        await c.query('INSERT INTO conciliacion_historica_grupo_liquidacion VALUES($1,$2) ON CONFLICT DO NOTHING', [ids.get(l.liquidacion), l.grupo]);
    }
    return { revisadas: ids.size, faltantes };
}

async function clasificarPrestamos(c, decisiones) {
    for (const { numero, proveedor, emision, importe, tipo, mes, evidencia } of decisiones) {
        const { id_factura_proveedor } = await unica(c, `SELECT f.id_factura_proveedor FROM factura_proveedor f
            JOIN proveedor p USING(id_proveedor) WHERE f.numero_factura=$1 AND p.nombre=$2 AND f.fecha_emision=$3 AND f.total=$4`,
        [numero, proveedor, emision, importe]);
        await c.query(`INSERT INTO prestamo_mechita(id_factura_proveedor,tipo_prestamo_mechita,mes_sueldos,respaldo_prestamo)
            VALUES($1,$2,$3,$4) ON CONFLICT(id_factura_proveedor) DO NOTHING`, [id_factura_proveedor, tipo, mes, evidencia]);
    }
}

async function completarRemuneraciones(c, decision) {
    const { rowCount: generadas } = await c.query(`SELECT recalcular_remuneracion(p.id_chofer,f.fecha::date)
        FROM chofer_periodos_trabajo p CROSS JOIN LATERAL generate_series(
            GREATEST(p.fecha_inicio,DATE '2026-01-01'),LEAST(COALESCE(p.fecha_fin,DATE '2026-11-30'),DATE '2026-11-30'),
            INTERVAL '1 day') f(fecha)
        WHERE NOT EXISTS(SELECT 1 FROM remuneracion_chofer r WHERE r.id_chofer=p.id_chofer AND r.fecha=f.fecha::date)
        AND NOT EXISTS(SELECT 1 FROM viaje v WHERE v.id_chofer=p.id_chofer AND v.fecha_inicio=f.fecha::date
            AND (v.estado='REGISTRADO' OR v.conservar_costos))`);
    // El viaje reincorporado no modificó la remuneración diaria que ya estaba registrada.
    const { rowCount: conservada } = await c.query(`INSERT INTO remuneracion_chofer
        (id_chofer,id_configuracion_remuneracion,fecha,tipo_remuneracion_aplicado,trabajo_realizado,
            es_domingo,importe_base,importe_adicional,total)
        SELECT ch.id_chofer,c.id_configuracion_remuneracion,$1,ch.tipo_remuneracion,false,false,$3,0,$3
        FROM chofer ch CROSS JOIN configuracion_remuneracion c
        WHERE ch.nombre=$2 AND ch.tipo_remuneracion='DIARIO_FIJO' AND c.importe_diario=$3
        AND tsrange(c.vigente_desde,c.vigente_hasta,'[)') @> instante_costo_diario(ch.id_chofer,$1)
        ON CONFLICT(id_chofer,fecha) DO NOTHING`, [decision.fecha, decision.chofer, decision.remuneracion_preexistente]);
    const fila = await unica(c, `SELECT r.total::text,r.trabajo_realizado FROM remuneracion_chofer r
        JOIN chofer ch USING(id_chofer) WHERE ch.nombre=$1 AND r.fecha=$2`, [decision.chofer, decision.fecha]);
    assert.deepEqual(fila, { total: decision.remuneracion_preexistente, trabajo_realizado: false });
    return generadas + conservada;
}

async function registrarSueldosExtraDeGastos(c) {
    await c.query('SELECT pg_advisory_xact_lock(72631,1)');
    const comprobantes = [
        { numero: '1648', chofer: 'GUERRERO', fecha: '2026-01-11', importe: 30 },
        { numero: '1679', chofer: 'ESPINOZA', fecha: '2026-01-26', importe: 170 },
        { numero: '1772', chofer: 'ESPINOZA', fecha: '2026-03-14', importe: 385 }
    ];
    for (const { numero, chofer, fecha, importe } of comprobantes) {
        const { id_chofer } = await unica(c, 'SELECT id_chofer FROM chofer WHERE nombre=$1', [chofer]);
        const { id } = await unica(c, 'SELECT recalcular_remuneracion($1,$2::date) id', [id_chofer, fecha]);
        const fila = await unica(c, 'SELECT adicional_historico,importe_adicional FROM remuneracion_chofer WHERE id_remuneracion_chofer=$1', [id]);
        if (Number(fila.adicional_historico) !== importe) {
            assert.equal(fila.adicional_historico, null, `Conflicto de sueldo extra para ${numero}`);
            await c.query('UPDATE remuneracion_chofer SET adicional_historico=$2 WHERE id_remuneracion_chofer=$1', [id, importe]);
            await c.query('SELECT recalcular_remuneracion($1,$2::date)', [id_chofer, fecha]);
        }
        const guardado = await unica(c, 'SELECT importe_adicional FROM remuneracion_chofer WHERE id_remuneracion_chofer=$1', [id]);
        assert.equal(Number(guardado.importe_adicional), importe, numero);
    }
    return comprobantes;
}

async function registrarAnticipoEnero(c) {
    await c.query('SELECT pg_advisory_xact_lock(72631,1)');
    const numero = '1677';
    await c.query(`INSERT INTO movimiento_financiero_historico(fecha,concepto,beneficiario,monto,numero_comprobante,observacion)
        SELECT DATE '2026-01-26','ANTICIPO_SUELDO','GUERRERO',50,$1,'Anticipo de quincena. GASTO MECHITA, fila 77.'
        WHERE NOT EXISTS (SELECT 1 FROM movimiento_financiero_historico WHERE numero_comprobante=$1)`, [numero]);
    const fila = await unica(c, `SELECT fecha::text,concepto,beneficiario,monto,numero_cheque
        FROM movimiento_financiero_historico WHERE numero_comprobante=$1`, [numero]);
    assert.equal(fila.fecha, '2026-01-26');
    assert.equal(fila.concepto, 'ANTICIPO_SUELDO');
    assert.equal(fila.beneficiario, 'GUERRERO');
    assert.equal(Number(fila.monto), 50);
    assert.equal(fila.numero_cheque, null);
    return { numero, ...fila };
}

async function reclasificarDieselCadme(c) {
    const { id_gasolinera } = await unica(c, 'SELECT id_gasolinera FROM gasolinera WHERE nombre=$1', ['CADME CORP']);
    await c.query(`INSERT INTO producto_transportado(nombre,unidad_medida)
        VALUES('INDUSTRIAL','galón') ON CONFLICT (nombre) DO NOTHING`);
    const { id_producto_transportado } = await unica(c,
        "SELECT id_producto_transportado FROM producto_transportado WHERE nombre='INDUSTRIAL'");
    const { rows } = await c.query(`UPDATE detalle_viaje d SET id_producto_transportado=$2
        FROM viaje v WHERE v.id_viaje=d.id_viaje AND d.id_gasolinera=$1
            AND v.fecha_inicio >= DATE '2026-01-01' AND v.fecha_inicio < DATE '2026-12-01'
            AND d.id_producto_transportado IS DISTINCT FROM $2
        RETURNING d.id_detalle_viaje`, [id_gasolinera, id_producto_transportado]);
    return { reclasificadas: rows.length };
}

async function conciliarCatalogos(c, plan) {
    assert.equal(plan.fin_exclusivo, '2026-12-01');
    for (const documento of plan.gasolineras_documentales) {
        const { id_empresa } = await unica(c, 'SELECT id_empresa FROM empresa WHERE nombre=$1', [documento.empresa]);
        await c.query(`INSERT INTO gasolinera(nombre,id_empresa,agente_retencion)
            SELECT $1::varchar(150),$2::int,$3::boolean WHERE NOT EXISTS (SELECT 1 FROM gasolinera WHERE nombre=$1::varchar(150))`,
        [documento.nombre, id_empresa, documento.agente_retencion]);
        const estacion = await unica(c, 'SELECT id_gasolinera FROM gasolinera WHERE nombre=$1 AND id_empresa=$2',
            [documento.nombre, id_empresa]);
        // El alta documental no acredita una modalidad operativa anterior al corte.
        await c.query(`DELETE FROM modalidad_tarifa_gasolinera WHERE id_gasolinera=$1
            AND modalidad='POR_TERMINAL' AND vigente_desde=TIMESTAMP '0001-01-01' AND vigente_hasta IS NULL`,
        [estacion.id_gasolinera]);
    }
    for (const { estacion, valor } of plan.agentes_retencion) {
        const { id_gasolinera } = await unica(c, 'SELECT id_gasolinera FROM gasolinera WHERE nombre=$1', [estacion]);
        await c.query('UPDATE gasolinera SET agente_retencion=$2 WHERE id_gasolinera=$1 AND agente_retencion IS DISTINCT FROM $2',
            [id_gasolinera, valor]);
    }
    for (const { terminal, estacion, importe, desde, hasta } of plan.viaticos_por_trayecto) {
        assert(desde < hasta && hasta <= plan.fin_exclusivo);
        const { id_trayecto } = await unica(c, `SELECT t.id_trayecto FROM trayecto t
            JOIN terminal o ON o.id_terminal=t.id_terminal_origen JOIN gasolinera g ON g.id_gasolinera=t.id_gasolinera_destino
            WHERE o.nombre=$1 AND g.nombre=$2 AND t.estado`, [terminal, estacion]);
        await c.query(`INSERT INTO configuracion_viatico_trayecto(id_trayecto,importe,vigente_desde,vigente_hasta)
            SELECT $1::int,$2::numeric,$3::timestamp,$4::timestamp WHERE NOT EXISTS (SELECT 1 FROM configuracion_viatico_trayecto
                WHERE id_trayecto=$1 AND importe=$2 AND tsrange(vigente_desde,vigente_hasta,'[)') @> tsrange($3::timestamp,$4::timestamp,'[)'))`,
        [id_trayecto, importe, desde, hasta]);
    }
}

async function verificarFacturacionNoviembre(c, hoja) {
    const { rows } = await c.query(`SELECT f.numero_factura,f.valor_neto,f.estado,f.fecha_emision::text,
        f.importe_pagado_previo+coalesce(p.cobrado,0) cobrado,coalesce(p.excedente,0) excedente,
        fuente.mes_servicio::text,fuente.gasolinera_documento,coalesce(l.vinculos,'[]'::json) vinculos
        FROM factura f LEFT JOIN factura_periodo_fuente fuente USING(id_factura)
        LEFT JOIN LATERAL (SELECT sum(pago.monto) cobrado,sum(s.monto) excedente FROM pago
            LEFT JOIN saldo_favor_cliente_historico s USING(id_pago)
            WHERE pago.id_factura=f.id_factura AND pago.estado='REGISTRADO') p ON true
        LEFT JOIN LATERAL (SELECT json_agg(json_build_object('estacion',g.nombre,'periodo',l.periodo_inicio::text)
            ORDER BY g.nombre,l.periodo_inicio) vinculos FROM factura_liquidacion_consulta fl
            JOIN liquidacion l USING(id_liquidacion) JOIN gasolinera g USING(id_gasolinera)
            WHERE fl.id_factura=f.id_factura AND fl.vigente) l ON true
        WHERE f.numero_factura=ANY($1::text[])`, [hoja.filter(f => Number(f.G) > 0).map(f => String(f.G))]);
    const filas = new Map(rows.map(f => [f.numero_factura, f]));
    assert.equal(filas.size, rows.length, 'Números de factura ambiguos en el cotejo');
    const centavos = valor => Math.round((Number(valor ?? 0) + 1e-9) * 100);
    const reporte = { comprobadas: 0, anuladasEnFuente: [], cierre: [] };
    for (const fila of hoja.filter(f => Number(f.G) > 0)) {
        const numero = String(fila.G);
        const factura = filas.get(numero);
        if (fila.E === 'ANULADA' && fila.F === 'ANULADA') {
            assert(!factura || factura.estado === 'ANULADA', `Factura anulada en la fuente: ${numero}`);
            reporte.anuladasEnFuente.push(numero);
            continue;
        }
        assert(factura, `Falta FACTURACION!${fila.fila}, factura ${numero}`);
        reporte.comprobadas++;
        if (fila.G < 239 || fila.G > 256) continue;
        assert.equal(factura.estado, 'REGISTRADA', numero);
        assert.equal(factura.fecha_emision, fila.D.slice(0, 10), numero);
        assert.equal(centavos(factura.valor_neto), centavos(fila.J), numero);
        assert.equal(centavos(factura.cobrado) + centavos(factura.excedente), centavos(fila.K), numero);
        reporte.cierre.push({ fila: fila.fila, mesEnLibro: fila.B, ...factura });
    }
    assert.equal(reporte.cierre.length, 18);
    return reporte;
}

module.exports = {
    corregirViaje, transaccion, unica, viajesIdentificados, cerrarCostos, conciliarLiquidaciones, guardarPeriodoFactura,
    reclasificarViaticos, clasificarPrestamos, completarRemuneraciones, registrarSueldosExtraDeGastos, registrarAnticipoEnero,
    conciliarCatalogos, verificarFacturacionNoviembre, reclasificarDieselCadme,
    incorporarFacturasConfirmadas, guardarAjustesFacturasConfirmadas, recuperarEntregaSanJacinto, corregirFactura207
};
